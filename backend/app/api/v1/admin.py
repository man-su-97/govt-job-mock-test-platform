import asyncio
import csv
from datetime import datetime
import io
import re
import uuid
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, UploadFile, File, Form, Header, Query, Response, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, model_validator
from sqlalchemy import func, select, delete, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundException
from app.core.security import (
    AuthenticatedUser,
    create_access_token,
    get_current_admin,
    hash_password,
    verify_password,
)
from app.db.models.attempt import ExamAttempt
from app.db.models.category import ExamCategory, Subject, Topic
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.queue import ExamProcessingQueue
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.category import CategoryResponse, CategoryCreateRequest, CategoryUpdateRequest
from app.schemas.exam import ExamCreate, ExamListItem, ExamCategorySimple
from app.schemas.question import QuestionCreate, QuestionOptionCreate, QuestionOptionResponse
from app.services.question_service import QuestionService
from app.services.sheet_parser import (
    extract_questions_from_pdf,
    generate_csv_template,
    parse_excel_or_csv,
)
from app.services.ai_ingestion_service import (
    ingest_pdf_vision,
    expand_bilingual_question,
    generate_ai_solution,
    translate_exam_question_bilingual,
)
from app.services.exam_queue_worker import enqueue_exam_processing

router = APIRouter(prefix="/admin", tags=["Admin Management"])


# --- Schemas ---
class AdminLoginRequest(BaseModel):
    email: str
    password: str


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    email: str
    role: str = "ADMIN"


def _clean_str_or_none(val: Any) -> Optional[str]:
    """
    Explicitly converts empty strings, NaN, whitespace, 'nan', 'none', 'null' to None.
    Compatible with pandas (pd.notna) or standard python math.isnan.
    """
    if val is None:
        return None
    try:
        import pandas as pd
        if not pd.notna(val):
            return None
    except Exception:
        try:
            import math
            if isinstance(val, float) and math.isnan(val):
                return None
        except Exception:
            pass
    s = str(val).strip()
    if not s or s.lower() in ("nan", "none", "null"):
        return None
    return s


class BulkQuestionItem(BaseModel):
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    option_a_en: Optional[str] = None
    option_a_bn: Optional[str] = None
    option_b_en: Optional[str] = None
    option_b_bn: Optional[str] = None
    option_c_en: Optional[str] = None
    option_c_bn: Optional[str] = None
    option_d_en: Optional[str] = None
    option_d_bn: Optional[str] = None
    correct_option: str = "A"  # A, B, C, or D
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    difficulty: str = "MEDIUM"

    @model_validator(mode="before")
    @classmethod
    def clean_empty_strings(cls, data: Any) -> Any:
        if isinstance(data, dict):
            for k in [
                "statement_en",
                "statement_bn",
                "option_a_en",
                "option_a_bn",
                "option_b_en",
                "option_b_bn",
                "option_c_en",
                "option_c_bn",
                "option_d_en",
                "option_d_bn",
                "explanation_en",
                "explanation_bn",
            ]:
                data[k] = _clean_str_or_none(data.get(k))
        return data


class MockTestSetupRequest(BaseModel):
    id: Optional[uuid.UUID] = None
    title_en: str
    title_bn: str
    category_slug: Optional[str] = "wbcs"
    category_slugs: Optional[List[str]] = None
    category_ids: Optional[List[uuid.UUID]] = None
    is_featured: bool = False
    slug: Optional[str] = None
    description_en: Optional[str] = None
    description_bn: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: Optional[List[str]] = None
    exam_type: str = "FULL_MOCK"
    duration_minutes: int = 120
    total_marks: Decimal = Decimal("100.00")
    positive_marks_per_question: Decimal = Decimal("1.00")
    negative_marks_per_question: Decimal = Decimal("0.33")
    pass_percentage: Decimal = Decimal("40.00")
    is_published: bool = True
    is_free: bool = True
    pregenerate_ai_solutions: bool = False
    questions: Optional[List[BulkQuestionItem]] = None


class ExamUpdateRequest(BaseModel):
    title_en: Optional[str] = None
    title_bn: Optional[str] = None
    description_en: Optional[str] = None
    description_bn: Optional[str] = None
    subject: Optional[str] = None
    chapter: Optional[str] = None
    suitable_for: Optional[List[str]] = None
    category_ids: Optional[List[uuid.UUID]] = None
    category_slugs: Optional[List[str]] = None
    is_featured: Optional[bool] = None
    duration_minutes: Optional[int] = None
    total_marks: Optional[Decimal] = None
    positive_marks_per_question: Optional[Decimal] = None
    negative_marks_per_question: Optional[Decimal] = None
    pass_percentage: Optional[Decimal] = None
    is_published: Optional[bool] = None
    is_free: Optional[bool] = None


class ExamTranslateMissingResponse(BaseModel):
    status: str = "success"
    exam_id: uuid.UUID
    translated_count: int
    total_scanned: int
    message: str


class AdminUserItem(BaseModel):
    id: uuid.UUID
    email: str
    phone_number: Optional[str] = None
    full_name: Optional[str]
    role: str
    preferred_language: str
    subscription_tier: str
    batch_name: Optional[str]
    subscription_status: str
    mock_credits: int = 20
    created_at: datetime
    attempt_count: int = 0


class AdminUserUpdateRequest(BaseModel):
    role: Optional[str] = None
    subscription_tier: Optional[str] = None
    batch_name: Optional[str] = None
    subscription_status: Optional[str] = None


class AdminQuestionDetail(BaseModel):
    question_id: uuid.UUID
    order_index: int
    difficulty: str
    statement_en: str
    statement_bn: Optional[str]
    explanation_en: Optional[str]
    explanation_bn: Optional[str]
    options: List[QuestionOptionResponse]
    correct_option_key: str


class AdminExamDetailResponse(BaseModel):
    exam: ExamListItem
    questions: List[AdminQuestionDetail]


class ExamAiProgressResponse(BaseModel):
    exam_id: uuid.UUID
    total: int
    processed: int
    is_complete: bool
    status: str
    job_id: Optional[uuid.UUID] = None
    queue_status: Optional[str] = None
    error_log: Optional[str] = None


class ExamUploadResponse(BaseModel):
    exam_id: uuid.UUID
    total_uploaded: int
    status: str
    message: str


# --- Authentication Endpoint ---
@router.post("/auth/login", response_model=AdminLoginResponse)
async def admin_login(payload: AdminLoginRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    res = await db.execute(select(User).where(User.email == email))
    user = res.scalar_one_or_none()

    if not user or user.role not in ["ADMIN", "MODERATOR"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Administrative privileges required.",
        )

    if not user.hashed_password or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    token = create_access_token(str(user.id), user.email, user.role)
    return AdminLoginResponse(access_token=token, email=user.email, role=user.role)


# --- User & Subscription Management Endpoints ---
@router.get("/users", response_model=List[AdminUserItem])
async def get_all_registered_users(
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List all registered aspirants with subscription, batch, and test attempts count."""
    users_query = select(User).order_by(User.created_at.desc())
    res = await db.execute(users_query)
    users = res.scalars().all()

    # Get attempt counts per user
    attempts_query = select(ExamAttempt.user_id, func.count(ExamAttempt.id)).group_by(ExamAttempt.user_id)
    att_res = await db.execute(attempts_query)
    attempt_map = dict(att_res.all())

    user_items = []
    for u in users:
        user_items.append(
            AdminUserItem(
                id=u.id,
                email=u.email,
                phone_number=getattr(u, "phone_number", None),
                full_name=u.full_name,
                role=u.role,
                preferred_language=u.preferred_language,
                subscription_tier=u.subscription_tier or "FREE",
                batch_name=u.batch_name or "General 2025 Aspirant Batch",
                subscription_status=u.subscription_status or "ACTIVE",
                mock_credits=getattr(u, "mock_credits", 20),
                created_at=u.created_at,
                attempt_count=attempt_map.get(u.id, 0),
            )
        )
    return user_items


@router.patch("/users/{user_id}", response_model=AdminUserItem)
async def update_user_subscription_and_batch(
    user_id: uuid.UUID,
    payload: AdminUserUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update user role, subscription tier, batch assignment, or status."""
    user = await db.get(User, user_id)
    if not user:
        raise NotFoundException("User not found")

    if payload.role is not None:
        user.role = payload.role
    if payload.subscription_tier is not None:
        user.subscription_tier = payload.subscription_tier
    if payload.batch_name is not None:
        user.batch_name = payload.batch_name
    if payload.subscription_status is not None:
        user.subscription_status = payload.subscription_status

    await db.commit()
    await db.refresh(user)

    att_count_res = await db.execute(select(func.count(ExamAttempt.id)).where(ExamAttempt.user_id == user.id))
    attempt_count = att_count_res.scalar() or 0

    return AdminUserItem(
        id=user.id,
        email=user.email,
        phone_number=getattr(user, "phone_number", None),
        full_name=user.full_name,
        role=user.role,
        preferred_language=user.preferred_language,
        subscription_tier=user.subscription_tier,
        batch_name=user.batch_name,
        subscription_status=user.subscription_status,
        mock_credits=getattr(user, "mock_credits", 20),
        created_at=user.created_at,
        attempt_count=attempt_count,
    )


# --- Exam Management & CRUD Endpoints ---
@router.get("/exams", response_model=List[ExamListItem])
async def get_all_admin_exams(
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Lists all mock tests (including drafts and published) for administration."""
    query = (
        select(Exam)
        .options(
            selectinload(Exam.category),
            selectinload(Exam.categories),
            selectinload(Exam.exam_questions),
        )
        .order_by(Exam.created_at.desc())
    )
    res = await db.execute(query)
    exams = res.scalars().all()

    items = []
    for e in exams:
        primary_cat = (
            ExamCategorySimple(
                id=e.category.id,
                slug=e.category.slug,
                name_en=e.category.name_en,
                name_bn=e.category.name_bn,
            )
            if e.category
            else (
                ExamCategorySimple(
                    id=e.categories[0].id,
                    slug=e.categories[0].slug,
                    name_en=e.categories[0].name_en,
                    name_bn=e.categories[0].name_bn,
                )
                if e.categories
                else None
            )
        )

        all_cats = [
            ExamCategorySimple(
                id=c.id,
                slug=c.slug,
                name_en=c.name_en,
                name_bn=c.name_bn,
            )
            for c in (e.categories or ([e.category] if e.category else []))
        ]

        items.append(
            ExamListItem(
                id=e.id,
                slug=e.slug,
                title_en=e.title_en,
                title_bn=e.title_bn,
                description_en=e.description_en,
                description_bn=e.description_bn,
                category=primary_cat,
                categories=all_cats,
                is_featured=e.is_featured,
                subject=e.subject,
                chapter=e.chapter,
                suitable_for=e.suitable_for or [],
                exam_type=e.exam_type,
                duration_minutes=e.duration_minutes,
                total_marks=e.total_marks,
                positive_marks_per_question=e.positive_marks_per_question,
                negative_marks_per_question=e.negative_marks_per_question,
                pass_percentage=e.pass_percentage,
                is_published=e.is_published,
                is_free=e.is_free,
                question_count=len(e.exam_questions),
            )
        )

    return items


@router.get("/exams/{exam_id}", response_model=AdminExamDetailResponse)
async def get_admin_exam_detail(
    exam_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve full details of an exam with all attached questions, options, and answer keys."""
    query = (
        select(Exam)
        .options(
            selectinload(Exam.category),
            selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options),
        )
        .where(Exam.id == exam_id)
    )
    res = await db.execute(query)
    exam = res.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Exam not found")

    questions_detail: List[AdminQuestionDetail] = []
    for eq in exam.exam_questions:
        q = eq.question
        rev = q.revisions[0] if q.revisions else None
        if not rev:
            continue

        correct_key = "A"
        for opt in rev.options:
            if opt.is_correct:
                correct_key = opt.option_key
                break

        questions_detail.append(
            AdminQuestionDetail(
                question_id=q.id,
                order_index=eq.order_index,
                difficulty=q.difficulty,
                statement_en=rev.statement_en,
                statement_bn=rev.statement_bn,
                explanation_en=rev.explanation_en,
                explanation_bn=rev.explanation_bn,
                options=[
                    QuestionOptionResponse(
                        id=opt.id,
                        option_key=opt.option_key,
                        text_en=opt.text_en,
                        text_bn=opt.text_bn,
                    )
                    for opt in rev.options
                ],
                correct_option_key=correct_key,
            )
        )

    exam_item = ExamListItem(
        id=exam.id,
        slug=exam.slug,
        title_en=exam.title_en,
        title_bn=exam.title_bn,
        description_en=exam.description_en,
        description_bn=exam.description_bn,
        category=ExamCategorySimple(
            id=exam.category.id,
            slug=exam.category.slug,
            name_en=exam.category.name_en,
            name_bn=exam.category.name_bn,
        ),
        subject=exam.subject,
        chapter=exam.chapter,
        suitable_for=exam.suitable_for or [],
        exam_type=exam.exam_type,
        duration_minutes=exam.duration_minutes,
        total_marks=exam.total_marks,
        positive_marks_per_question=exam.positive_marks_per_question,
        negative_marks_per_question=exam.negative_marks_per_question,
        pass_percentage=exam.pass_percentage,
        is_published=exam.is_published,
        is_free=exam.is_free,
        question_count=len(exam.exam_questions),
    )

    return AdminExamDetailResponse(exam=exam_item, questions=questions_detail)


@router.put("/exams/{exam_id}", response_model=ExamListItem)
async def update_mock_test_metadata(
    exam_id: uuid.UUID,
    payload: ExamUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Edit exam metadata (title, duration, marks, negative mark, is_published, is_free, is_featured, categories)."""
    res = await db.execute(
        select(Exam)
        .options(selectinload(Exam.category), selectinload(Exam.categories), selectinload(Exam.exam_questions))
        .where(Exam.id == exam_id)
    )
    exam = res.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Exam not found")

    if payload.title_en is not None:
        exam.title_en = payload.title_en
    if payload.title_bn is not None:
        exam.title_bn = payload.title_bn
    if payload.description_en is not None:
        exam.description_en = payload.description_en
    if payload.description_bn is not None:
        exam.description_bn = payload.description_bn
    if payload.subject is not None:
        exam.subject = payload.subject
    if payload.chapter is not None:
        exam.chapter = payload.chapter
    if payload.suitable_for is not None:
        exam.suitable_for = payload.suitable_for
    if payload.duration_minutes is not None:
        exam.duration_minutes = payload.duration_minutes
    if payload.total_marks is not None:
        exam.total_marks = payload.total_marks
    if payload.positive_marks_per_question is not None:
        exam.positive_marks_per_question = payload.positive_marks_per_question
    if payload.negative_marks_per_question is not None:
        exam.negative_marks_per_question = payload.negative_marks_per_question
    if payload.pass_percentage is not None:
        exam.pass_percentage = payload.pass_percentage
    if payload.is_published is not None:
        exam.is_published = payload.is_published
    if payload.is_free is not None:
        exam.is_free = payload.is_free
    if payload.is_featured is not None:
        exam.is_featured = payload.is_featured

    # Update categories if specified
    if payload.category_ids is not None:
        if payload.category_ids:
            c_res = await db.execute(select(ExamCategory).where(ExamCategory.id.in_(payload.category_ids)))
            exam.categories = list(c_res.scalars().all())
            if exam.categories:
                exam.category_id = exam.categories[0].id
                exam.category = exam.categories[0]
        else:
            exam.categories = []
    elif payload.category_slugs is not None:
        if payload.category_slugs:
            c_res = await db.execute(select(ExamCategory).where(ExamCategory.slug.in_(payload.category_slugs)))
            exam.categories = list(c_res.scalars().all())
            if exam.categories:
                exam.category_id = exam.categories[0].id
                exam.category = exam.categories[0]
        else:
            exam.categories = []

    if any(
        x is not None
        for x in [
            payload.duration_minutes,
            payload.total_marks,
            payload.positive_marks_per_question,
            payload.negative_marks_per_question,
        ]
    ):
        exam.version = (getattr(exam, "version", 1) or 1) + 1

    await db.commit()
    await db.refresh(exam, ["category", "categories", "exam_questions"])

    primary_cat = (
        ExamCategorySimple(
            id=exam.category.id,
            slug=exam.category.slug,
            name_en=exam.category.name_en,
            name_bn=exam.category.name_bn,
        )
        if exam.category
        else (
            ExamCategorySimple(
                id=exam.categories[0].id,
                slug=exam.categories[0].slug,
                name_en=exam.categories[0].name_en,
                name_bn=exam.categories[0].name_bn,
            )
            if exam.categories
            else None
        )
    )

    all_cats = [
        ExamCategorySimple(
            id=c.id,
            slug=c.slug,
            name_en=c.name_en,
            name_bn=c.name_bn,
        )
        for c in (exam.categories or ([exam.category] if exam.category else []))
    ]

    return ExamListItem(
        id=exam.id,
        slug=exam.slug,
        title_en=exam.title_en,
        title_bn=exam.title_bn,
        description_en=exam.description_en,
        description_bn=exam.description_bn,
        category=primary_cat,
        categories=all_cats,
        is_featured=exam.is_featured,
        subject=exam.subject,
        chapter=exam.chapter,
        suitable_for=exam.suitable_for or [],
        exam_type=exam.exam_type,
        duration_minutes=exam.duration_minutes,
        total_marks=exam.total_marks,
        positive_marks_per_question=exam.positive_marks_per_question,
        negative_marks_per_question=exam.negative_marks_per_question,
        pass_percentage=exam.pass_percentage,
        is_published=exam.is_published,
        is_free=exam.is_free,
        question_count=len(exam.exam_questions),
    )


@router.patch("/exams/{exam_id}/featured", response_model=ExamListItem)
async def toggle_exam_featured(
    exam_id: uuid.UUID,
    is_featured: Optional[bool] = Query(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Toggle or set the is_featured state of a mock test directly from admin list."""
    res = await db.execute(
        select(Exam)
        .options(selectinload(Exam.category), selectinload(Exam.categories), selectinload(Exam.exam_questions))
        .where(Exam.id == exam_id)
    )
    exam = res.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Exam not found")

    if is_featured is None:
        exam.is_featured = not exam.is_featured
    else:
        exam.is_featured = is_featured

    await db.commit()
    await db.refresh(exam, ["category", "categories", "exam_questions"])

    primary_cat = (
        ExamCategorySimple(
            id=exam.category.id,
            slug=exam.category.slug,
            name_en=exam.category.name_en,
            name_bn=exam.category.name_bn,
        )
        if exam.category
        else (
            ExamCategorySimple(
                id=exam.categories[0].id,
                slug=exam.categories[0].slug,
                name_en=exam.categories[0].name_en,
                name_bn=exam.categories[0].name_bn,
            )
            if exam.categories
            else None
        )
    )

    all_cats = [
        ExamCategorySimple(
            id=c.id,
            slug=c.slug,
            name_en=c.name_en,
            name_bn=c.name_bn,
        )
        for c in (exam.categories or ([exam.category] if exam.category else []))
    ]

    return ExamListItem(
        id=exam.id,
        slug=exam.slug,
        title_en=exam.title_en,
        title_bn=exam.title_bn,
        description_en=exam.description_en,
        description_bn=exam.description_bn,
        category=primary_cat,
        categories=all_cats,
        is_featured=exam.is_featured,
        subject=exam.subject,
        chapter=exam.chapter,
        suitable_for=exam.suitable_for or [],
        exam_type=exam.exam_type,
        duration_minutes=exam.duration_minutes,
        total_marks=exam.total_marks,
        positive_marks_per_question=exam.positive_marks_per_question,
        negative_marks_per_question=exam.negative_marks_per_question,
        pass_percentage=exam.pass_percentage,
        is_published=exam.is_published,
        is_free=exam.is_free,
        question_count=len(exam.exam_questions),
    )


@router.delete("/exams/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mock_test(
    exam_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete an examination."""
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Exam not found")
    await db.delete(exam)
    await db.commit()
    return None


@router.post("/categories", response_model=ExamCategorySimple, status_code=status.HTTP_201_CREATED)
async def create_exam_category(
    payload: CategoryCreateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new exam category directly from Admin Panel."""
    name_en = payload.name_en.strip() if payload.name_en else ""
    if not name_en:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Category English name is required.",
        )

    name_bn = payload.name_bn.strip() if payload.name_bn and payload.name_bn.strip() else None

    raw_slug = payload.slug or name_en.lower()
    clean_slug = re.sub(r"[^a-z0-9]+", "-", raw_slug.lower()).strip("-")
    if not clean_slug:
        clean_slug = f"cat-{uuid.uuid4().hex[:6]}"

    # Case-insensitive deduplication check on slug or name_en
    res = await db.execute(
        select(ExamCategory)
        .where(
            or_(
                ExamCategory.slug == clean_slug,
                func.lower(ExamCategory.name_en) == func.lower(name_en),
            )
        )
    )
    existing = res.scalar_one_or_none()
    if existing:
        return ExamCategorySimple(
            id=existing.id,
            slug=existing.slug,
            name_en=existing.name_en,
            name_bn=existing.name_bn,
            description_en=existing.description_en,
            is_active=existing.is_active,
        )

    cat = ExamCategory(
        id=uuid.uuid4(),
        slug=clean_slug,
        name_en=name_en,
        name_bn=name_bn,
        description_en=payload.description_en.strip() if payload.description_en else None,
        is_active=True,
    )
    db.add(cat)
    await db.commit()
    await db.refresh(cat)
    return ExamCategorySimple(
        id=cat.id,
        slug=cat.slug,
        name_en=cat.name_en,
        name_bn=cat.name_bn,
        description_en=cat.description_en,
        is_active=cat.is_active,
    )


@router.put("/categories/{category_identifier}", response_model=ExamCategorySimple)
async def update_exam_category(
    category_identifier: str,
    payload: CategoryUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update an existing exam category / tag."""
    cat_query = select(ExamCategory)
    try:
        cat_uuid = uuid.UUID(category_identifier)
        cat_query = cat_query.where(ExamCategory.id == cat_uuid)
    except ValueError:
        cat_query = cat_query.where(ExamCategory.slug == category_identifier)

    res = await db.execute(cat_query)
    cat = res.scalar_one_or_none()
    if not cat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )

    if payload.name_en is not None:
        name_en = payload.name_en.strip()
        if not name_en:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Category English name cannot be empty.",
            )
        dup_name = await db.execute(
            select(ExamCategory).where(
                func.lower(ExamCategory.name_en) == func.lower(name_en),
                ExamCategory.id != cat.id,
            )
        )
        if dup_name.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Another category with name '{name_en}' already exists.",
            )
        cat.name_en = name_en

    if payload.name_bn is not None:
        cat.name_bn = payload.name_bn.strip() if payload.name_bn and payload.name_bn.strip() else None

    if payload.slug is not None:
        raw_slug = payload.slug.strip()
        clean_slug = re.sub(r"[^a-z0-9]+", "-", raw_slug.lower()).strip("-")
        if not clean_slug:
            clean_slug = f"cat-{uuid.uuid4().hex[:6]}"
        dup_slug = await db.execute(
            select(ExamCategory).where(
                ExamCategory.slug == clean_slug,
                ExamCategory.id != cat.id,
            )
        )
        if dup_slug.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Another category with slug '{clean_slug}' already exists.",
            )
        cat.slug = clean_slug

    if payload.description_en is not None:
        cat.description_en = payload.description_en.strip() if payload.description_en.strip() else None

    if payload.is_active is not None:
        cat.is_active = payload.is_active

    await db.commit()
    await db.refresh(cat)

    return ExamCategorySimple(
        id=cat.id,
        slug=cat.slug,
        name_en=cat.name_en,
        name_bn=cat.name_bn,
        description_en=cat.description_en,
        is_active=cat.is_active,
    )


@router.delete("/categories/{category_identifier}", status_code=status.HTTP_200_OK)
async def delete_exam_category(
    category_identifier: str,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete an exam category / tag safely without deleting associated mock tests."""
    cat_query = select(ExamCategory)
    try:
        cat_uuid = uuid.UUID(category_identifier)
        cat_query = cat_query.where(ExamCategory.id == cat_uuid)
    except ValueError:
        cat_query = cat_query.where(ExamCategory.slug == category_identifier)

    res = await db.execute(cat_query)
    cat = res.scalar_one_or_none()
    if not cat:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Category not found.",
        )

    deleted_info = {
        "status": "deleted",
        "id": str(cat.id),
        "slug": cat.slug,
        "name_en": cat.name_en,
    }

    # If any exams have legacy category_id == cat.id, set category_id to NULL
    await db.execute(
        Exam.__table__.update()
        .where(Exam.category_id == cat.id)
        .values(category_id=None)
    )

    await db.delete(cat)
    await db.commit()

    return deleted_info


@router.get("/exams/{exam_id}/export-csv")
async def export_exam_questions_csv(
    exam_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Export all questions of an exam as a clean, standardized CSV file."""
    query = (
        select(Exam)
        .options(
            selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options)
        )
        .where(Exam.id == exam_id)
    )
    res = await db.execute(query)
    exam = res.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Exam not found")

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "statement_en", "statement_bn",
        "option_a_en", "option_a_bn",
        "option_b_en", "option_b_bn",
        "option_c_en", "option_c_bn",
        "option_d_en", "option_d_bn",
        "correct_option",
        "explanation_en", "explanation_bn",
        "difficulty",
    ])

    for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
        q = eq.question
        rev = q.revisions[0] if q.revisions else None
        if not rev:
            continue
        opt_map = {o.option_key: o for o in rev.options}
        correct_opt = next((o.option_key for o in rev.options if o.is_correct), "A")

        writer.writerow([
            rev.statement_en or "",
            rev.statement_bn or "",
            opt_map.get("A").text_en if opt_map.get("A") else "",
            opt_map.get("A").text_bn if opt_map.get("A") else "",
            opt_map.get("B").text_en if opt_map.get("B") else "",
            opt_map.get("B").text_bn if opt_map.get("B") else "",
            opt_map.get("C").text_en if opt_map.get("C") else "",
            opt_map.get("C").text_bn if opt_map.get("C") else "",
            opt_map.get("D").text_en if opt_map.get("D") else "",
            opt_map.get("D").text_bn if opt_map.get("D") else "",
            correct_opt,
            rev.explanation_en or "",
            rev.explanation_bn or "",
            "MEDIUM",
        ])

    filename = f"{exam.slug or 'exam'}_questions.csv"
    # Prefix with UTF-8 BOM so spreadsheet apps (Excel) correctly render Bengali text
    bom_csv = "\ufeff" + output.getvalue()
    return Response(
        content=bom_csv,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.put("/questions/{question_id}")
async def update_question_and_options(
    question_id: uuid.UUID,
    payload: BulkQuestionItem,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update or correct a question's statement, options, correct key, and explanation."""
    q_res = await db.execute(
        select(Question)
        .options(selectinload(Question.revisions).selectinload(QuestionRevision.options))
        .where(Question.id == question_id)
    )
    question = q_res.scalar_one_or_none()
    if not question:
        raise NotFoundException("Question not found")

    rev = question.revisions[0] if question.revisions else None
    if not rev:
        raise NotFoundException("Question revision not found")

    rev.statement_en = payload.statement_en
    rev.statement_bn = payload.statement_bn
    rev.explanation_en = payload.explanation_en
    rev.explanation_bn = payload.explanation_bn
    question.difficulty = payload.difficulty

    correct_key = payload.correct_option.strip().upper()
    for opt in rev.options:
        if opt.option_key == "A":
            opt.text_en = payload.option_a_en
            opt.text_bn = payload.option_a_bn
            opt.is_correct = (correct_key == "A")
        elif opt.option_key == "B":
            opt.text_en = payload.option_b_en
            opt.text_bn = payload.option_b_bn
            opt.is_correct = (correct_key == "B")
        elif opt.option_key == "C":
            opt.text_en = payload.option_c_en
            opt.text_bn = payload.option_c_bn
            opt.is_correct = (correct_key == "C")
        elif opt.option_key == "D":
            opt.text_en = payload.option_d_en
            opt.text_bn = payload.option_d_bn
            opt.is_correct = (correct_key == "D")

    # Bump exam version for all exams referencing this question to preserve version tracking
    eq_res = await db.execute(
        select(ExamQuestion).where(ExamQuestion.question_id == question_id)
    )
    exam_questions = eq_res.scalars().all()
    exam_ids = {eq.exam_id for eq in exam_questions}
    if exam_ids:
        exams_res = await db.execute(select(Exam).where(Exam.id.in_(exam_ids)))
        for ex in exams_res.scalars().all():
            ex.version = (getattr(ex, "version", 1) or 1) + 1

    await db.commit()
    return {"status": "success", "message": "Question updated successfully"}


@router.delete("/exams/{exam_id}/questions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_question_from_mock_test(
    exam_id: uuid.UUID,
    question_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Remove a question from an exam."""
    res = await db.execute(
        select(ExamQuestion).where(
            ExamQuestion.exam_id == exam_id, ExamQuestion.question_id == question_id
        )
    )
    eq = res.scalar_one_or_none()
    if eq:
        await db.delete(eq)
        exam_res = await db.execute(select(Exam).where(Exam.id == exam_id))
        exam_obj = exam_res.scalar_one_or_none()
        if exam_obj:
            exam_obj.version = (getattr(exam_obj, "version", 1) or 1) + 1
        await db.commit()
    return None


# --- Bulk Sheet & AI Ingestion Endpoints ---
@router.get("/template/csv")
async def download_csv_template():
    """Returns downloadable standard CSV template for question papers."""
    content = generate_csv_template()
    return PlainTextResponse(
        content=content,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=question_paper_template.csv"},
    )


@router.post("/upload-sheet", response_model=List[BulkQuestionItem])
async def upload_question_sheet(
    file: UploadFile = File(...),
    language_mode: str = Form("BILINGUAL"),
    admin: AuthenticatedUser = Depends(get_current_admin),
):
    """
    Upload an Excel (.xlsx) or CSV file.
    Parses questions and returns a structured preview for the admin to review/edit before publishing.
    """
    contents = await file.read()
    filename = file.filename or "sheet.csv"
    parsed_questions = parse_excel_or_csv(contents, filename, language_mode=language_mode)
    if not parsed_questions:
        raise HTTPException(
            status_code=400,
            detail="Could not parse any questions from the uploaded file. Please verify the file has data rows.",
        )
    return [
        BulkQuestionItem(
            statement_en=_clean_str_or_none(q.get("statement_en")),
            statement_bn=_clean_str_or_none(q.get("statement_bn")),
            option_a_en=_clean_str_or_none(q.get("option_a_en")),
            option_a_bn=_clean_str_or_none(q.get("option_a_bn")),
            option_b_en=_clean_str_or_none(q.get("option_b_en")),
            option_b_bn=_clean_str_or_none(q.get("option_b_bn")),
            option_c_en=_clean_str_or_none(q.get("option_c_en")),
            option_c_bn=_clean_str_or_none(q.get("option_c_bn")),
            option_d_en=_clean_str_or_none(q.get("option_d_en")),
            option_d_bn=_clean_str_or_none(q.get("option_d_bn")),
            correct_option=q.get("correct_option", "A"),
            explanation_en=_clean_str_or_none(q.get("explanation_en")),
            explanation_bn=_clean_str_or_none(q.get("explanation_bn")),
            difficulty=q.get("difficulty", "MEDIUM"),
        )
        for q in parsed_questions
    ]


@router.post("/exams/{exam_id}/upload", response_model=ExamUploadResponse)
async def upload_exam_questions_file(
    exam_id: uuid.UUID,
    file: UploadFile = File(...),
    language_mode: str = Form("BILINGUAL"),
    x_gemini_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Parses questions from CSV/Excel, saves them to the exam,
    and immediately kicks off asynchronous background AI solution pre-generation.
    """
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Examination not found")

    contents = await file.read()
    filename = file.filename or "sheet.csv"
    parsed_questions = parse_excel_or_csv(contents, filename, language_mode=language_mode)
    if not parsed_questions:
        raise HTTPException(
            status_code=400,
            detail="Could not parse any questions from the uploaded file.",
        )

    # Resolve default topic
    topic_res = await db.execute(select(Topic).limit(1))
    topic = topic_res.scalar_one_or_none()
    if not topic:
        default_subj = Subject(
            id=uuid.uuid4(),
            category_id=exam.category_id,
            slug=f"general-studies-{uuid.uuid4().hex[:6]}",
            name_en="General Studies",
            name_bn="সাধারণ জ্ঞান",
        )
        db.add(default_subj)
        await db.flush()
        topic = Topic(
            id=uuid.uuid4(),
            subject_id=default_subj.id,
            slug=f"mock-questions-{uuid.uuid4().hex[:6]}",
            name_en="Mock Test Questions",
            name_bn="মক টেস্ট প্রশ্নাবলী",
        )
        db.add(topic)
        await db.flush()

    # Clear existing questions for clean upload
    await db.execute(delete(ExamQuestion).where(ExamQuestion.exam_id == exam.id))
    await db.flush()

    admin_uuid = None
    try:
        admin_uuid = uuid.UUID(admin.id)
    except Exception:
        admin_uuid = None

    service = QuestionService(db)
    for idx, item in enumerate(parsed_questions, start=1):
        correct_key = item.get("correct_option", "A").strip().upper()
        # Explicitly clean strings / convert NaN, empty string to None
        opt_a_en = _clean_str_or_none(item.get("option_a_en"))
        opt_a_bn = _clean_str_or_none(item.get("option_a_bn"))
        opt_b_en = _clean_str_or_none(item.get("option_b_en"))
        opt_b_bn = _clean_str_or_none(item.get("option_b_bn"))
        opt_c_en = _clean_str_or_none(item.get("option_c_en"))
        opt_c_bn = _clean_str_or_none(item.get("option_c_bn"))
        opt_d_en = _clean_str_or_none(item.get("option_d_en"))
        opt_d_bn = _clean_str_or_none(item.get("option_d_bn"))
        stmt_en = _clean_str_or_none(item.get("statement_en"))
        stmt_bn = _clean_str_or_none(item.get("statement_bn"))
        exp_en = _clean_str_or_none(item.get("explanation_en"))
        exp_bn = _clean_str_or_none(item.get("explanation_bn"))

        options = [
            QuestionOptionCreate(option_key="A", text_en=opt_a_en, text_bn=opt_a_bn, is_correct=(correct_key == "A")),
            QuestionOptionCreate(option_key="B", text_en=opt_b_en, text_bn=opt_b_bn, is_correct=(correct_key == "B")),
            QuestionOptionCreate(option_key="C", text_en=opt_c_en, text_bn=opt_c_bn, is_correct=(correct_key == "C")),
            QuestionOptionCreate(option_key="D", text_en=opt_d_en, text_bn=opt_d_bn, is_correct=(correct_key == "D")),
        ]
        q_create = QuestionCreate(
            topic_id=topic.id,
            difficulty=item.get("difficulty", "MEDIUM"),
            status="PUBLISHED",
            statement_en=stmt_en,
            statement_bn=stmt_bn,
            explanation_en=exp_en,
            explanation_bn=exp_bn,
            options=options,
        )
        q = await service.create_question(q_create, creator_id=admin_uuid)
        eq = ExamQuestion(
            id=uuid.uuid4(),
            exam_id=exam.id,
            question_id=q.id,
            order_index=idx,
        )
        db.add(eq)

    completed_solutions = sum(1 for q in parsed_questions if q.get("explanation_en") or q.get("explanation_bn"))
    exam.ai_total_questions = len(parsed_questions)
    exam.ai_processed_questions = completed_solutions

    # Zero-Cost Optimization: If all questions already have explanations in sheet, skip AI queue entirely!
    if completed_solutions >= len(parsed_questions) and len(parsed_questions) > 0:
        exam.ai_processing_status = "COMPLETED"
        await db.commit()
        return ExamUploadResponse(
            exam_id=exam.id,
            total_uploaded=len(parsed_questions),
            status="COMPLETED",
            message=f"All {len(parsed_questions)} questions uploaded with complete pre-existing solutions. AI background generation skipped (zero API cost).",
        )

    await db.commit()

    # Enqueue job in persistent database queue for missing solutions
    job = await enqueue_exam_processing(db, exam.id, explicit_api_key=x_gemini_key)

    return ExamUploadResponse(
        exam_id=exam.id,
        total_uploaded=len(parsed_questions),
        status=job.status,
        message=f"Questions uploaded successfully. Job {job.id} enqueued in persistent processing queue for {len(parsed_questions) - completed_solutions} questions.",
    )


@router.post("/exams/{exam_id}/generate-solutions-bg", response_model=ExamUploadResponse)
async def trigger_generate_solutions_bg(
    exam_id: uuid.UUID,
    x_gemini_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Enqueues an existing exam in ExamProcessingQueue for persistent background
    AI solution pre-generation. Resistant against server restarts and concurrent uploads.
    """
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Examination not found")

    total_q_stmt = select(func.count(ExamQuestion.id)).where(ExamQuestion.exam_id == exam.id)
    total_res = await db.execute(total_q_stmt)
    total = total_res.scalar_one()

    exam.ai_total_questions = total
    await db.commit()

    job = await enqueue_exam_processing(db, exam.id, explicit_api_key=x_gemini_key)

    return ExamUploadResponse(
        exam_id=exam.id,
        total_uploaded=total,
        status=job.status,
        message=f"Job {job.id} enqueued in persistent database processing queue.",
    )


@router.post("/exams/{exam_id}/translate-missing", response_model=ExamTranslateMissingResponse)
async def translate_exam_missing_languages(
    exam_id: uuid.UUID,
    x_gemini_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    One-Click AI Translation:
    Scans all questions for an exam and uses gpt-4o-mini with rate-limiting & backoff
    to translate missing statements and options into English or Bengali.
    ONLY updates fields that are currently None or empty.
    Does NOT touch existing hint/solution fields.
    """
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Examination not found")

    query = (
        select(ExamQuestion)
        .options(
            selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options)
        )
        .where(ExamQuestion.exam_id == exam_id)
        .order_by(ExamQuestion.order_index)
    )
    res = await db.execute(query)
    eq_list = res.scalars().all()

    total_scanned = len(eq_list)
    if total_scanned == 0:
        return ExamTranslateMissingResponse(
            status="success",
            exam_id=exam.id,
            translated_count=0,
            total_scanned=0,
            message="No questions found in this examination.",
        )

    # 1. Fetch questions with missing translations
    questions_to_translate: List[QuestionRevision] = []
    for eq in eq_list:
        q = eq.question
        rev = q.revisions[0] if q.revisions else None
        if not rev:
            continue
        st_en = (rev.statement_en or "").strip()
        st_bn = (rev.statement_bn or "").strip()
        needs_trans = False
        if not st_en or not st_bn:
            needs_trans = True
        elif st_en.lower() == st_bn.lower():
            needs_trans = True
        else:
            for opt in rev.options:
                opt_en = (opt.text_en or "").strip()
                opt_bn = (opt.text_bn or "").strip()
                if not opt_en or not opt_bn:
                    needs_trans = True
                    break
                if opt_en.lower() == opt_bn.lower() and not opt_en.replace(".", "").isdigit():
                    needs_trans = True
                    break
        if needs_trans:
            questions_to_translate.append(rev)

    if not questions_to_translate:
        return ExamTranslateMissingResponse(
            status="success",
            exam_id=exam.id,
            translated_count=0,
            total_scanned=total_scanned,
            message="All questions in this mock test are already fully bilingual.",
        )

    # 2. Pass questions through rate-limited service (asyncio.Semaphore(3))
    sem = asyncio.Semaphore(3)
    translated_count = 0

    async def process_translation(rev: QuestionRevision):
        nonlocal translated_count
        async with sem:
            try:
                options_data = [
                    {
                        "key": opt.option_key,
                        "text_en": opt.text_en or "",
                        "text_bn": opt.text_bn or "",
                    }
                    for opt in sorted(rev.options, key=lambda o: o.option_key)
                ]

                ai_res = await translate_exam_question_bilingual(
                    statement_en=rev.statement_en,
                    statement_bn=rev.statement_bn,
                    options_data=options_data,
                    explicit_api_key=x_gemini_key,
                )

                trans_st_en = ai_res.get("translated_statement_en")
                trans_st_bn = ai_res.get("translated_statement_bn")

                updated = False
                # Merge into statements ONLY if currently None or empty
                if trans_st_en and (not rev.statement_en or not rev.statement_en.strip()):
                    rev.statement_en = trans_st_en.strip()
                    updated = True
                if trans_st_bn and (not rev.statement_bn or not rev.statement_bn.strip()):
                    rev.statement_bn = trans_st_bn.strip()
                    updated = True

                # Disambiguate identical copy-pasted statements
                if rev.statement_en and rev.statement_bn and (rev.statement_en.strip().lower() == rev.statement_bn.strip().lower()):
                    if trans_st_bn and not any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in rev.statement_bn):
                        rev.statement_bn = trans_st_bn.strip()
                        updated = True
                    elif trans_st_en and any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in rev.statement_en):
                        rev.statement_en = trans_st_en.strip()
                        updated = True

                trans_opts_en = ai_res.get("translated_options_en") or {}
                trans_opts_bn = ai_res.get("translated_options_bn") or {}

                def extract_opt_val(source, key: str, index: int) -> Optional[str]:
                    if isinstance(source, dict):
                        val = source.get(key) or source.get(key.lower()) or source.get(str(index))
                        return str(val).strip() if val is not None else None
                    elif isinstance(source, list) and 0 <= index < len(source):
                        val = source[index]
                        return str(val).strip() if val is not None else None
                    return None

                for idx, opt in enumerate(sorted(rev.options, key=lambda o: o.option_key)):
                    opt_key = opt.option_key
                    new_en = extract_opt_val(trans_opts_en, opt_key, idx)
                    new_bn = extract_opt_val(trans_opts_bn, opt_key, idx)

                    # Merge into options ONLY if currently None or empty
                    if new_en and (not opt.text_en or not opt.text_en.strip()):
                        opt.text_en = new_en
                        updated = True
                    if new_bn and (not opt.text_bn or not opt.text_bn.strip()):
                        opt.text_bn = new_bn
                        updated = True

                    # Handle copy-pasted options
                    if opt.text_en and opt.text_bn and (opt.text_en.strip().lower() == opt.text_bn.strip().lower()):
                        if new_bn and not any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in opt.text_bn):
                            opt.text_bn = new_bn
                            updated = True
                        elif new_en and any(ord(c) >= 0x0980 and ord(c) <= 0x09FF for c in opt.text_en):
                            opt.text_en = new_en
                            updated = True

                if updated:
                    translated_count += 1
            except Exception as e:
                print(f"Error translating question revision {rev.id}: {e}")

    tasks = [process_translation(rev) for rev in questions_to_translate]
    await asyncio.gather(*tasks, return_exceptions=True)

    await db.commit()

    return ExamTranslateMissingResponse(
        status="success",
        exam_id=exam.id,
        translated_count=translated_count,
        total_scanned=total_scanned,
        message=f"Translated missing bilingual content for {translated_count} question(s) successfully.",
    )


@router.get("/exams/{exam_id}/ai-progress", response_model=ExamAiProgressResponse)
async def get_exam_ai_solution_progress(
    exam_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Fast SQL polling endpoint:
    Queries the latest job in ExamProcessingQueue and counts total questions
    in the exam vs questions that have explanation_en or explanation_bn populated.
    """
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Examination not found")

    total_q_stmt = select(func.count(ExamQuestion.id)).where(ExamQuestion.exam_id == exam.id)
    total_res = await db.execute(total_q_stmt)
    total = total_res.scalar_one() or 0

    processed_stmt = (
        select(func.count(ExamQuestion.id))
        .join(Question, ExamQuestion.question_id == Question.id)
        .join(QuestionRevision, Question.id == QuestionRevision.question_id)
        .where(
            ExamQuestion.exam_id == exam.id,
            or_(
                QuestionRevision.explanation_en.isnot(None),
                QuestionRevision.explanation_bn.isnot(None),
            ),
        )
    )
    proc_res = await db.execute(processed_stmt)
    processed = proc_res.scalar_one() or 0

    # Query the latest queue job for this exam
    queue_stmt = (
        select(ExamProcessingQueue)
        .where(ExamProcessingQueue.exam_id == exam.id)
        .order_by(ExamProcessingQueue.created_at.desc())
        .limit(1)
    )
    queue_res = await db.execute(queue_stmt)
    latest_job = queue_res.scalar_one_or_none()

    is_complete = (processed >= total) if total > 0 else (latest_job is not None and latest_job.status == "COMPLETED")
    
    if is_complete:
        current_status = "COMPLETED"
    elif latest_job:
        current_status = latest_job.status  # PENDING, PROCESSING, FAILED, COMPLETED
    else:
        current_status = exam.ai_processing_status or "NONE"

    if is_complete and exam.ai_processing_status != "COMPLETED":
        exam.ai_processing_status = "COMPLETED"
        exam.ai_processed_questions = processed
        await db.commit()

    return ExamAiProgressResponse(
        exam_id=exam.id,
        total=total,
        processed=processed,
        is_complete=is_complete,
        status=current_status,
        job_id=latest_job.id if latest_job else None,
        queue_status=latest_job.status if latest_job else None,
        error_log=latest_job.error_log if latest_job else None,
    )


@router.post("/ingest-pdf", response_model=List[BulkQuestionItem])
@router.post("/ai/extract-pdf", response_model=List[BulkQuestionItem])
async def upload_pdf_ai_extract(
    file: UploadFile = File(...),
    language_mode: str = Form("BILINGUAL"),
    x_gemini_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
):
    """
    Vision-Based PDF Question Paper Ingestion:
    Sends raw PDF bytes directly to Gemini 1.5 Flash multimodal vision.
    Visually preserves complex Bengali script (যুক্তাক্ষর - juktakkhor),
    mathematical formulas, and option alignments without font corruption.
    """
    contents = await file.read()
    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400, detail="Only PDF files are supported for AI extraction."
        )

    try:
        # First attempt native vision ingestion pipeline
        extracted = await ingest_pdf_vision(
            contents, explicit_api_key=x_gemini_key, language_mode=language_mode
        )
    except Exception as e:
        print(f"Vision PDF ingestion failed, falling back to parser: {e}")
        extracted = await extract_questions_from_pdf(contents, explicit_api_key=x_gemini_key)
        if language_mode == "BENGALI_ONLY":
            extracted = [
                {
                    **q,
                    "statement_en": None,
                    "option_a_en": None,
                    "option_b_en": None,
                    "option_c_en": None,
                    "option_d_en": None,
                    "explanation_en": None,
                    "statement_bn": q.get("statement_bn") or q.get("statement_en"),
                    "option_a_bn": q.get("option_a_bn") or q.get("option_a_en"),
                    "option_b_bn": q.get("option_b_bn") or q.get("option_b_en"),
                    "option_c_bn": q.get("option_c_bn") or q.get("option_c_en"),
                    "option_d_bn": q.get("option_d_bn") or q.get("option_d_en"),
                }
                for q in extracted
            ]
        elif language_mode == "ENGLISH_ONLY":
            extracted = [
                {
                    **q,
                    "statement_bn": None,
                    "option_a_bn": None,
                    "option_b_bn": None,
                    "option_c_bn": None,
                    "option_d_bn": None,
                    "explanation_bn": None,
                }
                for q in extracted
            ]

    if not extracted:
        raise HTTPException(
            status_code=422,
            detail="Could not extract any questions from this PDF. Please verify the document contains multiple-choice questions.",
        )

    return [BulkQuestionItem(**q) for q in extracted]


@router.post("/translate-question", response_model=BulkQuestionItem)
async def translate_single_question_endpoint(
    payload: BulkQuestionItem,
    x_gemini_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
):
    """
    Smart Bilingual Expansion:
    Translates missing Bengali fields from English (or vice versa)
    using Gemini 1.5 Flash, strictly tailored for competitive government exams (WBPSC).
    """
    try:
        expanded = await expand_bilingual_question(
            payload.model_dump(), explicit_api_key=x_gemini_key
        )
        return BulkQuestionItem(**expanded)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Auto-translation failed: {str(e)}",
        )


@router.post("/mock-tests/setup", response_model=ExamListItem, status_code=status.HTTP_201_CREATED)
async def setup_custom_mock_test(
    payload: MockTestSetupRequest,
    x_gemini_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new Mock Test with name, rules, and attached question sheet."""
    # 1. Resolve Category (supports multi-category selection with single fallback)
    resolved_categories: List[ExamCategory] = []
    if payload.category_ids:
        c_res = await db.execute(select(ExamCategory).where(ExamCategory.id.in_(payload.category_ids)))
        resolved_categories = list(c_res.scalars().all())
    elif payload.category_slugs:
        c_res = await db.execute(select(ExamCategory).where(ExamCategory.slug.in_(payload.category_slugs)))
        resolved_categories = list(c_res.scalars().all())
    elif payload.category_slug:
        c_res = await db.execute(select(ExamCategory).where(ExamCategory.slug == payload.category_slug))
        cat = c_res.scalar_one_or_none()
        if cat:
            resolved_categories = [cat]

    if not resolved_categories:
        cat_res = await db.execute(select(ExamCategory).limit(1))
        first_cat = cat_res.scalar_one_or_none()
        if first_cat:
            resolved_categories = [first_cat]
        else:
            first_cat = ExamCategory(
                id=uuid.uuid4(),
                slug="wbcs",
                name_en="West Bengal Civil Service (WBCS)",
                name_bn="ওয়েস্ট বেঙ্গল সিভিল সার্ভিস (WBCS)",
            )
            db.add(first_cat)
            await db.flush()
            resolved_categories = [first_cat]

    category = resolved_categories[0]

    # Check if this is an update to an existing exam (by ID or existing slug)
    existing_exam: Optional[Exam] = None
    if payload.id:
        res = await db.execute(
            select(Exam)
            .options(selectinload(Exam.category), selectinload(Exam.categories), selectinload(Exam.exam_questions))
            .where(Exam.id == payload.id)
        )
        existing_exam = res.scalar_one_or_none()
    if not existing_exam and payload.slug:
        res = await db.execute(
            select(Exam)
            .options(selectinload(Exam.category), selectinload(Exam.categories), selectinload(Exam.exam_questions))
            .where(Exam.slug == payload.slug)
        )
        existing_exam = res.scalar_one_or_none()

    if existing_exam:
        existing_exam.category_id = category.id
        existing_exam.category = category
        existing_exam.categories = resolved_categories
        existing_exam.is_featured = payload.is_featured
        existing_exam.title_en = payload.title_en
        existing_exam.title_bn = payload.title_bn
        existing_exam.description_en = payload.description_en
        existing_exam.description_bn = payload.description_bn
        existing_exam.subject = payload.subject
        existing_exam.chapter = payload.chapter
        existing_exam.suitable_for = payload.suitable_for or []
        existing_exam.exam_type = payload.exam_type
        existing_exam.duration_minutes = payload.duration_minutes
        existing_exam.total_marks = payload.total_marks
        existing_exam.positive_marks_per_question = payload.positive_marks_per_question
        existing_exam.negative_marks_per_question = payload.negative_marks_per_question
        existing_exam.pass_percentage = payload.pass_percentage
        existing_exam.is_published = payload.is_published
        existing_exam.is_free = payload.is_free
        exam = existing_exam

        if payload.questions:
            # Clear previous attached questions for clean re-attach
            await db.execute(delete(ExamQuestion).where(ExamQuestion.exam_id == exam.id))
            await db.flush()
    else:
        base_slug = payload.slug or f"{payload.category_slug or 'mock'}-{uuid.uuid4().hex[:8]}"
        slug_check = await db.execute(select(Exam).where(Exam.slug == base_slug))
        if slug_check.scalar_one_or_none():
            generated_slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"
        else:
            generated_slug = base_slug

        exam = Exam(
            id=uuid.uuid4(),
            category_id=category.id,
            category=category,
            categories=resolved_categories,
            is_featured=payload.is_featured,
            slug=generated_slug,
            title_en=payload.title_en,
            title_bn=payload.title_bn,
            description_en=payload.description_en,
            description_bn=payload.description_bn,
            subject=payload.subject,
            chapter=payload.chapter,
            suitable_for=payload.suitable_for or [],
            exam_type=payload.exam_type,
            duration_minutes=payload.duration_minutes,
            total_marks=payload.total_marks,
            positive_marks_per_question=payload.positive_marks_per_question,
            negative_marks_per_question=payload.negative_marks_per_question,
            pass_percentage=payload.pass_percentage,
            is_published=payload.is_published,
            is_free=payload.is_free,
        )
        db.add(exam)
        await db.flush()

    # 2. Attach questions if provided
    if payload.questions:
        topic_res = await db.execute(select(Topic).limit(1))
        topic = topic_res.scalar_one_or_none()
        if not topic:
            default_subj = Subject(
                id=uuid.uuid4(),
                category_id=category.id,
                slug=f"general-studies-{uuid.uuid4().hex[:6]}",
                name_en="General Studies",
                name_bn="সাধারণ জ্ঞান",
            )
            db.add(default_subj)
            await db.flush()
            topic = Topic(
                id=uuid.uuid4(),
                subject_id=default_subj.id,
                slug=f"mock-questions-{uuid.uuid4().hex[:6]}",
                name_en="Mock Test Questions",
                name_bn="মক টেস্ট প্রশ্নাবলী",
            )
            db.add(topic)
            await db.flush()

        topic_id = topic.id

        admin_uuid = None
        try:
            admin_uuid = uuid.UUID(admin.id)
            user_exists = await db.get(User, admin_uuid)
            if not user_exists:
                admin_uuid = None
        except Exception:
            admin_uuid = None

        service = QuestionService(db)
        for idx, item in enumerate(payload.questions, start=1):
            correct_key = item.correct_option.strip().upper()
            # Explicitly clean strings / convert NaN, empty string to None
            opt_a_en = _clean_str_or_none(item.option_a_en)
            opt_a_bn = _clean_str_or_none(item.option_a_bn)
            opt_b_en = _clean_str_or_none(item.option_b_en)
            opt_b_bn = _clean_str_or_none(item.option_b_bn)
            opt_c_en = _clean_str_or_none(item.option_c_en)
            opt_c_bn = _clean_str_or_none(item.option_c_bn)
            opt_d_en = _clean_str_or_none(item.option_d_en)
            opt_d_bn = _clean_str_or_none(item.option_d_bn)
            stmt_en = _clean_str_or_none(item.statement_en)
            stmt_bn = _clean_str_or_none(item.statement_bn)
            exp_en = _clean_str_or_none(item.explanation_en)
            exp_bn = _clean_str_or_none(item.explanation_bn)

            options = [
                QuestionOptionCreate(option_key="A", text_en=opt_a_en, text_bn=opt_a_bn, is_correct=(correct_key == "A")),
                QuestionOptionCreate(option_key="B", text_en=opt_b_en, text_bn=opt_b_bn, is_correct=(correct_key == "B")),
                QuestionOptionCreate(option_key="C", text_en=opt_c_en, text_bn=opt_c_bn, is_correct=(correct_key == "C")),
                QuestionOptionCreate(option_key="D", text_en=opt_d_en, text_bn=opt_d_bn, is_correct=(correct_key == "D")),
            ]
            q_create = QuestionCreate(
                topic_id=topic_id,
                difficulty=item.difficulty,
                status="PUBLISHED",
                statement_en=stmt_en,
                statement_bn=stmt_bn,
                explanation_en=exp_en,
                explanation_bn=exp_bn,
                options=options,
            )
            q = await service.create_question(q_create, creator_id=admin_uuid)
            eq = ExamQuestion(
                id=uuid.uuid4(),
                exam_id=exam.id,
                question_id=q.id,
                order_index=idx,
            )
            db.add(eq)

    if any(
        x is not None
        for x in [
            payload.duration_minutes,
            payload.total_marks,
            payload.positive_marks_per_question,
            payload.negative_marks_per_question,
        ]
    ):
        exam.version = (getattr(exam, "version", 1) or 1) + 1

    await db.commit()
    await db.refresh(exam, ["category", "categories", "exam_questions"])

    if payload.pregenerate_ai_solutions and payload.questions:
        exam.ai_total_questions = len(payload.questions)
        await db.commit()
        await enqueue_exam_processing(db, exam.id, explicit_api_key=x_gemini_key)

    await db.refresh(exam, ["category", "categories", "exam_questions"])

    all_cats = [
        ExamCategorySimple(
            id=c.id,
            slug=c.slug,
            name_en=c.name_en,
            name_bn=c.name_bn,
        )
        for c in (exam.categories or ([category] if category else []))
    ]

    return ExamListItem(
        id=exam.id,
        slug=exam.slug,
        title_en=exam.title_en,
        title_bn=exam.title_bn,
        description_en=exam.description_en,
        description_bn=exam.description_bn,
        category=ExamCategorySimple(
            id=category.id,
            slug=category.slug,
            name_en=category.name_en,
            name_bn=category.name_bn,
        ),
        categories=all_cats,
        is_featured=exam.is_featured,
        subject=exam.subject,
        chapter=exam.chapter,
        suitable_for=exam.suitable_for or [],
        exam_type=exam.exam_type,
        duration_minutes=exam.duration_minutes,
        total_marks=exam.total_marks,
        positive_marks_per_question=exam.positive_marks_per_question,
        negative_marks_per_question=exam.negative_marks_per_question,
        pass_percentage=exam.pass_percentage,
        is_published=exam.is_published,
        is_free=exam.is_free,
        question_count=len(exam.exam_questions),
    )

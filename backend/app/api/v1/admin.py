import asyncio
import csv
from datetime import datetime, timedelta, timezone
import io
import re
import uuid
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, UploadFile, File, Form, Header, Query, Response, status
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, model_validator
from sqlalchemy import func, select, delete, or_, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload, joinedload

from app.core.exceptions import NotFoundException, DomainException
from app.core.security import (
    AuthenticatedUser,
    create_access_token,
    get_current_admin,
    hash_password,
    verify_password,
)
from app.db.models.attempt import ExamAttempt, AttemptAnswer, AttemptResult
from app.db.models.category import ExamCategory, Subject, Topic
from app.db.models.exam import Exam, ExamQuestion, exam_category_associations
from app.db.models.guest import GuestTrial
from app.db.models.queue import ExamProcessingQueue
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.models.user import User
from app.db.models.auth_event import AuthEvent
from app.db.session import get_db
from app.schemas.category import (
    CategoryResponse,
    CategoryCreateRequest,
    CategoryUpdateRequest,
    TopicItem,
    TopicCreateRequest,
)
from app.schemas.analytics import BusinessAnalyticsOverviewResponse
from app.schemas.exam import ExamCreate, ExamListItem, ExamCategorySimple
from app.schemas.question import QuestionCreate, QuestionOptionCreate, QuestionOptionResponse
from app.schemas.promotion import (
    AdminCreditAdjustRequest,
    CouponCreateRequest,
    CouponResponse,
    CouponUpdateRequest,
    PromotionalBannerCreateRequest,
    PromotionalBannerResponse,
    PromotionalBannerUpdateRequest,
    WalletTransactionItem,
)
from app.services.promotion_service import PromotionService
from app.services.wallet_service import WalletService
from app.services.question_service import QuestionService
from app.services.business_analytics_service import get_business_analytics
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
from app.services.pdf_ingestion_service import parse_pdf_questions, normalize_bengali_numerals
from app.services.exam_queue_worker import enqueue_exam_processing
from app.services.ai_settings_service import (
    get_sanitized_ai_settings,
    update_ai_settings as update_ai_settings_svc,
    test_ai_connection as test_ai_connection_svc,
    get_active_ai_config,
)

router = APIRouter(prefix="/admin", tags=["Admin Management"])


# --- Schemas ---
class AISettingsResponse(BaseModel):
    provider: str
    model_name: str
    custom_base_url: Optional[str] = None
    has_api_key: bool
    masked_api_key: Optional[str] = None
    is_fallback_from_env: bool
    base_url: str


class AISettingsUpdateRequest(BaseModel):
    provider: Optional[str] = None
    model_name: Optional[str] = None
    api_key: Optional[str] = None
    custom_base_url: Optional[str] = None


class AITestConnectionRequest(BaseModel):
    provider: Optional[str] = None
    model_name: Optional[str] = None
    api_key: Optional[str] = None
    custom_base_url: Optional[str] = None


class AITestConnectionResponse(BaseModel):
    ok: bool
    latency_ms: int = 0
    model: str
    provider: str
    message: Optional[str] = None
    error: Optional[str] = None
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
    question_id: Optional[uuid.UUID] = None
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
    needs_review: bool = False
    subject: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def clean_empty_strings(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if "question_id" in data and not data["question_id"]:
                data["question_id"] = None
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
                "subject",
            ]:
                if k in data:
                    data[k] = _clean_str_or_none(data.get(k))
        return data


class IngestPdfPreviewResponse(BaseModel):
    exam_id: Optional[uuid.UUID] = None
    exam_title: Optional[str] = None
    total_extracted: int
    needs_review_count: int
    questions: List[BulkQuestionItem]


class IngestPdfCommitRequest(BaseModel):
    exam_id: uuid.UUID
    questions: List[BulkQuestionItem]
    clear_existing: bool = True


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
    is_scheduled_event: bool = False
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None
    syllabus_notes: Optional[str] = None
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
    is_scheduled_event: Optional[bool] = None
    scheduled_start_at: Optional[datetime] = None
    scheduled_end_at: Optional[datetime] = None
    syllabus_notes: Optional[str] = None


class ExamTranslateMissingResponse(BaseModel):
    status: str = "success"
    exam_id: uuid.UUID
    translated_count: int
    total_scanned: int
    message: str


class AuthEventItem(BaseModel):
    id: uuid.UUID
    event_type: str
    email: str
    ip_address: Optional[str] = None
    failure_reason: Optional[str] = None
    created_at: datetime


class AdminAnalyticsSummaryResponse(BaseModel):
    total_aspirants: int
    signups_last_24h: int
    signups_last_7d: int
    total_attempts_submitted: int
    attempts_last_24h: int
    failed_logins_last_24h: int
    recent_auth_events: List[AuthEventItem] = []


class AdminUserItem(BaseModel):
    id: uuid.UUID
    email: str
    phone_number: Optional[str] = None
    full_name: Optional[str]
    role: str
    preferred_language: str = "en"
    subscription_tier: str
    batch_name: Optional[str]
    subscription_status: str
    mock_credits: int = 25
    created_at: datetime
    last_login_at: Optional[datetime] = None
    attempt_count: int = 0
    avg_accuracy_pct: Optional[float] = None
    failed_logins_count: int = 0
    is_active: Optional[bool] = True


class AdminUserUpdateRequest(BaseModel):
    role: Optional[str] = None
    subscription_tier: Optional[str] = None
    batch_name: Optional[str] = None
    subscription_status: Optional[str] = None
    is_active: Optional[bool] = None


class AdminUserStatusUpdateRequest(BaseModel):
    is_active: bool


class UserRecentAttemptItem(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title: str
    attempt_mode: str
    status: str
    score: Optional[float] = None
    total_marks: float = 0.0
    accuracy_percentage: Optional[float] = None
    started_at: datetime
    submitted_at: Optional[datetime] = None


class AspirantActivityResponse(BaseModel):
    user: AdminUserItem
    recent_attempts: List[UserRecentAttemptItem] = []
    recent_auth_events: List[AuthEventItem] = []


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
    failed_count: int = 0


class ExamAiRetryResponse(BaseModel):
    exam_id: uuid.UUID
    status: str
    message: str
    retried_jobs_count: int


class BulkBatchAssignRequest(BaseModel):
    user_ids: List[uuid.UUID]
    batch_name: str


class BulkBatchAssignResponse(BaseModel):
    status: str = "success"
    message: str
    updated_count: int
    batch_name: str


class ExamUploadResponse(BaseModel):
    exam_id: uuid.UUID
    total_uploaded: int
    status: str
    message: str


# --- Authentication Endpoint ---
@router.post("/auth/login", response_model=AdminLoginResponse)
async def admin_login(
    payload: AdminLoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    email = payload.email.lower().strip()
    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else None)
    now = datetime.now(timezone.utc)

    res = await db.execute(select(User).where(User.email == email))
    user = res.scalar_one_or_none()

    if not user or user.role not in ["ADMIN", "MODERATOR"]:
        try:
            event = AuthEvent(
                id=uuid.uuid4(),
                event_type="LOGIN_FAILED",
                email=email,
                ip_address=client_ip,
                failure_reason="ADMIN_ACCESS_DENIED" if user else "USER_NOT_FOUND",
                created_at=now,
            )
            db.add(event)
            await db.commit()
        except Exception:
            await db.rollback()

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: Administrative privileges required.",
        )

    if not user.hashed_password or not verify_password(payload.password, user.hashed_password):
        try:
            event = AuthEvent(
                id=uuid.uuid4(),
                event_type="LOGIN_FAILED",
                email=email,
                ip_address=client_ip,
                failure_reason="INVALID_PASSWORD",
                created_at=now,
            )
            db.add(event)
            await db.commit()
        except Exception:
            await db.rollback()

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    user.last_login_at = now
    try:
        event = AuthEvent(
            id=uuid.uuid4(),
            event_type="LOGIN_SUCCESS",
            email=email,
            ip_address=client_ip,
            created_at=now,
        )
        db.add(event)
        await db.commit()
    except Exception:
        await db.commit()

    token = create_access_token(str(user.id), user.email, user.role)
    return AdminLoginResponse(access_token=token, email=user.email, role=user.role)


# --- Business Operations & Analytics Endpoints ---
@router.get("/analytics/business", response_model=BusinessAnalyticsOverviewResponse)
async def get_admin_business_analytics(
    timeframe: str = Query("7d", pattern="^(24h|7d|30d|all)$"),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns verified, database-backed business metrics for administrative intelligence:
    - Real-time active test takers (last 5m)
    - DAU, WAU, MAU active student counts
    - Daily/weekly/monthly registrations
    - Started vs Completed vs Abandoned attempt ratios
    - Average time spent per completed test and session duration
    - Most popular examination categories
    - High-intent student leads with exhausted mock credits
    - Authentic revenue stats (zero-fabrication guarantee)
    - Platform health indicators
    """
    return await get_business_analytics(db=db, timeframe=timeframe)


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

    # Get average accuracy percentage per user
    avg_acc_query = (
        select(ExamAttempt.user_id, func.avg(AttemptResult.accuracy_percentage))
        .join(AttemptResult, AttemptResult.attempt_id == ExamAttempt.id)
        .group_by(ExamAttempt.user_id)
    )
    acc_res = await db.execute(avg_acc_query)
    acc_map = {row[0]: round(float(row[1]), 1) if row[1] is not None else None for row in acc_res.all()}

    # Get failed login count per user email
    failed_logins_query = (
        select(AuthEvent.email, func.count(AuthEvent.id))
        .where(AuthEvent.event_type == "LOGIN_FAILED")
        .group_by(AuthEvent.email)
    )
    fail_res = await db.execute(failed_logins_query)
    fail_map = dict(fail_res.all())

    user_items = []
    for u in users:
        user_items.append(
            AdminUserItem(
                id=u.id,
                email=u.email,
                phone_number=getattr(u, "phone_number", None),
                full_name=u.full_name,
                role=u.role,
                preferred_language=getattr(u, "preferred_language", "en") or "en",
                subscription_tier=u.subscription_tier or "FREE",
                batch_name=u.batch_name or "General 2025 Aspirant Batch",
                subscription_status=u.subscription_status or "ACTIVE",
                mock_credits=getattr(u, "mock_credits", None) if getattr(u, "mock_credits", None) is not None else 25,
                created_at=u.created_at,
                last_login_at=getattr(u, "last_login_at", None),
                attempt_count=attempt_map.get(u.id, 0),
                avg_accuracy_pct=acc_map.get(u.id),
                failed_logins_count=fail_map.get(u.email, 0),
                is_active=False if getattr(u, "is_active", None) is False else True,
            )
        )
    return user_items


@router.get("/analytics/summary", response_model=AdminAnalyticsSummaryResponse)
async def get_admin_analytics_summary(
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Returns platform-wide summary KPIs for student onboarding, attempts, and auth friction."""
    now = datetime.now(timezone.utc)
    t_24h = now - timedelta(hours=24)
    t_7d = now - timedelta(days=7)

    # Total aspirants
    tot_users_res = await db.execute(select(func.count(User.id)))
    total_aspirants = tot_users_res.scalar() or 0

    # Signups last 24h & 7d
    s_24h_res = await db.execute(select(func.count(User.id)).where(User.created_at >= t_24h))
    signups_last_24h = s_24h_res.scalar() or 0

    s_7d_res = await db.execute(select(func.count(User.id)).where(User.created_at >= t_7d))
    signups_last_7d = s_7d_res.scalar() or 0

    # Attempts submitted total & 24h
    tot_att_res = await db.execute(
        select(func.count(ExamAttempt.id)).where(ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]))
    )
    total_attempts_submitted = tot_att_res.scalar() or 0

    att_24h_res = await db.execute(
        select(func.count(ExamAttempt.id)).where(
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
            or_(ExamAttempt.submitted_at >= t_24h, ExamAttempt.started_at >= t_24h),
        )
    )
    attempts_last_24h = att_24h_res.scalar() or 0

    # Failed logins in last 24h
    fail_24h_res = await db.execute(
        select(func.count(AuthEvent.id)).where(
            AuthEvent.event_type == "LOGIN_FAILED",
            AuthEvent.created_at >= t_24h,
        )
    )
    failed_logins_last_24h = fail_24h_res.scalar() or 0

    # Recent auth events (up to 50)
    events_res = await db.execute(
        select(AuthEvent).order_by(AuthEvent.created_at.desc()).limit(50)
    )
    recent_events = events_res.scalars().all()

    return AdminAnalyticsSummaryResponse(
        total_aspirants=total_aspirants,
        signups_last_24h=signups_last_24h,
        signups_last_7d=signups_last_7d,
        total_attempts_submitted=total_attempts_submitted,
        attempts_last_24h=attempts_last_24h,
        failed_logins_last_24h=failed_logins_last_24h,
        recent_auth_events=[
            AuthEventItem(
                id=ev.id,
                event_type=ev.event_type,
                email=ev.email,
                ip_address=ev.ip_address,
                failure_reason=ev.failure_reason,
                created_at=ev.created_at,
            )
            for ev in recent_events
        ],
    )


@router.get("/analytics/auth-events", response_model=List[AuthEventItem])
async def get_admin_auth_events(
    event_type: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Returns recent auth events for login/signup troubleshooting."""
    q = select(AuthEvent).order_by(AuthEvent.created_at.desc()).limit(limit)
    if event_type:
        q = q.where(AuthEvent.event_type == event_type)
    res = await db.execute(q)
    events = res.scalars().all()
    return [
        AuthEventItem(
            id=ev.id,
            event_type=ev.event_type,
            email=ev.email,
            ip_address=ev.ip_address,
            failure_reason=ev.failure_reason,
            created_at=ev.created_at,
        )
        for ev in events
    ]


async def _build_admin_user_item(db: AsyncSession, user: User) -> AdminUserItem:
    att_count_res = await db.execute(select(func.count(ExamAttempt.id)).where(ExamAttempt.user_id == user.id))
    attempt_count = att_count_res.scalar() or 0

    avg_acc_res = await db.execute(
        select(func.avg(AttemptResult.accuracy_percentage))
        .select_from(ExamAttempt)
        .join(AttemptResult, AttemptResult.attempt_id == ExamAttempt.id)
        .where(ExamAttempt.user_id == user.id)
    )
    raw_acc = avg_acc_res.scalar()
    avg_acc = round(float(raw_acc), 1) if raw_acc is not None else None

    fail_res = await db.execute(
        select(func.count(AuthEvent.id))
        .where(AuthEvent.email == user.email, AuthEvent.event_type == "LOGIN_FAILED")
    )
    failed_logins_count = fail_res.scalar() or 0

    return AdminUserItem(
        id=user.id,
        email=user.email,
        phone_number=getattr(user, "phone_number", None),
        full_name=user.full_name,
        role=user.role,
        preferred_language=getattr(user, "preferred_language", "en") or "en",
        subscription_tier=user.subscription_tier or "FREE",
        batch_name=user.batch_name or "General 2025 Aspirant Batch",
        subscription_status=user.subscription_status or "ACTIVE",
        mock_credits=getattr(user, "mock_credits", None) if getattr(user, "mock_credits", None) is not None else 25,
        created_at=user.created_at,
        last_login_at=getattr(user, "last_login_at", None),
        attempt_count=attempt_count,
        avg_accuracy_pct=avg_acc,
        failed_logins_count=failed_logins_count,
        is_active=False if getattr(user, "is_active", None) is False else True,
    )


@router.patch("/users/{user_id}", response_model=AdminUserItem)
async def update_user_subscription_and_batch(
    user_id: uuid.UUID,
    payload: AdminUserUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update user role, subscription tier, batch assignment, status, or is_active."""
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
    if payload.is_active is not None:
        user.is_active = payload.is_active

    await db.commit()
    await db.refresh(user)

    return await _build_admin_user_item(db, user)


@router.put("/users/{user_id}/status", response_model=AdminUserItem)
async def update_user_account_status(
    user_id: uuid.UUID,
    payload: AdminUserStatusUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Toggle is_active account status (Active vs. Suspended)."""
    user = await db.get(User, user_id)
    if not user:
        raise NotFoundException("User not found")

    user.is_active = payload.is_active
    await db.commit()
    await db.refresh(user)

    return await _build_admin_user_item(db, user)


@router.post("/users/bulk-batch", response_model=BulkBatchAssignResponse)
async def bulk_assign_aspirant_batch(
    payload: BulkBatchAssignRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Assign a common batch name to multiple selected aspirants simultaneously."""
    if not payload.user_ids:
        raise DomainException("user_ids cannot be empty")

    clean_batch = payload.batch_name.strip()
    if not clean_batch:
        raise DomainException("batch_name cannot be empty")

    stmt = (
        update(User)
        .where(User.id.in_(payload.user_ids))
        .values(batch_name=clean_batch)
    )
    result = await db.execute(stmt)
    await db.commit()

    updated_count = result.rowcount or len(payload.user_ids)
    return BulkBatchAssignResponse(
        status="success",
        message=f"Successfully assigned {updated_count} aspirant(s) to batch '{clean_batch}'.",
        updated_count=updated_count,
        batch_name=clean_batch,
    )


@router.get("/users/{user_id}/activity", response_model=AspirantActivityResponse)
async def get_aspirant_activity(
    user_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Detailed activity inspector for an aspirant: profile, recent exam attempts, and auth events."""
    user = await db.get(User, user_id)
    if not user:
        raise NotFoundException("User not found")

    user_item = await _build_admin_user_item(db, user)

    # Fetch recent exam attempts (last 20)
    attempts_query = (
        select(ExamAttempt, Exam.title_en, Exam.total_marks, AttemptResult.score, AttemptResult.accuracy_percentage)
        .join(Exam, Exam.id == ExamAttempt.exam_id)
        .outerjoin(AttemptResult, AttemptResult.attempt_id == ExamAttempt.id)
        .where(ExamAttempt.user_id == user.id)
        .order_by(ExamAttempt.started_at.desc())
        .limit(20)
    )
    att_res = await db.execute(attempts_query)
    recent_attempts = []
    for att, exam_title, total_marks, score, accuracy in att_res.all():
        recent_attempts.append(
            UserRecentAttemptItem(
                attempt_id=att.id,
                exam_id=att.exam_id,
                exam_title=exam_title or "Untitled Mock Test",
                attempt_mode=att.attempt_mode or "EXAM",
                status=att.status,
                score=round(float(score), 2) if score is not None else None,
                total_marks=float(total_marks or 0.0),
                accuracy_percentage=round(float(accuracy), 1) if accuracy is not None else None,
                started_at=att.started_at,
                submitted_at=att.submitted_at,
            )
        )

    # Fetch recent auth events for this user (last 20)
    events_res = await db.execute(
        select(AuthEvent)
        .where(AuthEvent.email == user.email)
        .order_by(AuthEvent.created_at.desc())
        .limit(20)
    )
    recent_events = [
        AuthEventItem(
            id=ev.id,
            event_type=ev.event_type,
            email=ev.email,
            ip_address=ev.ip_address,
            failure_reason=ev.failure_reason,
            created_at=ev.created_at,
        )
        for ev in events_res.scalars().all()
    ]

    return AspirantActivityResponse(
        user=user_item,
        recent_attempts=recent_attempts,
        recent_auth_events=recent_events,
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
                is_scheduled_event=getattr(e, "is_scheduled_event", False),
                scheduled_start_at=getattr(e, "scheduled_start_at", None),
                scheduled_end_at=getattr(e, "scheduled_end_at", None),
                syllabus_notes=getattr(e, "syllabus_notes", None),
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
        is_scheduled_event=getattr(exam, "is_scheduled_event", False),
        scheduled_start_at=getattr(exam, "scheduled_start_at", None),
        scheduled_end_at=getattr(exam, "scheduled_end_at", None),
        syllabus_notes=getattr(exam, "syllabus_notes", None),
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
        if payload.is_published and not exam.is_published:
            q_res = await db.execute(select(func.count(ExamQuestion.id)).where(ExamQuestion.exam_id == exam.id))
            q_count = q_res.scalar() or 0
            if q_count == 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Cannot publish a mock test with 0 questions. Please attach questions before publishing.",
                )
        exam.is_published = payload.is_published
    if payload.is_free is not None:
        exam.is_free = payload.is_free
    if payload.is_featured is not None:
        exam.is_featured = payload.is_featured
    if payload.is_scheduled_event is not None:
        exam.is_scheduled_event = payload.is_scheduled_event
    if payload.scheduled_start_at is not None:
        exam.scheduled_start_at = payload.scheduled_start_at
    if payload.scheduled_end_at is not None:
        exam.scheduled_end_at = payload.scheduled_end_at
    if payload.syllabus_notes is not None:
        exam.syllabus_notes = payload.syllabus_notes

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
        is_scheduled_event=getattr(exam, "is_scheduled_event", False),
        scheduled_start_at=getattr(exam, "scheduled_start_at", None),
        scheduled_end_at=getattr(exam, "scheduled_end_at", None),
        syllabus_notes=getattr(exam, "syllabus_notes", None),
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
        is_scheduled_event=getattr(exam, "is_scheduled_event", False),
        scheduled_start_at=getattr(exam, "scheduled_start_at", None),
        scheduled_end_at=getattr(exam, "scheduled_end_at", None),
        syllabus_notes=getattr(exam, "syllabus_notes", None),
    )


@router.delete("/exams/{exam_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mock_test(
    exam_id: uuid.UUID,
    force: bool = Query(True, description="If true, cascade delete attempts, guest trials, and queue jobs"),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Safely delete an examination, cleanly cascading dependent attempts, guest trials, and queue jobs."""
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Exam not found")

    # Cleanly remove all dependent records
    att_res = await db.execute(select(ExamAttempt.id).where(ExamAttempt.exam_id == exam_id))
    att_ids = list(att_res.scalars().all())
    if att_ids:
        await db.execute(delete(AttemptAnswer).where(AttemptAnswer.attempt_id.in_(att_ids)))
        await db.execute(delete(AttemptResult).where(AttemptResult.attempt_id.in_(att_ids)))
        await db.execute(delete(ExamAttempt).where(ExamAttempt.id.in_(att_ids)))

    await db.execute(delete(GuestTrial).where(GuestTrial.exam_id == exam_id))
    await db.execute(delete(ExamProcessingQueue).where(ExamProcessingQueue.exam_id == exam_id))
    await db.execute(delete(ExamQuestion).where(ExamQuestion.exam_id == exam_id))
    await db.execute(delete(exam_category_associations).where(exam_category_associations.c.exam_id == exam_id))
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


# --- Dynamic Topic & Chapter Management Endpoints ---

@router.get("/topics", response_model=List[TopicItem])
async def list_admin_topics(
    subject: Optional[str] = Query(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns all dynamic topics and chapters for admin dropdowns and management.
    Aggregates from Topic table and distinct Exam chapters.
    """
    topics_map: Dict[str, TopicItem] = {}

    # 1. Fetch from Topic table
    try:
        t_query = (
            select(Topic, Subject.name_en.label("subject_name"))
            .outerjoin(Subject, Topic.subject_id == Subject.id)
            .order_by(Topic.name_en)
        )
        if subject and subject.strip().lower() != "all":
            t_query = t_query.where(func.lower(Subject.name_en) == subject.strip().lower())
        t_res = await db.execute(t_query)
        for row in t_res.all():
            topic_obj, subj_name = row[0], row[1]
            key = topic_obj.name_en.strip().lower()
            topics_map[key] = TopicItem(
                id=topic_obj.id,
                slug=topic_obj.slug,
                name_en=topic_obj.name_en,
                name_bn=topic_obj.name_bn,
                subject=subj_name or "Math",
                exam_count=0,
            )
    except Exception:
        pass

    # 2. Fetch distinct chapters from Exam table
    exam_q = select(Exam.chapter, Exam.subject, func.count(Exam.id)).where(Exam.chapter.is_not(None)).group_by(Exam.chapter, Exam.subject)
    if subject and subject.strip().lower() != "all":
        exam_q = exam_q.where(func.lower(Exam.subject) == subject.strip().lower())
    e_res = await db.execute(exam_q)
    for ch_name, subj_name, count in e_res.all():
        if not ch_name or not ch_name.strip():
            continue
        key = ch_name.strip().lower()
        if key in topics_map:
            topics_map[key].exam_count = count
            if not topics_map[key].subject and subj_name:
                topics_map[key].subject = subj_name
        else:
            raw_slug = re.sub(r"[^a-z0-9]+", "-", key).strip("-")
            topics_map[key] = TopicItem(
                id=None,
                slug=raw_slug or "topic",
                name_en=ch_name.strip(),
                name_bn=None,
                subject=subj_name or "Math",
                exam_count=count,
            )

    return sorted(list(topics_map.values()), key=lambda x: x.name_en.lower())


@router.post("/topics", response_model=TopicItem, status_code=status.HTTP_201_CREATED)
async def create_admin_topic(
    payload: TopicCreateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Creates or registers a new topic/chapter so it appears dynamically in the admin dropdown and exam filters.
    """
    name_en = payload.name_en.strip() if payload.name_en else ""
    if not name_en:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Topic name is required.",
        )

    clean_slug = payload.slug or re.sub(r"[^a-z0-9]+", "-", name_en.lower()).strip("-")
    if not clean_slug:
        clean_slug = f"topic-{uuid.uuid4().hex[:6]}"

    subject_name = (payload.subject or "Math").strip()
    name_bn = payload.name_bn.strip() if payload.name_bn and payload.name_bn.strip() else name_en

    # Check or find Subject in DB
    subj_res = await db.execute(select(Subject).where(func.lower(Subject.name_en) == subject_name.lower()).limit(1))
    subj = subj_res.scalar_one_or_none()

    if not subj:
        # Find any category to link subject to
        cat_res = await db.execute(select(ExamCategory).limit(1))
        cat = cat_res.scalar_one_or_none()
        if not cat:
            cat = ExamCategory(
                id=uuid.uuid4(),
                slug="general",
                name_en="General",
                is_active=True,
            )
            db.add(cat)
            await db.flush()

        subj = Subject(
            id=uuid.uuid4(),
            category_id=cat.id,
            slug=re.sub(r"[^a-z0-9]+", "-", subject_name.lower()).strip("-") or "subject",
            name_en=subject_name,
            name_bn=subject_name,
        )
        db.add(subj)
        await db.flush()

    # Check if Topic already exists
    t_check = await db.execute(
        select(Topic).where(
            or_(
                func.lower(Topic.name_en) == name_en.lower(),
                Topic.slug == clean_slug,
            )
        )
    )
    existing_topic = t_check.scalar_one_or_none()
    if existing_topic:
        return TopicItem(
            id=existing_topic.id,
            slug=existing_topic.slug,
            name_en=existing_topic.name_en,
            name_bn=existing_topic.name_bn,
            subject=subject_name,
            exam_count=0,
        )

    topic = Topic(
        id=uuid.uuid4(),
        subject_id=subj.id,
        slug=clean_slug,
        name_en=name_en,
        name_bn=name_bn,
    )
    db.add(topic)
    await db.commit()

    return TopicItem(
        id=topic.id,
        slug=topic.slug,
        name_en=topic.name_en,
        name_bn=topic.name_bn,
        subject=subject_name,
        exam_count=0,
    )


@router.delete("/topics/{topic_identifier}", status_code=status.HTTP_200_OK)
async def delete_admin_topic(
    topic_identifier: str,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Deletes a registered topic by ID, slug, or name.
    """
    topic_q = select(Topic)
    try:
        topic_uuid = uuid.UUID(topic_identifier)
        topic_q = topic_q.where(Topic.id == topic_uuid)
    except ValueError:
        topic_q = topic_q.where(
            or_(
                Topic.slug == topic_identifier,
                func.lower(Topic.name_en) == topic_identifier.lower().strip(),
            )
        )

    res = await db.execute(topic_q)
    topic = res.scalar_one_or_none()
    if topic:
        await db.delete(topic)
        await db.commit()
        return {"status": "deleted", "name": topic.name_en}

    return {"status": "deleted", "name": topic_identifier}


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


@router.get("/exams/{exam_id}/leaderboard-csv")
async def export_exam_leaderboard_csv(
    exam_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Export ranked leaderboard for an exam as CSV.
    Columns: Rank, Name, Email, Score, Total Marks, Accuracy %, Time Taken (sec), Submitted At (IST)
    Ordered by Score DESC, Time Taken ASC.
    """
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Exam not found")

    stmt = (
        select(ExamAttempt)
        .options(
            joinedload(ExamAttempt.user),
            joinedload(ExamAttempt.result),
        )
        .where(
            ExamAttempt.exam_id == exam_id,
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
        )
    )
    res = await db.execute(stmt)
    attempts = res.scalars().all()

    def attempt_sort_key(att: ExamAttempt):
        sc = float(att.result.score) if att.result and att.result.score is not None else -9999.0
        time_taken = 0
        if att.started_at and att.submitted_at:
            time_taken = max(0, int((att.submitted_at - att.started_at).total_seconds()))
        return (-sc, time_taken)

    sorted_attempts = sorted(attempts, key=attempt_sort_key)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "Rank", "Name", "Email", "Score", "Total Marks", "Accuracy %", "Time Taken (sec)", "Submitted At (IST)"
    ])

    ist_tz = timezone(timedelta(hours=5, minutes=30))
    for rank_idx, att in enumerate(sorted_attempts, start=1):
        user_name = (att.user.full_name or "Aspirant") if att.user else "Aspirant"
        user_email = att.user.email if att.user else "N/A"
        score_val = f"{float(att.result.score):.2f}" if att.result and att.result.score is not None else "0.00"
        tot_marks = f"{float(exam.total_marks):.2f}" if exam.total_marks is not None else "0.00"
        accuracy_val = f"{float(att.result.accuracy_percentage):.1f}%" if att.result and att.result.accuracy_percentage is not None else "0.0%"

        time_taken = 0
        if att.started_at and att.submitted_at:
            time_taken = max(0, int((att.submitted_at - att.started_at).total_seconds()))

        sub_time = "N/A"
        if att.submitted_at:
            sub_time = att.submitted_at.astimezone(ist_tz).strftime("%Y-%m-%d %I:%M:%S %p")

        writer.writerow([
            rank_idx, user_name, user_email, score_val, tot_marks, accuracy_val, time_taken, sub_time
        ])

    filename = f"{exam.slug or 'exam'}_leaderboard.csv"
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
    """Remove a question from an exam and re-sync question count and total marks."""
    res = await db.execute(
        select(ExamQuestion).where(
            ExamQuestion.exam_id == exam_id, ExamQuestion.question_id == question_id
        )
    )
    eq = res.scalar_one_or_none()
    if eq:
        await db.delete(eq)
        await db.flush()

        exam_res = await db.execute(select(Exam).where(Exam.id == exam_id))
        exam_obj = exam_res.scalar_one_or_none()
        if exam_obj:
            rem_count = await db.scalar(
                select(func.count(ExamQuestion.id)).where(ExamQuestion.exam_id == exam_id)
            ) or 0
            pos_marks = exam_obj.positive_marks_per_question or Decimal("1.00")
            exam_obj.total_marks = Decimal(rem_count) * pos_marks
            exam_obj.ai_total_questions = rem_count
            exam_obj.version = (getattr(exam_obj, "version", 1) or 1) + 1
        await db.commit()
    return None


# --- Bulk Sheet & AI Ingestion Endpoints ---
@router.get("/template/csv")
async def download_csv_template(
    admin: AuthenticatedUser = Depends(get_current_admin),
):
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

    failed_stmt = select(func.count(ExamProcessingQueue.id)).where(
        ExamProcessingQueue.exam_id == exam.id,
        ExamProcessingQueue.status == "FAILED",
    )
    failed_res = await db.execute(failed_stmt)
    failed_count = failed_res.scalar_one() or 0
    if latest_job and latest_job.status == "FAILED" and failed_count == 0:
        failed_count = 1

    return ExamAiProgressResponse(
        exam_id=exam.id,
        total=total,
        processed=processed,
        is_complete=is_complete,
        status=current_status,
        job_id=latest_job.id if latest_job else None,
        queue_status=latest_job.status if latest_job else None,
        error_log=latest_job.error_log if latest_job else None,
        failed_count=failed_count,
    )


@router.post("/exams/{exam_id}/retry-failed-ai", response_model=ExamAiRetryResponse)
async def retry_failed_exam_ai_processing(
    exam_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Resets FAILED ExamProcessingQueue jobs for an exam back to PENDING,
    or enqueues a new PENDING job if none exist, re-initiating background processing.
    """
    exam = await db.get(Exam, exam_id)
    if not exam:
        raise NotFoundException("Examination not found")

    failed_jobs_res = await db.execute(
        select(ExamProcessingQueue).where(
            ExamProcessingQueue.exam_id == exam.id,
            ExamProcessingQueue.status == "FAILED",
        )
    )
    failed_jobs = failed_jobs_res.scalars().all()

    retried_count = 0
    if failed_jobs:
        for job in failed_jobs:
            job.status = "PENDING"
            job.error_log = None
            retried_count += 1
    else:
        active_job_res = await db.execute(
            select(ExamProcessingQueue).where(
                ExamProcessingQueue.exam_id == exam.id,
                ExamProcessingQueue.status.in_(["PENDING", "PROCESSING"]),
            )
        )
        if not active_job_res.scalar_one_or_none():
            await enqueue_exam_processing(db, exam.id)
            retried_count = 1

    exam.ai_processing_status = "PENDING"
    await db.commit()

    return ExamAiRetryResponse(
        exam_id=exam.id,
        status="PENDING",
        message=f"Successfully re-enqueued AI solution pre-generation for {retried_count} job(s).",
        retried_jobs_count=retried_count,
    )


@router.post("/ingest-pdf/preview", response_model=IngestPdfPreviewResponse)
async def preview_pdf_question_ingestion(
    file: UploadFile = File(...),
    exam_id: Optional[uuid.UUID] = Form(None),
    auto_translate_bilingual: bool = Form(True),
    answer_key_page_hint: Optional[str] = Form(None),
    subject_tag: Optional[str] = Form(None),
    x_openai_key: Optional[str] = Header(None),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    OpenAI-Powered (gpt-4o-mini) PDF Question Paper Ingestion Preview:
    Extracts MCQs with chunking, cross-references answer keys, produces bilingual text
    with English numerals (0-9) in Bengali, and flags ambiguous questions for review.
    Does NOT commit to DB until explicitly approved.
    """
    filename = file.filename or "exam.pdf"
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only .pdf files are supported for AI question extraction.")

    contents = await file.read()
    if not contents:
        raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

    exam_title = None
    if exam_id:
        exam = await db.get(Exam, exam_id)
        if exam:
            exam_title = exam.title_en

    try:
        extracted = await parse_pdf_questions(
            file_bytes=contents,
            filename=filename,
            subject_tag=subject_tag,
            answer_key_page_hint=answer_key_page_hint,
            explicit_api_key=x_openai_key,
            db=db,
        )
    except Exception as e:
        logger.error("PDF question ingestion preview failed: %s", e)
        raise HTTPException(
            status_code=422,
            detail=f"Failed to extract questions from PDF: {str(e)}",
        )

    needs_review_count = sum(1 for q in extracted if q.get("needs_review"))
    return IngestPdfPreviewResponse(
        exam_id=exam_id,
        exam_title=exam_title,
        total_extracted=len(extracted),
        needs_review_count=needs_review_count,
        questions=[BulkQuestionItem(**q) for q in extracted],
    )


@router.post("/ingest-pdf/commit", response_model=ExamUploadResponse)
async def commit_pdf_questions_to_exam(
    payload: IngestPdfCommitRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Commits reviewed and approved questions extracted from PDF directly into target Exam.
    Uses exact same transactional architecture and question/option relationships as CSV upload.
    """
    exam = await db.get(Exam, payload.exam_id)
    if not exam:
        raise NotFoundException("Target examination not found")

    if not payload.questions:
        raise HTTPException(status_code=400, detail="No questions provided to commit.")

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

    # Clear existing questions if requested
    if payload.clear_existing:
        await db.execute(delete(ExamQuestion).where(ExamQuestion.exam_id == exam.id))
        await db.flush()

    admin_uuid = None
    try:
        admin_uuid = uuid.UUID(admin.id)
    except Exception:
        admin_uuid = None

    service = QuestionService(db)
    for idx, item in enumerate(payload.questions, start=1):
        correct_key = (item.correct_option or "A").strip().upper()
        if correct_key not in ("A", "B", "C", "D"):
            correct_key = "A"

        options = [
            QuestionOptionCreate(
                option_key="A",
                text_en=item.option_a_en,
                text_bn=item.option_a_bn,
                is_correct=(correct_key == "A"),
            ),
            QuestionOptionCreate(
                option_key="B",
                text_en=item.option_b_en,
                text_bn=item.option_b_bn,
                is_correct=(correct_key == "B"),
            ),
            QuestionOptionCreate(
                option_key="C",
                text_en=item.option_c_en,
                text_bn=item.option_c_bn,
                is_correct=(correct_key == "C"),
            ),
            QuestionOptionCreate(
                option_key="D",
                text_en=item.option_d_en,
                text_bn=item.option_d_bn,
                is_correct=(correct_key == "D"),
            ),
        ]
        q_create = QuestionCreate(
            topic_id=topic.id,
            difficulty=item.difficulty or "MEDIUM",
            status="PUBLISHED",
            statement_en=item.statement_en,
            statement_bn=item.statement_bn,
            explanation_en=item.explanation_en,
            explanation_bn=item.explanation_bn,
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

    completed_solutions = sum(
        1 for q in payload.questions if q.explanation_en or q.explanation_bn
    )
    exam.ai_total_questions = len(payload.questions)
    exam.ai_processed_questions = completed_solutions
    pos_marks = exam.positive_marks_per_question or Decimal("1.00")
    exam.total_marks = Decimal(len(payload.questions)) * pos_marks
    if completed_solutions >= len(payload.questions):
        exam.ai_processing_status = "COMPLETED"

    await db.commit()

    return ExamUploadResponse(
        exam_id=exam.id,
        total_uploaded=len(payload.questions),
        status="COMPLETED",
        message=f"Successfully imported {len(payload.questions)} questions into '{exam.title_en}' with verified bilingual solutions.",
    )


@router.post("/ingest-pdf", response_model=List[BulkQuestionItem])
@router.post("/ai/extract-pdf", response_model=List[BulkQuestionItem])
async def upload_pdf_ai_extract(
    file: UploadFile = File(...),
    language_mode: str = Form("BILINGUAL"),
    x_gemini_key: Optional[str] = Header(None),
    x_openai_key: Optional[str] = Header(None),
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

    extracted = None
    try:
        # First attempt OpenAI gpt-4o-mini structured chunked parser
        extracted = await parse_pdf_questions(
            file_bytes=contents,
            filename=file.filename or "exam.pdf",
            explicit_api_key=x_openai_key,
        )
    except Exception as oe:
        logger.warning("OpenAI PDF parser attempt failed, trying fallback vision: %s", oe)

    if not extracted:
        try:
            # Second attempt native vision ingestion pipeline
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

    if payload.is_published and not payload.questions:
        has_existing_questions = bool(existing_exam and getattr(existing_exam, "exam_questions", None))
        if not has_existing_questions:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot publish a mock test with 0 questions. Please attach questions before publishing.",
            )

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
        existing_exam.is_scheduled_event = payload.is_scheduled_event
        existing_exam.scheduled_start_at = payload.scheduled_start_at
        existing_exam.scheduled_end_at = payload.scheduled_end_at
        existing_exam.syllabus_notes = payload.syllabus_notes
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
            is_scheduled_event=payload.is_scheduled_event,
            scheduled_start_at=payload.scheduled_start_at,
            scheduled_end_at=payload.scheduled_end_at,
            syllabus_notes=payload.syllabus_notes,
        )
        db.add(exam)
        await db.flush()

    # 2. Attach questions if provided (optimized batch processing)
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

        # Check which question_ids already exist in DB if any are passed
        passed_q_ids = [item.question_id for item in payload.questions if item.question_id]
        existing_questions_map = {}
        if passed_q_ids:
            q_fetch_stmt = (
                select(Question)
                .options(selectinload(Question.revisions).selectinload(QuestionRevision.options))
                .where(Question.id.in_(passed_q_ids))
            )
            q_fetch_res = await db.execute(q_fetch_stmt)
            existing_questions_map = {q.id: q for q in q_fetch_res.scalars().all()}

        new_questions: List[Question] = []
        new_revisions: List[QuestionRevision] = []
        new_options: List[QuestionOption] = []
        exam_questions_to_add: List[ExamQuestion] = []

        for idx, item in enumerate(payload.questions, start=1):
            correct_key = (item.correct_option or "A").strip().upper()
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

            if item.question_id and item.question_id in existing_questions_map:
                # Update existing question in-place if modified
                q_existing = existing_questions_map[item.question_id]
                if item.difficulty:
                    q_existing.difficulty = item.difficulty
                if q_existing.revisions:
                    rev = q_existing.revisions[0]
                    rev.statement_en = stmt_en
                    rev.statement_bn = stmt_bn
                    rev.explanation_en = exp_en
                    rev.explanation_bn = exp_bn
                    for opt in rev.options:
                        if opt.option_key == "A":
                            opt.text_en = opt_a_en
                            opt.text_bn = opt_a_bn
                            opt.is_correct = (correct_key == "A")
                        elif opt.option_key == "B":
                            opt.text_en = opt_b_en
                            opt.text_bn = opt_b_bn
                            opt.is_correct = (correct_key == "B")
                        elif opt.option_key == "C":
                            opt.text_en = opt_c_en
                            opt.text_bn = opt_c_bn
                            opt.is_correct = (correct_key == "C")
                        elif opt.option_key == "D":
                            opt.text_en = opt_d_en
                            opt.text_bn = opt_d_bn
                            opt.is_correct = (correct_key == "D")

                eq = ExamQuestion(
                    id=uuid.uuid4(),
                    exam_id=exam.id,
                    question_id=item.question_id,
                    order_index=idx,
                )
                exam_questions_to_add.append(eq)
                continue

            # Create new question entity in batch
            q_id = uuid.uuid4()
            rev_id = uuid.uuid4()

            q_obj = Question(
                id=q_id,
                topic_id=topic_id,
                difficulty=item.difficulty or "MEDIUM",
                status="PUBLISHED",
                current_revision_id=rev_id,
                subject=item.subject or exam.subject,
                chapter=exam.chapter,
                suitable_for=exam.suitable_for or [],
            )
            new_questions.append(q_obj)

            rev_obj = QuestionRevision(
                id=rev_id,
                question_id=q_id,
                revision_number=1,
                statement_en=stmt_en,
                statement_bn=stmt_bn,
                explanation_en=exp_en,
                explanation_bn=exp_bn,
                created_by=admin_uuid,
            )
            new_revisions.append(rev_obj)

            new_options.extend([
                QuestionOption(id=uuid.uuid4(), revision_id=rev_id, option_key="A", text_en=opt_a_en, text_bn=opt_a_bn, is_correct=(correct_key == "A")),
                QuestionOption(id=uuid.uuid4(), revision_id=rev_id, option_key="B", text_en=opt_b_en, text_bn=opt_b_bn, is_correct=(correct_key == "B")),
                QuestionOption(id=uuid.uuid4(), revision_id=rev_id, option_key="C", text_en=opt_c_en, text_bn=opt_c_bn, is_correct=(correct_key == "C")),
                QuestionOption(id=uuid.uuid4(), revision_id=rev_id, option_key="D", text_en=opt_d_en, text_bn=opt_d_bn, is_correct=(correct_key == "D")),
            ])

            eq = ExamQuestion(
                id=uuid.uuid4(),
                exam_id=exam.id,
                question_id=q_id,
                order_index=idx,
            )
            exam_questions_to_add.append(eq)

        if new_questions:
            db.add_all(new_questions)
        if new_revisions:
            db.add_all(new_revisions)
        if new_options:
            db.add_all(new_options)
        if exam_questions_to_add:
            db.add_all(exam_questions_to_add)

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

    if payload.pregenerate_ai_solutions and payload.questions:
        exam.ai_total_questions = len(payload.questions)
        await db.commit()
        await enqueue_exam_processing(db, exam.id, explicit_api_key=x_gemini_key)

    # Re-fetch cleanly with selectinload
    res = await db.execute(
        select(Exam)
        .options(
            selectinload(Exam.category),
            selectinload(Exam.categories),
            selectinload(Exam.exam_questions),
        )
        .where(Exam.id == exam.id)
    )
    exam = res.scalar_one()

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
        is_scheduled_event=getattr(exam, "is_scheduled_event", False),
        scheduled_start_at=getattr(exam, "scheduled_start_at", None),
        scheduled_end_at=getattr(exam, "scheduled_end_at", None),
        syllabus_notes=getattr(exam, "syllabus_notes", None),
    )


# --- Coupon & Promotional Banner Management ---
@router.post("/coupons", response_model=CouponResponse, status_code=status.HTTP_201_CREATED)
async def create_coupon(
    payload: CouponCreateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new promotional coupon code with strict validation and type rules."""
    admin_uuid = uuid.UUID(str(admin.id)) if admin.id else None
    coupon = await PromotionService.create_coupon(db, payload, admin_id=admin_uuid)
    await db.commit()
    return coupon


@router.get("/coupons", response_model=List[CouponResponse])
async def list_coupons(
    is_active: Optional[bool] = Query(None, description="Filter by active status"),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List coupons with usage counters and validity windows."""
    coupons = await PromotionService.get_coupons(db, is_active=is_active, skip=skip, limit=limit)
    return coupons


@router.get("/coupons/{coupon_id}", response_model=CouponResponse)
async def get_coupon(
    coupon_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Retrieve coupon details by ID."""
    return await PromotionService.get_coupon_by_id(db, coupon_id)


@router.patch("/coupons/{coupon_id}", response_model=CouponResponse)
async def update_coupon(
    coupon_id: uuid.UUID,
    payload: CouponUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update coupon limits, validity, or active status."""
    admin_uuid = uuid.UUID(str(admin.id)) if admin.id else None
    updated = await PromotionService.update_coupon(db, coupon_id, payload, admin_id=admin_uuid)
    await db.commit()
    return updated


@router.delete("/coupons/{coupon_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_or_disable_coupon(
    coupon_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Deletes an unused coupon or disables it if already redeemed."""
    await PromotionService.delete_coupon(db, coupon_id)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/promotions/banners", response_model=PromotionalBannerResponse, status_code=status.HTTP_201_CREATED)
async def create_promotional_banner(
    payload: PromotionalBannerCreateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Create a new promotional flash sale top banner with strict internal URL boundaries."""
    admin_uuid = uuid.UUID(str(admin.id)) if admin.id else None
    banner = await PromotionService.create_banner(db, payload, admin_id=admin_uuid)
    await db.commit()
    return banner


@router.get("/promotions/banners", response_model=List[PromotionalBannerResponse])
async def list_promotional_banners(
    is_active: Optional[bool] = Query(None),
    page_target: Optional[str] = Query(None),
    skip: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=100),
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """List promotional banners for management."""
    return await PromotionService.get_banners(db, is_active=is_active, page_target=page_target, skip=skip, limit=limit)


@router.patch("/promotions/banners/{banner_id}", response_model=PromotionalBannerResponse)
async def update_promotional_banner(
    banner_id: uuid.UUID,
    payload: PromotionalBannerUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Update promotional banner attributes."""
    admin_uuid = uuid.UUID(str(admin.id)) if admin.id else None
    updated = await PromotionService.update_banner(db, banner_id, payload, admin_id=admin_uuid)
    await db.commit()
    return updated


@router.delete("/promotions/banners/{banner_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_promotional_banner(
    banner_id: uuid.UUID,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Delete a promotional banner."""
    await PromotionService.delete_banner(db, banner_id)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/users/{user_id}/credits", response_model=WalletTransactionItem)
async def adjust_user_wallet_credits(
    user_id: uuid.UUID,
    payload: AdminCreditAdjustRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Admin endpoint to add or deduct user mock credits with mandatory audit justification."""
    admin_uuid = uuid.UUID(str(admin.id)) if admin.id else None
    tx = await WalletService.adjust_user_credits(
        db=db,
        user_id=user_id,
        amount=payload.amount,
        description=payload.description,
        admin_id=admin_uuid,
        idempotency_key=payload.idempotency_key,
    )
    await db.commit()
    return tx


# ── AI Provider & API Key Management ──────────────────────────────────────────

@router.get("/ai-settings", response_model=AISettingsResponse)
async def get_ai_settings_endpoint(
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieve active AI provider and model settings.
    Guaranteed: NEVER returns the raw API key; masks secrets safely.
    """
    return await get_sanitized_ai_settings(db)


@router.put("/ai-settings", response_model=AISettingsResponse)
async def update_ai_settings_endpoint(
    payload: AISettingsUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Update AI provider, model name, custom base URL, and optional API key.
    Only overwrites the stored API key if a non-empty, non-masked key is submitted.
    """
    return await update_ai_settings_svc(
        db=db,
        provider=payload.provider,
        model_name=payload.model_name,
        api_key=payload.api_key,
        custom_base_url=payload.custom_base_url,
    )


@router.post("/ai-settings/test", response_model=AITestConnectionResponse)
async def test_ai_settings_endpoint(
    payload: Optional[AITestConnectionRequest] = None,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """
    Makes a lightweight 1-token test call to verify AI provider connection and authentication.
    If uncommitted values are provided in the payload, tests those directly.
    Otherwise, tests the currently saved system configuration.
    """
    active_cfg = await get_active_ai_config(db)

    provider = (payload.provider if (payload and payload.provider) else active_cfg["provider"]) or "openai"
    model_name = (payload.model_name if (payload and payload.model_name) else active_cfg["model_name"]) or "gpt-4o-mini"
    custom_base_url = (
        payload.custom_base_url
        if (payload and payload.custom_base_url is not None)
        else active_cfg.get("custom_base_url")
    )

    api_key = active_cfg.get("api_key", "")
    if payload and payload.api_key:
        candidate_key = payload.api_key.strip()
        if candidate_key and "••" not in candidate_key and "***" not in candidate_key:
            api_key = candidate_key

    return await test_ai_connection_svc(
        provider=provider,
        model_name=model_name,
        api_key=api_key,
        custom_base_url=custom_base_url,
    )

import uuid
from datetime import datetime, timedelta
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, Request, Response
from sqlalchemy import func, select, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundException
from app.core.security import AuthenticatedUser, get_current_user, get_current_user_optional
from app.db.base import utc_now
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.category import ExamCategory, Subject, Topic
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.session import get_db
from app.schemas.exam import ExamListItem, ExamListResponse, ExamCategorySimple
from app.schemas.attempt import (
    AttemptStartResponse,
    AttemptResultDetailResponse,
    QuestionInAttempt,
    SavedAnswerState,
    GuestSubmissionRequest,
)
from app.schemas.question import (
    QuestionOptionPublic,
    QuestionOptionReview,
    QuestionReviewDetail,
)

router = APIRouter(prefix="/exams", tags=["Examinations"])


@router.get("", response_model=ExamListResponse)
async def list_exams(
    category_slug: Optional[str] = Query(None),
    subject: Optional[str] = Query(None),
    chapter: Optional[str] = Query(None),
    exam_type: Optional[str] = Query(None),
    is_free: Optional[bool] = Query(None),
    is_featured: Optional[bool] = Query(None),
    subject_slug: Optional[str] = Query(None),
    topic_slug: Optional[str] = Query(None),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(Exam)
        .options(
            selectinload(Exam.category),
            selectinload(Exam.categories),
            selectinload(Exam.exam_questions),
        )
        .where(Exam.is_published.is_(True))
    )

    if category_slug:
        query = query.where(
            or_(
                Exam.category.has(ExamCategory.slug == category_slug),
                Exam.categories.any(ExamCategory.slug == category_slug),
            )
        )
    if subject and subject.strip().lower() != "all":
        query = query.where(func.lower(Exam.subject) == subject.strip().lower())
    if chapter and chapter.strip().lower() != "all":
        query = query.where(func.lower(Exam.chapter) == chapter.strip().lower())
    if exam_type:
        query = query.where(Exam.exam_type == exam_type)
    if is_free is not None:
        query = query.where(Exam.is_free.is_(is_free))
    if is_featured is not None:
        query = query.where(Exam.is_featured.is_(is_featured))

    if subject_slug or topic_slug:
        query = (
            query
            .join(ExamQuestion, ExamQuestion.exam_id == Exam.id)
            .join(Question, Question.id == ExamQuestion.question_id)
            .join(Topic, Topic.id == Question.topic_id)
        )
        if topic_slug:
            query = query.where(Topic.slug == topic_slug).distinct()
        elif subject_slug:
            query = (
                query
                .join(Subject, Subject.id == Topic.subject_id)
                .where(Subject.slug == subject_slug)
                .distinct()
            )

    # Count total
    count_query = select(func.count()).select_from(query.subquery())
    total_res = await db.execute(count_query)
    total = total_res.scalar_one()

    # Pagination
    offset = (page - 1) * limit
    paged_query = query.offset(offset).limit(limit).order_by(Exam.created_at.desc())
    result = await db.execute(paged_query)
    exams = result.scalars().all()

    items = []
    for exam in exams:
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

        items.append(
            ExamListItem(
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
                is_free=exam.is_free,
                question_count=len(exam.exam_questions),
                is_scheduled_event=getattr(exam, "is_scheduled_event", False),
                scheduled_start_at=getattr(exam, "scheduled_start_at", None),
                scheduled_end_at=getattr(exam, "scheduled_end_at", None),
                syllabus_notes=getattr(exam, "syllabus_notes", None),
            )
        )

    return ExamListResponse(items=items, total=total, page=page, limit=limit)


@router.get("/chapters", response_model=List[str])
async def list_exam_chapters(
    subject: Optional[str] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns distinct chapters/topics available for a given subject (or all subjects).
    Used by the frontend dashboard secondary filter and exam catalog.
    """
    query = select(Exam.chapter).where(
        Exam.chapter.isnot(None),
        Exam.is_published.is_(True),
    )
    if subject and subject.strip().lower() != "all":
        query = query.where(func.lower(Exam.subject) == subject.strip().lower())
    res = await db.execute(query.distinct())
    chapters = set(c for c in res.scalars().all() if c and c.strip())

    # Include dynamic topics from Topic model
    try:
        topic_query = select(Topic.name_en).outerjoin(Subject, Topic.subject_id == Subject.id)
        if subject and subject.strip().lower() != "all":
            topic_query = topic_query.where(func.lower(Subject.name_en) == subject.strip().lower())
        t_res = await db.execute(topic_query.distinct())
        for t_name in t_res.scalars().all():
            if t_name and t_name.strip():
                chapters.add(t_name.strip())
    except Exception:
        pass

    return sorted(list(chapters))


@router.get("/{exam_id}", response_model=ExamListItem)
async def get_exam(exam_id: str, db: AsyncSession = Depends(get_db)):
    try:
        parsed_uuid = uuid.UUID(exam_id)
        where_clause = or_(Exam.id == parsed_uuid, Exam.slug == exam_id)
    except ValueError:
        where_clause = (Exam.slug == exam_id)

    query = (
        select(Exam)
        .options(
            selectinload(Exam.category),
            selectinload(Exam.categories),
            selectinload(Exam.exam_questions),
        )
        .where(where_clause, Exam.is_published.is_(True))
    )
    result = await db.execute(query)
    exam = result.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Examination not found")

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
        is_free=exam.is_free,
        question_count=len(exam.exam_questions),
        is_scheduled_event=getattr(exam, "is_scheduled_event", False),
        scheduled_start_at=getattr(exam, "scheduled_start_at", None),
        scheduled_end_at=getattr(exam, "scheduled_end_at", None),
        syllabus_notes=getattr(exam, "syllabus_notes", None),
    )


@router.get("/{exam_id}/guest-eligibility")
async def check_guest_eligibility(
    exam_id: str,
    request: Request,
    response: Response,
    current_user: Optional[AuthenticatedUser] = Depends(get_current_user_optional),
    db: AsyncSession = Depends(get_db),
):
    """
    Checks if client is eligible to take a mock exam.
    Guest mock attempts without an account have been deprecated.
    All mock attempts require a registered student account (25 free mock credits granted on signup).
    """
    if current_user:
        return {"eligible": True, "is_authenticated": True, "is_resuming": False, "attempts_remaining": None}

    return {
        "eligible": False,
        "is_authenticated": False,
        "is_resuming": False,
        "attempts_remaining": 0,
        "reason": "REGISTRATION_REQUIRED",
        "message": "All mock attempts require a registered student account. Sign up free to receive 25 mock credits.",
    }


@router.get("/{exam_id}/session", response_model=AttemptStartResponse)
async def get_public_exam_session(
    exam_id: str,
    request: Request,
    response: Response,
    mode: Optional[str] = Query(None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Session loader:
    Returns the real questions for a published exam directly from the database.
    Requires an authenticated student account.
    """
    try:
        parsed_uuid = uuid.UUID(exam_id)
        where_clause = or_(Exam.id == parsed_uuid, Exam.slug == exam_id)
    except ValueError:
        where_clause = (Exam.slug == exam_id)

    query = (
        select(Exam)
        .options(
            selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options)
        )
        .where(where_clause, Exam.is_published.is_(True))
    )
    result = await db.execute(query)
    exam = result.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Examination not found or not published")

    now = utc_now()
    trial_id = uuid.uuid4()
    is_practice = (mode and str(mode).upper() == "PRACTICE") or exam.exam_type == "TOPIC_PRACTICE"
    resolved_mode = "PRACTICE" if is_practice else "EXAM"

    questions_payload: List[QuestionInAttempt] = []
    for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
        q = eq.question
        rev = q.revisions[0] if q.revisions else None
        if not rev:
            continue

        public_options = [
            QuestionOptionPublic(
                id=opt.id,
                option_key=opt.option_key,
                text_en=opt.text_en,
                text_bn=opt.text_bn,
                is_correct=opt.is_correct if is_practice else None,
            )
            for opt in sorted(rev.options, key=lambda o: o.option_key)
        ]

        questions_payload.append(
            QuestionInAttempt(
                question_id=q.id,
                order_index=eq.order_index,
                statement_en=rev.statement_en,
                statement_bn=rev.statement_bn,
                explanation_en=rev.explanation_en,
                explanation_bn=rev.explanation_bn,
                options=public_options,
                saved_answer=SavedAnswerState(
                    selected_option_id=None,
                    is_marked_for_review=False,
                    version=0,
                ),
            )
        )

    return AttemptStartResponse(
        attempt_id=trial_id,
        exam_id=exam.id,
        status="IN_PROGRESS",
        attempt_mode=resolved_mode,
        duration_minutes=exam.duration_minutes,
        started_at=now,
        expires_at=(now + timedelta(minutes=exam.duration_minutes)) if resolved_mode == "EXAM" else None,
        server_time=now,
        questions=questions_payload,
    )


@router.post("/{exam_id}/grade-guest", response_model=AttemptResultDetailResponse)
async def grade_guest_submission(
    exam_id: str,
    payload: GuestSubmissionRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Grades an exam submission against the real published exam in the database.
    Requires an authenticated student account.
    """
    try:
        parsed_uuid = uuid.UUID(exam_id)
        where_clause = or_(Exam.id == parsed_uuid, Exam.slug == exam_id)
    except ValueError:
        where_clause = (Exam.slug == exam_id)

    query = (
        select(Exam)
        .options(
            selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options)
        )
        .where(where_clause, Exam.is_published.is_(True))
    )
    result = await db.execute(query)
    exam = result.scalar_one_or_none()
    if not exam:
        raise NotFoundException("Examination not found or not published")

    now = utc_now()
    answers_map = {str(ans.question_id): str(ans.selected_option_id) if ans.selected_option_id else None for ans in payload.answers}

    total_questions = len(exam.exam_questions)
    attempted_count = 0
    correct_count = 0
    incorrect_count = 0
    unattempted_count = 0

    is_practice = (payload.mode and str(payload.mode).upper() == "PRACTICE") or exam.exam_type == "TOPIC_PRACTICE"
    resolved_mode = "PRACTICE" if is_practice else "EXAM"
    pos_mark = exam.positive_marks_per_question
    neg_mark = Decimal("0.00") if is_practice else exam.negative_marks_per_question
    raw_score = Decimal("0.00")

    review_questions: List[QuestionReviewDetail] = []
    for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
        q = eq.question
        rev = q.revisions[0] if q.revisions else None
        if not rev:
            continue

        options_review = [
            QuestionOptionReview(
                id=opt.id,
                option_key=opt.option_key,
                text_en=opt.text_en,
                text_bn=opt.text_bn,
                is_correct=opt.is_correct,
            )
            for opt in sorted(rev.options, key=lambda o: o.option_key)
        ]

        correct_opt = next((o for o in rev.options if o.is_correct), None)
        correct_opt_id = str(correct_opt.id) if correct_opt else None

        user_choice_str = answers_map.get(str(q.id))
        user_choice_uuid = None
        if user_choice_str:
            try:
                user_choice_uuid = uuid.UUID(user_choice_str)
            except Exception:
                user_choice_uuid = None

        is_correct = None
        if user_choice_str:
            attempted_count += 1
            if correct_opt_id and user_choice_str == correct_opt_id:
                correct_count += 1
                raw_score += pos_mark
                is_correct = True
            else:
                incorrect_count += 1
                raw_score -= neg_mark
                is_correct = False
        else:
            unattempted_count += 1

        review_questions.append(
            QuestionReviewDetail(
                question_id=q.id,
                order_index=eq.order_index,
                statement_en=rev.statement_en,
                statement_bn=rev.statement_bn,
                explanation_en=rev.explanation_en,
                explanation_bn=rev.explanation_bn,
                subject=q.subject or exam.subject,
                chapter=q.chapter or exam.chapter,
                suitable_for=q.suitable_for or exam.suitable_for or [],
                options=options_review,
                user_selected_option_id=user_choice_uuid,
                is_correct_selection=is_correct,
            )
        )

    accuracy = (
        Decimal("0.00")
        if attempted_count == 0
        else (Decimal(correct_count) / Decimal(attempted_count) * Decimal("100.00"))
    )

    return AttemptResultDetailResponse(
        attempt_id=uuid.uuid4(),
        exam_id=exam.id,
        exam_title_en=exam.title_en,
        exam_title_bn=exam.title_bn,
        status="SUBMITTED",
        attempt_mode=resolved_mode,
        score=max(Decimal("0.00"), raw_score),
        total_marks=exam.total_marks,
        total_questions=total_questions,
        attempted_count=attempted_count,
        correct_count=correct_count,
        incorrect_count=incorrect_count,
        unattempted_count=unattempted_count,
        accuracy_percentage=accuracy.quantize(Decimal("0.01")),
        positive_marks_per_question=pos_mark,
        negative_marks_per_question=neg_mark,
        rank=None if is_practice else 1,
        total_candidates=None if is_practice else 1,
        percentile=None if is_practice else Decimal("100.00"),
        started_at=payload.started_at or now - timedelta(seconds=max(30, payload.time_taken_seconds)),
        submitted_at=now,
        time_taken_seconds=payload.time_taken_seconds,
        questions=review_questions,
    )


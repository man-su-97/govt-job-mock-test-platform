import uuid
from decimal import Decimal
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select, or_
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import AuthenticatedUser, get_current_user
from app.services.guest_service import GuestTrialService, GUEST_COOKIE_NAME
from app.db.base import utc_now
from app.db.models.attempt import ExamAttempt, AttemptAnswer, AttemptResult
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.session import get_db
from app.schemas.attempt import (
    AnswerAutosaveRequest,
    AnswerAutosaveResponse,
    AttemptResultDetailResponse,
    AttemptStartRequest,
    AttemptStartResponse,
    AttemptSubmitRequest,
    AttemptSubmitResponse,
    BatchAnswerSyncRequest,
    BatchAnswerSyncResponse,
    DashboardSummaryResponse,
    GuestAttemptClaimRequest,
    GuestAttemptClaimResponse,
    InProgressAttemptSummary,
    RecentAttemptSummary,
    SectionPerformance,
    StudentAnalyticsResponse,
    StudentMistakeItem,
    TestHistoryItem,
)
from app.services.exam_engine import ExamEngineService

router = APIRouter(prefix="/attempts", tags=["Exam Attempts"])


@router.get("/my-summary", response_model=DashboardSummaryResponse)
async def get_my_dashboard_summary(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns the authenticated student's dashboard data:
    - Current in-progress attempt (if any, and not expired)
    - Last 5 submitted/expired attempts with scores
    - Monthly free-quota usage count (3 free mocks/month per PRD)
    """
    from sqlalchemy import func
    from app.db.models.exam import ExamQuestion

    user_id = uuid.UUID(current_user.id)
    now = utc_now()

    # 1. Active in-progress attempt (not silently expired)
    ip_query = (
        select(ExamAttempt)
        .options(
            selectinload(ExamAttempt.exam),
            selectinload(ExamAttempt.answers),
        )
        .where(
            ExamAttempt.user_id == user_id,
            ExamAttempt.status == "IN_PROGRESS",
            or_(
                ExamAttempt.expires_at.is_(None),
                ExamAttempt.expires_at > now,
            ),
        )
        .order_by(ExamAttempt.started_at.desc())
        .limit(1)
    )
    ip_res = await db.execute(ip_query)
    ip_attempt = ip_res.scalar_one_or_none()

    in_progress = None
    if ip_attempt:
        answered = sum(
            1 for a in ip_attempt.answers if a.selected_option_id is not None
        )
        total_q_res = await db.execute(
            select(func.count(ExamQuestion.id)).where(
                ExamQuestion.exam_id == ip_attempt.exam_id
            )
        )
        total_q = total_q_res.scalar_one()
        in_progress = InProgressAttemptSummary(
            attempt_id=ip_attempt.id,
            exam_id=ip_attempt.exam_id,
            exam_title_en=ip_attempt.exam.title_en,
            exam_title_bn=ip_attempt.exam.title_bn,
            attempt_mode=getattr(ip_attempt, "attempt_mode", "EXAM") or "EXAM",
            started_at=ip_attempt.started_at,
            expires_at=ip_attempt.expires_at,
            answered_count=answered,
            total_questions=total_q,
        )

    # 2. Recent submitted/expired attempts (last 5)
    recent_query = (
        select(ExamAttempt)
        .options(
            selectinload(ExamAttempt.exam),
            selectinload(ExamAttempt.result),
        )
        .where(
            ExamAttempt.user_id == user_id,
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
        )
        .order_by(ExamAttempt.submitted_at.desc())
        .limit(5)
    )
    recent_res = await db.execute(recent_query)
    recent_rows = recent_res.scalars().all()

    recent_attempts = [
        RecentAttemptSummary(
            attempt_id=a.id,
            exam_id=a.exam_id,
            exam_title_en=a.exam.title_en,
            exam_title_bn=a.exam.title_bn,
            status=a.status,
            attempt_mode=getattr(a, "attempt_mode", "EXAM") or "EXAM",
            submitted_at=a.submitted_at,
            score=a.result.score if a.result else None,
            total_marks=a.exam.total_marks,
            accuracy_percentage=a.result.accuracy_percentage if a.result else None,
        )
        for a in recent_rows
    ]

    # 3. Monthly usage count (started_at in current calendar month, not cancelled)
    month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    monthly_res = await db.execute(
        select(func.count(ExamAttempt.id)).where(
            ExamAttempt.user_id == user_id,
            ExamAttempt.started_at >= month_start,
            ExamAttempt.status.notin_(["NOT_STARTED", "CANCELLED"]),
        )
    )
    monthly_used = monthly_res.scalar_one()

    # 4. Fetch current user's mock credits
    from app.db.models.user import User
    user_row = await db.get(User, user_id)
    credits_remaining = user_row.mock_credits if user_row else 25

    return DashboardSummaryResponse(
        in_progress=in_progress,
        recent_attempts=recent_attempts,
        monthly_attempts_used=monthly_used,
        monthly_free_quota=25,
        mock_credits=credits_remaining,
    )


@router.get("/my-history", response_model=List[TestHistoryItem])
async def get_my_test_history(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns full chronological history of all tests attempted by the student.
    Includes score, total marks, accuracy %, duration, and question counts.
    """
    user_id = uuid.UUID(current_user.id)
    query = (
        select(ExamAttempt)
        .options(
            selectinload(ExamAttempt.exam),
            selectinload(ExamAttempt.result),
        )
        .where(
            ExamAttempt.user_id == user_id,
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
        )
        .order_by(ExamAttempt.submitted_at.desc())
    )
    res = await db.execute(query)
    attempts = res.scalars().all()

    items = []
    for a in attempts:
        r = a.result
        items.append(
            TestHistoryItem(
                attempt_id=a.id,
                exam_id=a.exam_id,
                exam_title_en=a.exam.title_en,
                exam_title_bn=a.exam.title_bn,
                attempt_mode=getattr(a, "attempt_mode", "EXAM") or "EXAM",
                subject=a.exam.subject,
                chapter=a.exam.chapter,
                status=a.status,
                started_at=a.started_at,
                submitted_at=a.submitted_at,
                duration_minutes=a.exam.duration_minutes,
                score=r.score if r else None,
                total_marks=a.exam.total_marks,
                accuracy_percentage=r.accuracy_percentage if r else None,
                attempted_count=r.attempted_count if r else 0,
                correct_count=r.correct_count if r else 0,
                incorrect_count=r.incorrect_count if r else 0,
                unattempted_count=r.unattempted_count if r else 0,
            )
        )
    return items


@router.get("/my-mistakes", response_model=List[StudentMistakeItem])
async def get_my_mistakes(
    subject: Optional[str] = Query(None),
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns all mistakes (questions answered incorrectly) across completed tests.
    Includes student's wrong selection, the correct answer, and bilingual explanations.
    """
    user_id = uuid.UUID(current_user.id)
    query = (
        select(ExamAttempt)
        .options(
            selectinload(ExamAttempt.exam).selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options),
            selectinload(ExamAttempt.answers),
        )
        .where(
            ExamAttempt.user_id == user_id,
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
        )
        .order_by(ExamAttempt.submitted_at.desc())
    )
    res = await db.execute(query)
    attempts = res.scalars().all()

    mistakes: List[StudentMistakeItem] = []

    for a in attempts:
        exam = a.exam
        if subject and subject.strip().lower() != "all":
            if (exam.subject or "").strip().lower() != subject.strip().lower():
                continue

        answers_map = {ans.question_id: ans for ans in a.answers}

        if a.scoring_snapshot and "questions" in a.scoring_snapshot:
            snap_q = a.scoring_snapshot["questions"]
            for q_id_str, q_info in snap_q.items():
                q_id = uuid.UUID(q_id_str)
                user_ans = answers_map.get(q_id)
                if not user_ans or not user_ans.selected_option_id:
                    continue

                correct_opt_id_str = q_info.get("correct_option_id")
                correct_opt_id = uuid.UUID(correct_opt_id_str) if correct_opt_id_str else None
                if not correct_opt_id:
                    continue

                if user_ans.selected_option_id != correct_opt_id:
                    opts = q_info.get("options", [])
                    user_opt = next((o for o in opts if o["id"] == str(user_ans.selected_option_id)), None)
                    correct_opt = next((o for o in opts if o["id"] == str(correct_opt_id)), None)

                    mistakes.append(
                        StudentMistakeItem(
                            attempt_id=a.id,
                            exam_id=exam.id,
                            exam_title=exam.title_en,
                            question_id=q_id,
                            subject=q_info.get("subject") or exam.subject or "General",
                            chapter=q_info.get("chapter") or exam.chapter,
                            statement_en=q_info.get("statement_en", ""),
                            statement_bn=q_info.get("statement_bn"),
                            user_selected_key=user_opt["option_key"] if user_opt else "—",
                            user_selected_text_en=user_opt["text_en"] if user_opt else "",
                            user_selected_text_bn=user_opt.get("text_bn") if user_opt else None,
                            correct_key=correct_opt["option_key"] if correct_opt else "",
                            correct_text_en=correct_opt["text_en"] if correct_opt else "",
                            correct_text_bn=correct_opt.get("text_bn") if correct_opt else None,
                            explanation_en=q_info.get("explanation_en"),
                            explanation_bn=q_info.get("explanation_bn"),
                            submitted_at=a.submitted_at,
                        )
                    )
        else:
            for eq in exam.exam_questions:
                q = eq.question
                user_ans = answers_map.get(q.id)
                if not user_ans or not user_ans.selected_option_id:
                    continue

                rev = q.revisions[0] if q.revisions else None
                if not rev:
                    continue

                correct_opt = next((o for o in rev.options if o.is_correct), None)
                if not correct_opt:
                    continue

                if user_ans.selected_option_id != correct_opt.id:
                    user_opt = next((o for o in rev.options if o.id == user_ans.selected_option_id), None)
                    mistakes.append(
                        StudentMistakeItem(
                            attempt_id=a.id,
                            exam_id=exam.id,
                            exam_title=exam.title_en,
                            question_id=q.id,
                            subject=q.subject or exam.subject or "General",
                            chapter=q.chapter or exam.chapter,
                            statement_en=rev.statement_en,
                            statement_bn=rev.statement_bn,
                            user_selected_key=user_opt.option_key if user_opt else "—",
                            user_selected_text_en=user_opt.text_en if user_opt else "",
                            user_selected_text_bn=user_opt.text_bn if user_opt else None,
                            correct_key=correct_opt.option_key,
                            correct_text_en=correct_opt.text_en,
                            correct_text_bn=correct_opt.text_bn,
                            explanation_en=rev.explanation_en,
                            explanation_bn=rev.explanation_bn,
                            submitted_at=a.submitted_at,
                        )
                    )

    return mistakes


@router.get("/analytics", response_model=StudentAnalyticsResponse)
@router.get("/me/analytics", response_model=StudentAnalyticsResponse)
async def get_student_performance_analytics(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Computes weak and strong section analysis across all attempted sections (Math, English, Reasoning, GK).
    Reports attempted count, correct count, incorrect count, and accuracy status.
    """
    try:
        user_id = uuid.UUID(str(current_user.id))
    except (ValueError, TypeError):
        return StudentAnalyticsResponse(
            total_completed_tests=0,
            total_attempted_questions=0,
            overall_accuracy=Decimal("0.00"),
            weak_sections=[],
            strong_sections=[],
            section_breakdown=[],
        )
    query = (
        select(ExamAttempt)
        .options(
            selectinload(ExamAttempt.exam).selectinload(Exam.exam_questions)
            .selectinload(ExamQuestion.question)
            .selectinload(Question.revisions)
            .selectinload(QuestionRevision.options),
            selectinload(ExamAttempt.answers),
            selectinload(ExamAttempt.result),
        )
        .where(
            ExamAttempt.user_id == user_id,
            ExamAttempt.status.in_(["SUBMITTED", "EXPIRED"]),
        )
    )
    res = await db.execute(query)
    attempts = res.scalars().all()

    total_completed = len(attempts)
    total_attempted = sum(a.result.attempted_count for a in attempts if a.result)
    total_correct = sum(a.result.correct_count for a in attempts if a.result)
    total_incorrect = sum(a.result.incorrect_count for a in attempts if a.result)

    overall_acc = (
        Decimal("0.00")
        if total_attempted == 0
        else (Decimal(total_correct) / Decimal(total_attempted) * Decimal("100.00")).quantize(Decimal("0.01"))
    )

    section_stats = {
        "Math": {"attempted": 0, "correct": 0, "incorrect": 0},
        "English": {"attempted": 0, "correct": 0, "incorrect": 0},
        "Reasoning": {"attempted": 0, "correct": 0, "incorrect": 0},
        "GK": {"attempted": 0, "correct": 0, "incorrect": 0},
    }

    for a in attempts:
        exam = a.exam
        answers_map = {ans.question_id: ans for ans in a.answers}

        for eq in exam.exam_questions:
            q = eq.question
            user_ans = answers_map.get(q.id)
            if not user_ans or not user_ans.selected_option_id:
                continue

            raw_sec = q.subject or exam.subject or "GK"
            sec_name = "GK"
            for k in section_stats.keys():
                if k.lower() == raw_sec.strip().lower():
                    sec_name = k
                    break

            rev = q.revisions[0] if q.revisions else None
            if not rev:
                continue

            correct_opt = next((o for o in rev.options if o.is_correct), None)
            is_corr = bool(correct_opt and correct_opt.id == user_ans.selected_option_id)

            section_stats[sec_name]["attempted"] += 1
            if is_corr:
                section_stats[sec_name]["correct"] += 1
            else:
                section_stats[sec_name]["incorrect"] += 1

    sections_list: List[SectionPerformance] = []
    strong_list: List[str] = []
    weak_list: List[str] = []

    for sec, data in section_stats.items():
        att = data["attempted"]
        corr = data["correct"]
        inc = data["incorrect"]
        acc = (
            Decimal("0.00")
            if att == 0
            else (Decimal(corr) / Decimal(att) * Decimal("100.00")).quantize(Decimal("0.01"))
        )

        if att > 0:
            if acc >= Decimal("70.00"):
                status_str = "STRONG"
                strong_list.append(sec)
            elif acc < Decimal("50.00"):
                status_str = "WEAK"
                weak_list.append(sec)
            else:
                status_str = "AVERAGE"
        else:
            status_str = "NOT_ATTEMPTED"

        sections_list.append(
            SectionPerformance(
                section_name=sec,
                attempted_count=att,
                correct_count=corr,
                incorrect_count=inc,
                accuracy_percentage=acc,
                status=status_str,
            )
        )

    return StudentAnalyticsResponse(
        total_tests_completed=total_completed,
        total_questions_attempted=total_attempted,
        total_correct=total_correct,
        total_incorrect=total_incorrect,
        overall_accuracy=overall_acc,
        sections=sections_list,
        strong_sections=strong_list,
        weak_sections=weak_list,
    )


@router.post("/start", response_model=AttemptStartResponse)
async def start_or_resume_attempt(
    payload: AttemptStartRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ExamEngineService(db)
    return await service.start_or_resume_attempt(
        exam_id=payload.exam_id, user_id=uuid.UUID(current_user.id), mode=payload.mode
    )


@router.put("/{attempt_id}/answers", response_model=AnswerAutosaveResponse)
async def autosave_attempt_answer(
    attempt_id: uuid.UUID,
    payload: AnswerAutosaveRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ExamEngineService(db)
    return await service.autosave_answer(
        attempt_id=attempt_id,
        user_id=uuid.UUID(current_user.id),
        payload=payload,
    )


@router.post("/{attempt_id}/submit", response_model=AttemptSubmitResponse)
async def submit_exam_attempt(
    attempt_id: uuid.UUID,
    payload: Optional[AttemptSubmitRequest] = None,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ExamEngineService(db)
    return await service.submit_attempt(
        attempt_id=attempt_id, user_id=uuid.UUID(current_user.id)
    )


@router.get("/{attempt_id}/results", response_model=AttemptResultDetailResponse)
async def get_attempt_results(
    attempt_id: uuid.UUID,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    service = ExamEngineService(db)
    return await service.get_attempt_result_detail(
        attempt_id=attempt_id, user_id=uuid.UUID(current_user.id)
    )


@router.post("/{attempt_id}/batch-sync", response_model=BatchAnswerSyncResponse)
async def batch_sync_offline_answers(
    attempt_id: uuid.UUID,
    payload: BatchAnswerSyncRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Flushes queued offline autosave answers in a single database transaction
    when client network connection recovers.
    """
    service = ExamEngineService(db)
    return await service.batch_autosave_answers(
        attempt_id=attempt_id,
        user_id=uuid.UUID(current_user.id),
        payload=payload,
    )


@router.post("/claim-guest", response_model=GuestAttemptClaimResponse)
async def claim_guest_attempt(
    payload: GuestAttemptClaimRequest,
    request: Request,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Persists a practice drill attempt completed in guest mode,
    recording it under the student's newly created or authenticated account.
    Enforces strict security checks:
    1. Requires a valid, cryptographically signed guest cookie.
    2. Validates that the requested exam ID matches the stored guest trial exam ID.
    3. Rejects already claimed trials (HTTP 409 Conflict).
    4. Guarantees atomic and idempotent claim execution.
    """
    raw_cookie = request.cookies.get(GUEST_COOKIE_NAME)
    valid_token = GuestTrialService.verify_signed_token(raw_cookie)
    if not valid_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="VALID_GUEST_COOKIE_REQUIRED",
        )

    try:
        req_exam_uuid = uuid.UUID(str(payload.exam_id))
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="INVALID_EXAM_ID",
        )

    token_hash = GuestTrialService.hash_token(valid_token)
    user_uuid = uuid.UUID(current_user.id)

    # Atomically validate and claim guest trial against the expected exam
    trial = await GuestTrialService.claim_guest_trial(
        db=db,
        token_hash=token_hash,
        user_id=user_uuid,
        expected_exam_id=req_exam_uuid,
    )

    service = ExamEngineService(db)
    claim_result = await service.claim_guest_attempt(
        user_id=user_uuid,
        payload=payload,
        attempt_id=trial.id,
    )
    return claim_result

import uuid
from decimal import Decimal
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.security import AuthenticatedUser, get_current_user
from app.db.models.attempt import ExamAttempt, AttemptAnswer, AttemptResult
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.models.user import User
from app.db.session import get_db
from app.schemas.auth import UserProfileResponse, UserProfileUpdate

router = APIRouter(prefix="/users", tags=["Student Profile & Analytics"])


class TopicAccuracyItem(BaseModel):
    topic: str
    subject: Optional[str] = None
    correct: int
    total: int
    accuracy: float


class ScoreTrendItem(BaseModel):
    attempt_id: uuid.UUID
    exam_id: Optional[uuid.UUID] = None
    exam_title: str
    date: str
    score: float
    total_marks: float
    percentage: float


class SpeedMetrics(BaseModel):
    avg_seconds_per_question: float
    total_time_spent_seconds: int
    total_questions_attempted: int


class AdvancedStudentAnalyticsResponse(BaseModel):
    mock_credits: int
    total_credits: int = 25
    total_tests_completed: int
    overall_accuracy: float
    topic_accuracy: List[TopicAccuracyItem]
    speed: SpeedMetrics
    trends: List[ScoreTrendItem]
    weak_topics: List[str]
    strong_topics: List[str]


@router.get("/me/analytics", response_model=AdvancedStudentAnalyticsResponse)
@router.get("/analytics", response_model=AdvancedStudentAnalyticsResponse)
async def get_my_advanced_analytics(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    SQLAlchemy aggregation analytics for student profile:
    - Topic & Chapter Accuracy Matrix (e.g. Arithmetic, Polity, Modern India)
    - Average time spent per question (Speed)
    - Timeseries trend of last 5 mock exam scores
    - Mock credit balance
    """
    try:
        user_id = uuid.UUID(str(current_user.id))
    except (ValueError, TypeError):
        return AdvancedStudentAnalyticsResponse(
            mock_credits=25,
            total_credits=25,
            total_tests_completed=0,
            overall_accuracy=0.0,
            topic_accuracy=[],
            speed=SpeedMetrics(
                avg_seconds_per_question=45.0,
                total_time_spent_seconds=0,
                total_questions_attempted=0,
            ),
            trends=[],
            weak_topics=[],
            strong_topics=[],
        )

    # 1. Fetch current user row for accurate mock_credits balance
    user_row = await db.get(User, user_id)
    credits_remaining = user_row.mock_credits if user_row else 25

    # 2. Fetch all submitted or expired attempts with questions and results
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
        .order_by(ExamAttempt.submitted_at.desc())
    )
    res = await db.execute(query)
    attempts = res.scalars().all()

    total_completed = len(attempts)
    total_attempted = sum(a.result.attempted_count for a in attempts if a.result)
    total_correct = sum(a.result.correct_count for a in attempts if a.result)

    overall_acc = (
        0.0
        if total_attempted == 0
        else round((total_correct / total_attempted) * 100.0, 1)
    )

    # 3. Topic & Chapter-level Aggregation
    topic_stats: Dict[str, Dict[str, Any]] = {}
    total_time_seconds = 0
    total_timed_questions = 0

    for a in attempts:
        exam = a.exam
        answers_map = {ans.question_id: ans for ans in a.answers}

        # Calculate time spent
        if a.started_at and a.submitted_at:
            attempt_duration = max(0, int((a.submitted_at - a.started_at).total_seconds()))
            total_time_seconds += attempt_duration
            if a.result and a.result.attempted_count > 0:
                total_timed_questions += a.result.attempted_count

        for eq in exam.exam_questions:
            q = eq.question
            user_ans = answers_map.get(q.id)
            if not user_ans or not user_ans.selected_option_id:
                continue

            # Determine topic/chapter key
            topic_name = q.chapter or q.subject or exam.chapter or exam.subject or "General Knowledge"
            subject_name = q.subject or exam.subject or "General"

            if topic_name not in topic_stats:
                topic_stats[topic_name] = {
                    "subject": subject_name,
                    "total": 0,
                    "correct": 0,
                }

            rev = q.revisions[0] if q.revisions else None
            if not rev:
                continue

            correct_opt = next((o for o in rev.options if o.is_correct), None)
            is_corr = bool(correct_opt and correct_opt.id == user_ans.selected_option_id)

            topic_stats[topic_name]["total"] += 1
            if is_corr:
                topic_stats[topic_name]["correct"] += 1

    topic_accuracy_list: List[TopicAccuracyItem] = []
    strong_topics: List[str] = []
    weak_topics: List[str] = []

    for t_name, data in topic_stats.items():
        tot = data["total"]
        corr = data["correct"]
        acc = round((corr / tot) * 100.0, 1) if tot > 0 else 0.0

        if tot >= 3:
            if acc >= 70.0:
                strong_topics.append(t_name)
            elif acc < 50.0:
                weak_topics.append(t_name)

        topic_accuracy_list.append(
            TopicAccuracyItem(
                topic=t_name,
                subject=data["subject"],
                correct=corr,
                total=tot,
                accuracy=acc,
            )
        )

    # Sort topics by total questions descending
    topic_accuracy_list.sort(key=lambda x: x.total, reverse=True)

    # 4. Speed Metrics
    avg_speed = (
        round(total_time_seconds / max(1, total_timed_questions), 1)
        if total_timed_questions > 0
        else 45.0
    )
    speed_metrics = SpeedMetrics(
        avg_seconds_per_question=avg_speed,
        total_time_spent_seconds=total_time_seconds,
        total_questions_attempted=total_timed_questions,
    )

    # 5. Timeseries Trends (Last 5 official mock exam scores, chronological)
    exam_attempts = [a for a in attempts if getattr(a, "attempt_mode", "EXAM") == "EXAM"]
    recent_5 = list(reversed(exam_attempts[:5]))
    trends: List[ScoreTrendItem] = []
    for a in recent_5:
        if a.result and a.submitted_at:
            score_val = float(a.result.score)
            total_m = float(a.exam.total_marks)
            pct = round((score_val / max(1.0, total_m)) * 100.0, 1)
            date_str = a.submitted_at.strftime("%d %b")
            trends.append(
                ScoreTrendItem(
                    attempt_id=a.id,
                    exam_id=getattr(a, "exam_id", None) or getattr(a.exam, "id", None),
                    exam_title=a.exam.title_en,
                    date=date_str,
                    score=score_val,
                    total_marks=total_m,
                    percentage=pct,
                )
            )

    return AdvancedStudentAnalyticsResponse(
        mock_credits=credits_remaining,
        total_credits=25,
        total_tests_completed=total_completed,
        overall_accuracy=overall_acc,
        topic_accuracy=topic_accuracy_list,
        speed=speed_metrics,
        trends=trends,
        weak_topics=weak_topics,
        strong_topics=strong_topics,
    )


@router.get("/me", response_model=UserProfileResponse)
async def get_my_profile_user_alias(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_uuid = uuid.UUID(current_user.id)
    user = await db.get(User, user_uuid)
    if not user:
        user = User(
            id=user_uuid,
            email=current_user.email,
            role=current_user.role,
            preferred_language="en",
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    return user


@router.patch("/me", response_model=UserProfileResponse)
async def update_my_profile_user_alias(
    payload: UserProfileUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_uuid = uuid.UUID(current_user.id)
    user = await db.get(User, user_uuid)
    if not user:
        user = User(
            id=user_uuid,
            email=current_user.email,
            role=current_user.role,
            phone_number=payload.phone_number,
            preferred_language=payload.preferred_language or "en",
            full_name=payload.full_name,
        )
        db.add(user)
    else:
        if payload.full_name is not None:
            user.full_name = payload.full_name
        if payload.phone_number is not None:
            user.phone_number = payload.phone_number
        if payload.preferred_language is not None:
            user.preferred_language = payload.preferred_language
    await db.commit()
    await db.refresh(user)
    return user

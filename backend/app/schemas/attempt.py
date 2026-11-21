import uuid
from datetime import datetime
from decimal import Decimal
from typing import List, Optional, Union
from pydantic import BaseModel

from app.schemas.question import QuestionOptionPublic, QuestionReviewDetail


class AttemptStartRequest(BaseModel):
    exam_id: Union[uuid.UUID, str]
    mode: Optional[str] = "EXAM"


class SavedAnswerState(BaseModel):
    selected_option_id: Optional[uuid.UUID] = None
    is_marked_for_review: bool = False
    version: int = 0


class QuestionInAttempt(BaseModel):
    question_id: uuid.UUID
    order_index: int
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    options: List[QuestionOptionPublic]
    saved_answer: SavedAnswerState


class AttemptStartResponse(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    status: str
    attempt_mode: str = "EXAM"
    duration_minutes: int
    started_at: datetime
    expires_at: Optional[datetime] = None
    server_time: datetime
    questions: List[QuestionInAttempt]


class AnswerAutosaveRequest(BaseModel):
    question_id: uuid.UUID
    selected_option_id: Optional[uuid.UUID] = None
    is_marked_for_review: bool = False
    version: int
    time_spent_seconds: int = 0


class AnswerAutosaveResponse(BaseModel):
    question_id: uuid.UUID
    selected_option_id: Optional[uuid.UUID] = None
    is_marked_for_review: bool = False
    version: int
    last_saved_at: datetime


class AttemptSubmitRequest(BaseModel):
    client_submit_time: Optional[datetime] = None


class AttemptSubmitResponse(BaseModel):
    attempt_id: uuid.UUID
    status: str
    attempt_mode: str = "EXAM"
    submitted_at: datetime
    score: Decimal
    total_marks: Decimal
    total_questions: int
    attempted_count: int
    correct_count: int
    incorrect_count: int
    unattempted_count: int
    accuracy_percentage: Decimal
    positive_marks_per_question: Optional[Decimal] = None
    negative_marks_per_question: Optional[Decimal] = None
    rank: Optional[int] = None
    total_candidates: Optional[int] = None
    percentile: Optional[Decimal] = None


class AttemptResultDetailResponse(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title_en: str
    exam_title_bn: str
    status: str
    attempt_mode: str = "EXAM"
    score: Decimal
    total_marks: Decimal
    total_questions: int
    attempted_count: int
    correct_count: int
    incorrect_count: int
    unattempted_count: int
    accuracy_percentage: Decimal
    positive_marks_per_question: Optional[Decimal] = None
    negative_marks_per_question: Optional[Decimal] = None
    rank: Optional[int] = None
    total_candidates: Optional[int] = None
    percentile: Optional[Decimal] = None
    started_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None
    time_taken_seconds: int = 0
    questions: List[QuestionReviewDetail]


class InProgressAttemptSummary(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title_en: str
    exam_title_bn: str
    attempt_mode: str = "EXAM"
    started_at: datetime
    expires_at: Optional[datetime] = None
    answered_count: int
    total_questions: int


class RecentAttemptSummary(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title_en: str
    exam_title_bn: str
    status: str
    attempt_mode: str = "EXAM"
    submitted_at: Optional[datetime] = None
    score: Optional[Decimal] = None
    total_marks: Decimal
    accuracy_percentage: Optional[Decimal] = None


class DashboardSummaryResponse(BaseModel):
    in_progress: Optional[InProgressAttemptSummary] = None
    recent_attempts: List[RecentAttemptSummary] = []
    monthly_attempts_used: int
    monthly_free_quota: int = 25
    mock_credits: int = 25


# ── Detailed Test History & Mistake Notebook ────────────────────────────────
class TestHistoryItem(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title_en: str
    exam_title_bn: str
    attempt_mode: str = "EXAM"
    subject: Optional[str] = None
    chapter: Optional[str] = None
    status: str
    started_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None
    duration_minutes: int
    score: Optional[Decimal] = None
    total_marks: Decimal
    accuracy_percentage: Optional[Decimal] = None
    attempted_count: int = 0
    correct_count: int = 0
    incorrect_count: int = 0
    unattempted_count: int = 0


class StudentMistakeItem(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    exam_title: str
    question_id: uuid.UUID
    subject: Optional[str] = None
    chapter: Optional[str] = None
    statement_en: Optional[str] = None
    statement_bn: Optional[str] = None
    user_selected_key: str
    user_selected_text_en: Optional[str] = None
    user_selected_text_bn: Optional[str] = None
    correct_key: str
    correct_text_en: Optional[str] = None
    correct_text_bn: Optional[str] = None
    explanation_en: Optional[str] = None
    explanation_bn: Optional[str] = None
    submitted_at: Optional[datetime] = None


# ── Weak & Strong Section Analytics ──────────────────────────────────────────
class SectionPerformance(BaseModel):
    section_name: str
    attempted_count: int
    correct_count: int
    incorrect_count: int
    accuracy_percentage: Decimal
    status: str  # "STRONG" (>=70%), "AVERAGE" (50-69%), "WEAK" (<50%)


class StudentAnalyticsResponse(BaseModel):
    total_tests_completed: int
    total_questions_attempted: int
    total_correct: int
    total_incorrect: int
    overall_accuracy: Decimal
    sections: List[SectionPerformance]
    strong_sections: List[str]
    weak_sections: List[str]


# ── Aspirant Leaderboard ─────────────────────────────────────────────────────
class LeaderboardEntry(BaseModel):
    rank: int
    user_id: uuid.UUID
    full_name: str
    batch_name: str
    tests_completed: int
    total_score: Decimal
    average_accuracy: Decimal
    is_current_user: bool = False


class LeaderboardResponse(BaseModel):
    my_rank: Optional[int] = None
    total_participants: int
    entries: List[LeaderboardEntry]


# ── Offline Batch Sync & Guest Claim Schemas ─────────────────────────────────
class BatchAnswerItem(BaseModel):
    question_id: uuid.UUID
    selected_option_id: Optional[uuid.UUID] = None
    is_marked_for_review: bool = False
    version: int = 1
    time_spent_seconds: int = 0
    client_timestamp: Optional[datetime] = None


class BatchAnswerSyncRequest(BaseModel):
    answers: List[BatchAnswerItem]


class BatchAnswerSyncResponse(BaseModel):
    synced_count: int
    message: str = "Answers synced successfully"


class GuestAnswerRecord(BaseModel):
    question_id: str
    selected_option_id: Optional[str] = None
    time_spent_seconds: int = 0


class GuestAttemptClaimRequest(BaseModel):
    exam_id: str
    mode: Optional[str] = "PRACTICE"
    time_taken_seconds: int = 0
    answers: List[GuestAnswerRecord] = []
    started_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None


class GuestSubmissionRequest(BaseModel):
    exam_id: Optional[str] = None
    time_taken_seconds: int = 0
    mode: Optional[str] = "PRACTICE"
    answers: List[GuestAnswerRecord] = []
    started_at: Optional[datetime] = None
    submitted_at: Optional[datetime] = None


class GuestAttemptClaimResponse(BaseModel):
    attempt_id: uuid.UUID
    exam_id: uuid.UUID
    attempt_mode: str = "PRACTICE"
    score: Decimal
    total_marks: Decimal
    accuracy_percentage: Decimal
    status: str
    message: str = "Guest attempt successfully recorded to student profile"

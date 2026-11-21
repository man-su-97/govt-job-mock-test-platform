from __future__ import annotations
import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import Boolean, DateTime, ForeignKey, Index, Integer, Numeric, String, UniqueConstraint, JSON, text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin, utc_now

if TYPE_CHECKING:
    from app.db.models.exam import Exam
    from app.db.models.question import Question, QuestionOption
    from app.db.models.user import User


class ExamAttempt(Base, TimestampMixin):
    __tablename__ = "exam_attempts"
    __table_args__ = (
        Index(
            "uq_exam_attempts_user_exam_in_progress",
            "user_id",
            "exam_id",
            unique=True,
            postgresql_where=text("status = 'IN_PROGRESS' AND user_id IS NOT NULL"),
        ),
        Index("ix_exam_attempts_exam_id_mode", "exam_id", "attempt_mode"),
    )

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    exam_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exams.id", ondelete="RESTRICT"), nullable=False
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    status: Mapped[str] = mapped_column(
        String(32), default="NOT_STARTED", nullable=False
    )  # NOT_STARTED, IN_PROGRESS, SUBMITTED, EXPIRED, CANCELLED
    started_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    expires_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    submitted_at: Mapped[Optional[datetime]] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    client_ip: Mapped[Optional[str]] = mapped_column(String(45), nullable=True)

    # Immutable Test Versioning & Snapshot
    exam_version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    scoring_snapshot: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    attempt_mode: Mapped[str] = mapped_column(
        String(32), default="EXAM", nullable=False
    )  # EXAM, PRACTICE

    def __init__(self, **kwargs):
        kwargs.setdefault("attempt_mode", "EXAM")
        mock_fields = {}
        for rel in ("exam", "answers", "result"):
            if rel in kwargs and not hasattr(kwargs[rel], "_sa_instance_state"):
                mock_fields[rel] = kwargs.pop(rel)
        super().__init__(**kwargs)
        for k, v in mock_fields.items():
            self.__dict__[k] = v

    exam: Mapped["Exam"] = relationship("Exam", back_populates="attempts")
    answers: Mapped[List["AttemptAnswer"]] = relationship(
        "AttemptAnswer",
        back_populates="attempt",
        cascade="all, delete-orphan",
    )
    result: Mapped[Optional["AttemptResult"]] = relationship(
        "AttemptResult",
        back_populates="attempt",
        uselist=False,
        cascade="all, delete-orphan",
    )


class AttemptAnswer(Base, TimestampMixin):
    __tablename__ = "attempt_answers"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exam_attempts.id", ondelete="CASCADE"), nullable=False
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("questions.id", ondelete="RESTRICT"), nullable=False
    )
    selected_option_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("question_options.id", ondelete="SET NULL"), nullable=True
    )
    is_marked_for_review: Mapped[bool] = mapped_column(
        Boolean, default=False, nullable=False
    )
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    time_spent_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_saved_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    attempt: Mapped["ExamAttempt"] = relationship("ExamAttempt", back_populates="answers")
    question: Mapped["Question"] = relationship("Question")
    selected_option: Mapped[Optional["QuestionOption"]] = relationship("QuestionOption")

    __table_args__ = (
        UniqueConstraint("attempt_id", "question_id", name="uq_attempt_question"),
    )


class AttemptResult(Base, TimestampMixin):
    __tablename__ = "attempt_results"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    attempt_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exam_attempts.id", ondelete="CASCADE"),
        unique=True,
        nullable=False,
    )
    total_questions: Mapped[int] = mapped_column(Integer, nullable=False)
    attempted_count: Mapped[int] = mapped_column(Integer, nullable=False)
    correct_count: Mapped[int] = mapped_column(Integer, nullable=False)
    incorrect_count: Mapped[int] = mapped_column(Integer, nullable=False)
    unattempted_count: Mapped[int] = mapped_column(Integer, nullable=False)
    score: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    accuracy_percentage: Mapped[Decimal] = mapped_column(Numeric(5, 2), nullable=False)
    calculated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, nullable=False
    )

    attempt: Mapped["ExamAttempt"] = relationship("ExamAttempt", back_populates="result")

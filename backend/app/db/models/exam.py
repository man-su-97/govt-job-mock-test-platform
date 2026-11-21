from __future__ import annotations
import uuid
from datetime import datetime
from decimal import Decimal
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, Numeric, String, Table, Text, UniqueConstraint, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.db.models.attempt import ExamAttempt
    from app.db.models.category import ExamCategory
    from app.db.models.question import Question
    from app.db.models.queue import ExamProcessingQueue


exam_category_associations = Table(
    "exam_category_associations",
    Base.metadata,
    Column(
        "exam_id",
        UUID(as_uuid=True),
        ForeignKey("exams.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    ),
    Column(
        "category_id",
        UUID(as_uuid=True),
        ForeignKey("exam_categories.id", ondelete="CASCADE"),
        primary_key=True,
        nullable=False,
    ),
)


class Exam(Base, TimestampMixin):
    __tablename__ = "exams"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    category_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exam_categories.id", ondelete="SET NULL"), nullable=True
    )
    is_featured: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    slug: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    title_en: Mapped[str] = mapped_column(String(255), nullable=False)
    title_bn: Mapped[str] = mapped_column(String(255), nullable=False)
    description_en: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)
    description_bn: Mapped[Optional[str]] = mapped_column(String(1000), nullable=True)

    # WBPSC / Government Exam Taxonomy
    subject: Mapped[Optional[str]] = mapped_column(
        String(64), nullable=True, index=True
    )  # Math, English, Reasoning, GK
    chapter: Mapped[Optional[str]] = mapped_column(
        String(255), nullable=True, index=True
    )  # e.g., "Compound Interest"
    suitable_for: Mapped[List[str]] = mapped_column(
        JSON, default=list, nullable=False
    )  # e.g., ["WBPSC Clerkship", "WBPSC Miscellaneous"]

    exam_type: Mapped[str] = mapped_column(
        String(32), default="FULL_MOCK", nullable=False
    )  # FULL_MOCK, SECTIONAL, TOPIC_PRACTICE
    duration_minutes: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    total_marks: Mapped[Decimal] = mapped_column(
        Numeric(6, 2), default=Decimal("100.00"), nullable=False
    )
    positive_marks_per_question: Mapped[Decimal] = mapped_column(
        Numeric(4, 2), default=Decimal("1.00"), nullable=False
    )
    negative_marks_per_question: Mapped[Decimal] = mapped_column(
        Numeric(4, 2), default=Decimal("0.33"), nullable=False
    )
    pass_percentage: Mapped[Decimal] = mapped_column(
        Numeric(5, 2), default=Decimal("40.00"), nullable=False
    )
    is_published: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_free: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    version: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    ai_processing_status: Mapped[str] = mapped_column(
        String(32), default="NONE", nullable=False
    )  # NONE, PENDING, IN_PROGRESS, COMPLETED, FAILED
    ai_total_questions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    ai_processed_questions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Live & Scheduled Coaching / Sunday Mega Mock Events
    is_scheduled_event: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    scheduled_start_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    scheduled_end_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    syllabus_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    category: Mapped[Optional["ExamCategory"]] = relationship("ExamCategory", back_populates="exams")
    categories: Mapped[List["ExamCategory"]] = relationship(
        "ExamCategory",
        secondary=exam_category_associations,
        back_populates="linked_exams",
        lazy="selectin",
    )
    exam_questions: Mapped[List["ExamQuestion"]] = relationship(
        "ExamQuestion",
        back_populates="exam",
        cascade="all, delete-orphan",
        order_by="ExamQuestion.order_index",
    )
    attempts: Mapped[List["ExamAttempt"]] = relationship(
        "ExamAttempt", back_populates="exam", cascade="all, delete-orphan"
    )
    processing_jobs: Mapped[List["ExamProcessingQueue"]] = relationship(
        "ExamProcessingQueue",
        back_populates="exam",
        cascade="all, delete-orphan",
        order_by="ExamProcessingQueue.created_at.desc()",
    )


class ExamQuestion(Base, TimestampMixin):
    __tablename__ = "exam_questions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    exam_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("exams.id", ondelete="CASCADE"), nullable=False
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("questions.id", ondelete="RESTRICT"), nullable=False
    )
    order_index: Mapped[int] = mapped_column(Integer, nullable=False)
    marks_weight: Mapped[Optional[Decimal]] = mapped_column(Numeric(4, 2), nullable=True)

    exam: Mapped["Exam"] = relationship("Exam", back_populates="exam_questions")
    question: Mapped["Question"] = relationship("Question")

    __table_args__ = (
        UniqueConstraint("exam_id", "question_id", name="uq_exam_question"),
        UniqueConstraint("exam_id", "order_index", name="uq_exam_order_index"),
    )

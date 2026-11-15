from __future__ import annotations
import uuid
from typing import TYPE_CHECKING, List, Optional
from sqlalchemy import Boolean, ForeignKey, Integer, String, Text, UniqueConstraint, JSON
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.db.models.category import Topic
    from app.db.models.user import User


class Question(Base, TimestampMixin):
    __tablename__ = "questions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    topic_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("topics.id", ondelete="RESTRICT"), nullable=False
    )
    difficulty: Mapped[str] = mapped_column(
        String(16), default="MEDIUM", nullable=False
    )  # EASY, MEDIUM, HARD
    status: Mapped[str] = mapped_column(
        String(16), default="DRAFT", nullable=False
    )  # DRAFT, IN_REVIEW, PUBLISHED, ARCHIVED
    current_revision_id: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), nullable=True
    )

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

    topic: Mapped["Topic"] = relationship("Topic", back_populates="questions")
    revisions: Mapped[List["QuestionRevision"]] = relationship(
        "QuestionRevision",
        back_populates="question",
        cascade="all, delete-orphan",
        order_by="QuestionRevision.revision_number.desc()",
    )


class QuestionRevision(Base, TimestampMixin):
    __tablename__ = "question_revisions"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    question_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("questions.id", ondelete="CASCADE"), nullable=False
    )
    revision_number: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    statement_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    statement_bn: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    explanation_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    explanation_bn: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    source_info: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    created_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )

    @property
    def solution_en(self) -> Optional[str]:
        return self.explanation_en

    @solution_en.setter
    def solution_en(self, value: Optional[str]) -> None:
        self.explanation_en = value

    @property
    def solution_bn(self) -> Optional[str]:
        return self.explanation_bn

    @solution_bn.setter
    def solution_bn(self, value: Optional[str]) -> None:
        self.explanation_bn = value

    question: Mapped["Question"] = relationship("Question", back_populates="revisions")
    options: Mapped[List["QuestionOption"]] = relationship(
        "QuestionOption",
        back_populates="revision",
        cascade="all, delete-orphan",
        order_by="QuestionOption.option_key",
    )

    __table_args__ = (
        UniqueConstraint("question_id", "revision_number", name="uq_question_revision"),
    )


class QuestionOption(Base, TimestampMixin):
    __tablename__ = "question_options"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    revision_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), ForeignKey("question_revisions.id", ondelete="CASCADE"), nullable=False
    )
    option_key: Mapped[str] = mapped_column(String(4), nullable=False)  # A, B, C, D
    text_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    text_bn: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_correct: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    revision: Mapped["QuestionRevision"] = relationship(
        "QuestionRevision", back_populates="options"
    )

    __table_args__ = (
        UniqueConstraint("revision_id", "option_key", name="uq_revision_option_key"),
    )

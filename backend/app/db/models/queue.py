from __future__ import annotations
import uuid
from typing import TYPE_CHECKING, Optional
from sqlalchemy import ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin

if TYPE_CHECKING:
    from app.db.models.exam import Exam


class ExamProcessingQueue(Base, TimestampMixin):
    """
    Persistent, database-backed job queue for AI Solution Pre-Generation.
    Tracks status of asynchronous batch processing jobs across server restarts
    and concurrent admin uploads.
    """
    __tablename__ = "exam_processing_queue"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    exam_id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True),
        ForeignKey("exams.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    status: Mapped[str] = mapped_column(
        String(32), default="PENDING", nullable=False, index=True
    )  # PENDING, PROCESSING, COMPLETED, FAILED
    error_log: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    explicit_api_key: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)

    exam: Mapped["Exam"] = relationship("Exam", back_populates="processing_jobs")

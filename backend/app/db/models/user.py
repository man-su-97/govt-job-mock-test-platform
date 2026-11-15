from __future__ import annotations
import uuid
from sqlalchemy import Integer, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class User(Base, TimestampMixin):
    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    phone_number: Mapped[str | None] = mapped_column(String(20), nullable=True)
    hashed_password: Mapped[str | None] = mapped_column(String(255), nullable=True)
    full_name: Mapped[str | None] = mapped_column(String(255), nullable=True)
    role: Mapped[str] = mapped_column(String(32), default="STUDENT", nullable=False)
    preferred_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)
    subscription_tier: Mapped[str] = mapped_column(String(32), default="FREE", nullable=False)
    batch_name: Mapped[str | None] = mapped_column(
        String(128), default="General 2025 Aspirant Batch", nullable=True
    )
    subscription_status: Mapped[str] = mapped_column(String(32), default="ACTIVE", nullable=False)
    mock_credits: Mapped[int] = mapped_column(Integer, default=20, nullable=False)

from __future__ import annotations
from sqlalchemy import String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base, TimestampMixin


class AISetting(Base, TimestampMixin):
    """
    Stores system-wide AI provider and model configuration.
    Admins can dynamically toggle between OpenAI, Google Gemini, and OpenRouter / Custom endpoints.
    API keys stored here override environment variables (.env).
    """
    __tablename__ = "ai_settings"

    id: Mapped[str] = mapped_column(String(64), primary_key=True, default="default")
    provider: Mapped[str] = mapped_column(String(32), default="openai", nullable=False)
    model_name: Mapped[str] = mapped_column(String(128), default="gpt-4o-mini", nullable=False)
    api_key: Mapped[str | None] = mapped_column(Text, nullable=True)
    custom_base_url: Mapped[str | None] = mapped_column(String(512), nullable=True)

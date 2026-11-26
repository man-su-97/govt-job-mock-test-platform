from __future__ import annotations

from datetime import datetime
from typing import Optional

from sqlalchemy import Boolean, CheckConstraint, DateTime, Integer, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.db.base import Base


class SubscriptionPlan(Base):
    __tablename__ = "subscription_plans"

    plan_code: Mapped[str] = mapped_column(String(32), primary_key=True)
    name_en: Mapped[str] = mapped_column(String(64), nullable=False)
    name_bn: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    tagline_en: Mapped[str] = mapped_column(String(255), nullable=False)
    tagline_bn: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    base_price_inr: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_days: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        server_default=func.now(),
        onupdate=func.now(),
        nullable=False,
    )

    __table_args__ = (
        CheckConstraint(
            "plan_code IN ('FREE_STARTER', 'MONTHLY_PRO', 'ANNUAL_PASS')",
            name="ck_subscription_plans_code",
        ),
        CheckConstraint(
            "base_price_inr >= 0",
            name="ck_subscription_plans_non_negative_price",
        ),
        CheckConstraint(
            "duration_days IS NULL OR duration_days > 0",
            name="ck_subscription_plans_duration",
        ),
    )

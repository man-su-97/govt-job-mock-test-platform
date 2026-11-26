from __future__ import annotations
import uuid
from datetime import datetime
from decimal import Decimal
from typing import Optional
from sqlalchemy import (
    String, Integer, Numeric, Boolean, DateTime, ForeignKey, Text,
    CheckConstraint, Index, UniqueConstraint, func
)
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base, TimestampMixin


class WalletTransaction(Base, TimestampMixin):
    __tablename__ = "wallet_transactions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    amount: Mapped[int] = mapped_column(Integer, nullable=False)
    balance_before: Mapped[int] = mapped_column(Integer, nullable=False)
    balance_after: Mapped[int] = mapped_column(Integer, nullable=False)
    transaction_type: Mapped[str] = mapped_column(String(32), nullable=False)
    reference_id: Mapped[Optional[str]] = mapped_column(String(128), nullable=True)
    idempotency_key: Mapped[Optional[str]] = mapped_column(String(128), unique=True, index=True, nullable=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)

    __table_args__ = (
        CheckConstraint("balance_after = balance_before + amount", name="ck_wallet_balance_math"),
        CheckConstraint("balance_after >= 0", name="ck_wallet_non_negative"),
        CheckConstraint(
            "transaction_type IN ('OPENING_BALANCE', 'SIGNUP_PROMOTION', 'MOCK_ATTEMPT_DEDUCTION', 'PROMOTIONAL_REWARD', 'ADMIN_ADJUSTMENT', 'PURCHASE', 'REFUND')",
            name="ck_wallet_transaction_type"
        ),
        Index("ix_wallet_user_created", "user_id", "created_at"),
        Index(
            "uq_wallet_one_opening_balance_per_user",
            "user_id",
            unique=True,
            postgresql_where=(transaction_type == "OPENING_BALANCE"),
        ),
        Index(
            "uq_wallet_attempt_deduction",
            "reference_id",
            unique=True,
            postgresql_where=(transaction_type == "MOCK_ATTEMPT_DEDUCTION"),
        ),
    )


class Coupon(Base, TimestampMixin):
    __tablename__ = "coupons"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    code: Mapped[str] = mapped_column(String(32), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    discount_type: Mapped[str] = mapped_column(String(20), nullable=False)
    discount_value: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    credit_bonus: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    min_order_amount: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    max_discount_amount: Mapped[Optional[Decimal]] = mapped_column(Numeric(10, 2), nullable=True)
    usage_limit_total: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    usage_limit_per_user: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    times_used: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    valid_from: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    valid_until: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    disabled_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    disabled_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Historical redemptions are preserved: RESTRICT on delete, no cascade delete-orphan
    redemptions = relationship("CouponRedemption", back_populates="coupon")

    __table_args__ = (
        Index("ix_coupons_code_upper", func.upper(code), unique=True),
        CheckConstraint("code ~ '^[A-Z0-9_-]{3,32}$'", name="ck_coupons_code_format"),
        CheckConstraint("discount_type IN ('FREE_CREDITS', 'PERCENTAGE', 'FIXED_AMOUNT')", name="ck_coupons_discount_type"),
        CheckConstraint("valid_until > valid_from", name="ck_coupons_valid_dates"),
        CheckConstraint("(usage_limit_total IS NULL OR usage_limit_total > 0) AND usage_limit_per_user > 0", name="ck_coupons_limits"),
        CheckConstraint("min_order_amount >= 0", name="ck_coupons_min_order"),
        CheckConstraint(
            """
            (discount_type = 'FREE_CREDITS' AND credit_bonus > 0 AND discount_value = 0 AND max_discount_amount IS NULL)
            OR
            (discount_type = 'PERCENTAGE' AND discount_value > 0 AND discount_value <= 100 AND credit_bonus = 0)
            OR
            (discount_type = 'FIXED_AMOUNT' AND discount_value > 0 AND credit_bonus = 0)
            """,
            name="ck_coupons_type_specific_rules"
        ),
        Index("ix_coupons_active_dates", "is_active", "valid_from", "valid_until"),
    )


class CouponRedemption(Base, TimestampMixin):
    __tablename__ = "coupon_redemptions"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    coupon_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("coupons.id", ondelete="RESTRICT"), nullable=False, index=True)
    user_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    discount_applied: Mapped[Decimal] = mapped_column(Numeric(10, 2), default=Decimal("0.00"), nullable=False)
    credits_granted: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    post_redemption_balance: Mapped[int] = mapped_column(Integer, nullable=False)
    idempotency_key: Mapped[str] = mapped_column(String(128), nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)

    coupon = relationship("Coupon", back_populates="redemptions")

    __table_args__ = (
        UniqueConstraint("user_id", "idempotency_key", name="uq_coupon_redemptions_user_idempotency"),
        Index("ix_redemptions_coupon_user", "coupon_id", "user_id"),
    )


class PromotionalBanner(Base, TimestampMixin):
    __tablename__ = "promotional_banners"

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    title: Mapped[str] = mapped_column(String(128), nullable=False)
    message_en: Mapped[str] = mapped_column(String(255), nullable=False)
    message_bn: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    coupon_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("coupons.id", ondelete="SET NULL"), nullable=True)
    coupon_code: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    banner_type: Mapped[str] = mapped_column(String(32), default="FLASH_SALE", nullable=False)
    cta_text_en: Mapped[str] = mapped_column(String(64), default="Get Offer", nullable=False)
    cta_text_bn: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    cta_link: Mapped[str] = mapped_column(String(255), default="/profile", nullable=False)
    page_target: Mapped[str] = mapped_column(String(32), default="ALL", nullable=False)
    theme_style: Mapped[str] = mapped_column(String(32), default="AMBER_FIRE", nullable=False)
    discount_percent: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    priority: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    updated_by_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)

    __table_args__ = (
        CheckConstraint("banner_type IN ('FLASH_SALE', 'DISCOUNT_OFFER', 'ANNOUNCEMENT', 'EXAM_ALERT')", name="ck_banners_type"),
        CheckConstraint("ends_at > starts_at", name="ck_banners_valid_dates"),
        CheckConstraint("priority >= 0", name="ck_banners_priority"),
        CheckConstraint("discount_percent >= 0 AND discount_percent <= 90", name="ck_banners_discount_percent"),
        CheckConstraint("page_target IN ('ALL', 'DASHBOARD', 'EXAM_CATALOG')", name="ck_banners_page_target"),
        CheckConstraint(
            """
            cta_link NOT LIKE '%..%'
            AND cta_link NOT ILIKE '%!%2e%' ESCAPE '!'
            AND cta_link NOT ILIKE '%!%2f%' ESCAPE '!'
            AND cta_link NOT ILIKE '%!%5c%' ESCAPE '!'
            AND POSITION('\\\\' IN cta_link) = 0
            AND cta_link NOT LIKE '//%'
            AND POSITION(':' IN cta_link) = 0
            AND (
                cta_link ~ '^/(dashboard|profile|pricing)([?#].*)?$'
                OR cta_link ~ '^/exams(/[\\w\\-]+)*([?#].*)?$'
                OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
            )
            """,
            name="ck_banners_exact_internal_route"
        ),
        Index("ix_banners_active_dates_priority", "is_active", "starts_at", "ends_at", "priority"),
    )

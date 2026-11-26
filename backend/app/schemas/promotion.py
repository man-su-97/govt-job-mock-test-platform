import re
import urllib.parse
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


VALID_CODE_REGEX = re.compile(r"^[A-Z0-9_\-]{3,32}$")
VALID_INTERNAL_ROUTE_REGEX = re.compile(
    r"^(/(dashboard|profile|pricing)([?#][^:\\]*)?|/exams(/[\w\-]+)*([?#][^:\\]*)?|/#redeem(-[a-z0-9]+)?)$"
)


def validate_internal_cta_link(v: Optional[str]) -> Optional[str]:
    """
    Validates banner CTA links to strictly allow internal routes and prevent open redirects,
    path traversal, and scheme injection.
    """
    if v is None:
        return None
    if not isinstance(v, str):
        raise ValueError("cta_link must be a string.")

    clean = v.strip()
    if not clean:
        raise ValueError("cta_link cannot be empty or whitespace.")

    # 1. Multi-level URL decoding to inspect for obfuscated/encoded attacks (e.g. %2e%2e, %2f, %252e)
    decoded = clean
    for _ in range(3):
        prev = decoded
        decoded = urllib.parse.unquote(decoded)
        if decoded == prev:
            break

    # 2. Reject backslashes and protocol-relative slashes
    if "\\" in clean or "\\" in decoded:
        raise ValueError("cta_link cannot contain backslashes.")
    if (
        clean.startswith("//")
        or clean.startswith("/\\")
        or decoded.startswith("//")
        or decoded.startswith("/\\")
    ):
        raise ValueError("cta_link cannot be protocol-relative.")

    # 3. Reject directory traversal sequences (literal, encoded, or mixed-case)
    if ".." in clean or ".." in decoded:
        raise ValueError("cta_link cannot contain path traversal sequences ('..').")

    # Reject remaining raw hex encodings of dots, slashes, or backslashes
    lower_clean = clean.lower()
    if "%2e" in lower_clean or "%2f" in lower_clean or "%5c" in lower_clean:
        raise ValueError("cta_link cannot contain encoded path traversal or separator characters.")

    # 4. Reject external schemes (http:, https:, javascript:, data:, etc.)
    path_part = clean.split("?")[0].split("#")[0]
    decoded_path_part = decoded.split("?")[0].split("#")[0]
    if ":" in path_part or ":" in decoded_path_part:
        raise ValueError("cta_link cannot contain URI schemes or colons.")

    # 5. Must match approved internal route pattern
    if not VALID_INTERNAL_ROUTE_REGEX.match(clean):
        raise ValueError(
            "cta_link must target an approved internal path (/dashboard, /exams, /pricing, /profile, /#redeem)."
        )
    return clean


class CouponBase(BaseModel):
    code: str = Field(..., min_length=3, max_length=32, description="Alphanumeric coupon code (e.g., HOLI10, WBCS_2026)")
    description: Optional[str] = Field(None, description="Human readable description")
    discount_type: str = Field("FREE_CREDITS", description="FREE_CREDITS, PERCENTAGE, or FIXED_AMOUNT")
    discount_value: Decimal = Field(Decimal("0.00"), description="Monetary discount (0 for FREE_CREDITS, 1-100 for PERCENTAGE, amount for FIXED_AMOUNT)")
    credit_bonus: int = Field(0, ge=0, description="Bonus mock credits awarded for FREE_CREDITS coupons")
    min_order_amount: Decimal = Field(Decimal("0.00"), ge=0, description="Minimum order amount in INR")
    max_discount_amount: Optional[Decimal] = Field(None, ge=0, description="Cap on monetary percentage discount")
    usage_limit_total: Optional[int] = Field(None, gt=0, description="Total platform-wide redemption limit")
    usage_limit_per_user: int = Field(1, gt=0, description="Maximum redemptions allowed per user")
    valid_from: datetime = Field(..., description="Start of validity period (UTC)")
    valid_until: datetime = Field(..., description="End of validity period (UTC)")
    is_active: bool = Field(True, description="Whether coupon is currently active")

    @field_validator("code")
    @classmethod
    def normalize_code(cls, v: str) -> str:
        clean = v.strip().upper()
        if not VALID_CODE_REGEX.match(clean):
            raise ValueError(
                "Coupon code must be 3-32 characters long and contain only uppercase letters, digits, underscores, or hyphens (no spaces or symbols)."
            )
        return clean

    @field_validator("discount_type")
    @classmethod
    def validate_discount_type(cls, v: str) -> str:
        clean = v.strip().upper()
        allowed = {"FREE_CREDITS", "PERCENTAGE", "FIXED_AMOUNT"}
        if clean not in allowed:
            raise ValueError(f"discount_type must be one of {allowed}")
        return clean

    @model_validator(mode="after")
    def validate_type_and_dates(self) -> "CouponBase":
        # Validate dates
        if self.valid_until <= self.valid_from:
            raise ValueError("valid_until must be strictly after valid_from")

        # Validate type-specific rules
        dtype = self.discount_type
        if dtype == "FREE_CREDITS":
            if self.credit_bonus <= 0:
                raise ValueError("FREE_CREDITS coupon must have credit_bonus > 0")
            if self.discount_value != Decimal("0.00") and self.discount_value != Decimal("0"):
                raise ValueError("FREE_CREDITS coupon must have discount_value == 0.00")
            if self.max_discount_amount is not None:
                raise ValueError("FREE_CREDITS coupon cannot have max_discount_amount")
        elif dtype == "PERCENTAGE":
            if self.credit_bonus != 0:
                raise ValueError("PERCENTAGE discount coupon cannot have credit_bonus")
            if self.discount_value <= Decimal("0.00") or self.discount_value > Decimal("100.00"):
                raise ValueError("PERCENTAGE discount_value must be between 0.01 and 100.00")
        elif dtype == "FIXED_AMOUNT":
            if self.credit_bonus != 0:
                raise ValueError("FIXED_AMOUNT discount coupon cannot have credit_bonus")
            if self.discount_value <= Decimal("0.00"):
                raise ValueError("FIXED_AMOUNT discount_value must be greater than 0.00")

        return self


class CouponCreateRequest(CouponBase):
    pass


class CouponUpdateRequest(BaseModel):
    description: Optional[str] = None
    usage_limit_total: Optional[int] = Field(None, gt=0)
    usage_limit_per_user: Optional[int] = Field(None, gt=0)
    valid_until: Optional[datetime] = None
    is_active: Optional[bool] = None


class CouponResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    code: str
    description: Optional[str] = None
    discount_type: str
    discount_value: Decimal
    credit_bonus: int
    min_order_amount: Decimal
    max_discount_amount: Optional[Decimal] = None
    usage_limit_total: Optional[int] = None
    usage_limit_per_user: int
    times_used: int
    valid_from: datetime
    valid_until: datetime
    is_active: bool
    created_at: datetime
    updated_at: datetime


class CouponRedeemRequest(BaseModel):
    code: str = Field(..., min_length=1, max_length=64, description="Coupon code to redeem")
    idempotency_key: str = Field(..., min_length=1, max_length=128, description="Client-generated unique UUID or request token")

    @field_validator("code")
    @classmethod
    def clean_code(cls, v: str) -> str:
        clean = v.strip().upper()
        if not clean:
            raise ValueError("Coupon code cannot be empty")
        return clean

    @field_validator("idempotency_key")
    @classmethod
    def clean_idempotency_key(cls, v: str) -> str:
        clean = v.strip()
        if not clean:
            raise ValueError("idempotency_key cannot be empty or whitespace")
        return clean


class CouponRedeemResponse(BaseModel):
    success: bool
    code: str
    credits_granted: int
    new_balance: int
    message: str
    redeemed_at: datetime


class PromotionalBannerBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=128)
    message_en: str = Field(..., min_length=1, max_length=255)
    message_bn: Optional[str] = Field(None, max_length=255)
    coupon_id: Optional[uuid.UUID] = None
    coupon_code: Optional[str] = Field(None, max_length=32)
    banner_type: str = Field("FLASH_SALE", description="FLASH_SALE, DISCOUNT_OFFER, ANNOUNCEMENT, EXAM_ALERT")
    cta_text_en: str = Field("Get Offer", min_length=1, max_length=64)
    cta_text_bn: Optional[str] = Field(None, max_length=64)
    cta_link: str = Field("/profile", min_length=1, max_length=255)
    page_target: str = Field("ALL", description="ALL, DASHBOARD, or EXAM_CATALOG")
    theme_style: str = Field("AMBER_FIRE", description="AMBER_FIRE, ROYAL_BLUE, EMERALD_GREEN, SUNSET_ORANGE, PURPLE_HAZE")
    discount_percent: int = Field(0, ge=0, le=90, description="Subscription sale discount percentage (0-90)")
    starts_at: datetime
    ends_at: datetime
    priority: int = Field(0, ge=0)
    is_active: bool = Field(True)

    @field_validator("banner_type")
    @classmethod
    def validate_banner_type(cls, v: str) -> str:
        clean = v.strip().upper()
        allowed = {"FLASH_SALE", "DISCOUNT_OFFER", "ANNOUNCEMENT", "EXAM_ALERT"}
        if clean not in allowed:
            raise ValueError(f"banner_type must be one of {allowed}")
        return clean

    @field_validator("page_target")
    @classmethod
    def validate_page_target(cls, v: str) -> str:
        clean = v.strip().upper()
        allowed = {"ALL", "DASHBOARD", "EXAM_CATALOG"}
        if clean not in allowed:
            raise ValueError(f"page_target must be one of {allowed}")
        return clean

    @field_validator("cta_link")
    @classmethod
    def validate_cta_link(cls, v: str) -> str:
        res = validate_internal_cta_link(v)
        if res is None:
            raise ValueError("cta_link cannot be empty or None.")
        return res

    @model_validator(mode="after")
    def validate_banner_dates(self) -> "PromotionalBannerBase":
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be strictly after starts_at")
        return self


class PromotionalBannerCreateRequest(PromotionalBannerBase):
    pass


class PromotionalBannerUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=1, max_length=128)
    message_en: Optional[str] = Field(None, min_length=1, max_length=255)
    message_bn: Optional[str] = Field(None, max_length=255)
    coupon_id: Optional[uuid.UUID] = None
    coupon_code: Optional[str] = None
    banner_type: Optional[str] = None
    cta_text_en: Optional[str] = None
    cta_text_bn: Optional[str] = None
    cta_link: Optional[str] = None
    page_target: Optional[str] = None
    theme_style: Optional[str] = None
    discount_percent: Optional[int] = Field(None, ge=0, le=90)
    starts_at: Optional[datetime] = None
    ends_at: Optional[datetime] = None
    priority: Optional[int] = Field(None, ge=0)
    is_active: Optional[bool] = None

    @field_validator("cta_link")
    @classmethod
    def validate_cta_link(cls, v: Optional[str]) -> Optional[str]:
        return validate_internal_cta_link(v)


class PromotionalBannerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    message_en: str
    message_bn: Optional[str] = None
    coupon_id: Optional[uuid.UUID] = None
    coupon_code: Optional[str] = None
    banner_type: str
    cta_text_en: str
    cta_text_bn: Optional[str] = None
    cta_link: str
    page_target: str
    theme_style: str
    discount_percent: int = 0
    starts_at: datetime
    ends_at: datetime
    priority: int
    is_active: bool
    created_at: datetime
    updated_at: datetime


class ActivePromotionsResponse(BaseModel):
    banners: List[PromotionalBannerResponse]
    active_sale_discount_percent: int = 0
    server_time_utc: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class WalletTransactionItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    user_id: uuid.UUID
    amount: int
    balance_before: int
    balance_after: int
    transaction_type: str
    reference_id: Optional[str] = None
    idempotency_key: Optional[str] = None
    description: str
    created_at: datetime


class WalletHistoryResponse(BaseModel):
    current_balance: int
    transactions: List[WalletTransactionItem]


class AdminCreditAdjustRequest(BaseModel):
    amount: int = Field(..., description="Positive integer to grant credits, negative integer to deduct credits (cannot be 0)")
    description: str = Field(..., min_length=3, max_length=255, description="Auditable justification for credit adjustment")
    idempotency_key: Optional[str] = Field(None, max_length=128, description="Optional unique key to ensure idempotency")

    @field_validator("amount")
    @classmethod
    def validate_amount(cls, v: int) -> int:
        if v == 0:
            raise ValueError("Credit adjustment amount cannot be zero.")
        return v

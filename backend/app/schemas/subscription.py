from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

PlanCode = Literal["FREE_STARTER", "MONTHLY_PRO", "ANNUAL_PASS"]


class SubscriptionPlanItem(BaseModel):
    plan_code: PlanCode
    id: Literal["free", "monthly", "annual"]
    name: str
    name_en: str
    name_bn: Optional[str] = None
    tagline_en: str
    tagline_bn: Optional[str] = None
    billing_interval: Literal["lifetime", "monthly", "annual"]
    duration_days: Optional[int] = None
    base_price_inr: int
    discount_percent: int
    sale_price_inr: int
    final_price_inr: int
    savings_inr: int
    is_active: bool = True
    currency: str = "INR"
    updated_at: Optional[datetime] = None


class SubscriptionPlansResponse(BaseModel):
    plans: List[SubscriptionPlanItem]
    active_sale_discount_percent: int = 0


class AdminSubscriptionPlansResponse(BaseModel):
    plans: List[SubscriptionPlanItem]
    active_sale_discount_percent: int = 0


class AdminSubscriptionPlanUpdateRequest(BaseModel):
    base_price_inr: Optional[int] = Field(None, ge=0, le=100000)
    is_active: Optional[bool] = None
    tagline_en: Optional[str] = Field(None, min_length=1, max_length=255)
    tagline_bn: Optional[str] = Field(None, max_length=255)


class SubscriptionCheckoutOrderRequest(BaseModel):
    plan_id: Literal["monthly", "annual", "MONTHLY_PRO", "ANNUAL_PASS"] = Field(
        ..., description="Subscription tier to purchase"
    )


class SubscriptionCheckoutOrderResponse(BaseModel):
    plan_id: Literal["monthly", "annual"]
    plan_code: Literal["MONTHLY_PRO", "ANNUAL_PASS"]
    plan_name: str
    currency: str = "INR"
    base_price_inr: int
    discount_percent: int
    payable_amount_inr: int
    payable_amount_paise: int
    savings_inr: int
    gateway_configured: bool
    status: Literal["ORDER_CREATED", "PAYMENT_GATEWAY_PENDING"]
    razorpay_order_id: Optional[str] = None
    razorpay_key_id: Optional[str] = None
    message: str

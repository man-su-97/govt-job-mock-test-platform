import uuid
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models.subscription import SubscriptionPlan
from app.schemas.subscription import (
    AdminSubscriptionPlanUpdateRequest,
    AdminSubscriptionPlansResponse,
    SubscriptionCheckoutOrderResponse,
    SubscriptionPlanItem,
    SubscriptionPlansResponse,
)
from app.services.promotion_service import PromotionService

DEFAULT_SUBSCRIPTION_PLANS: List[dict] = [
    {
        "plan_code": "FREE_STARTER",
        "id": "free",
        "name_en": "Free Starter",
        "name_bn": "ফ্রি স্টার্টার",
        "tagline_en": "25 Free Mocks on Signup",
        "tagline_bn": "সাইন আপ করলে ২৫টি ফ্রি মক টেস্ট",
        "billing_interval": "lifetime",
        "duration_days": None,
        "base_price_inr": 0,
        "is_active": True,
    },
    {
        "plan_code": "MONTHLY_PRO",
        "id": "monthly",
        "name_en": "Monthly Pro",
        "name_bn": "মান্থলি প্রো",
        "tagline_en": "Most Flexible Monthly Pack",
        "tagline_bn": "মাসিক আনলিমিটেড প্যাক",
        "billing_interval": "monthly",
        "duration_days": 30,
        "base_price_inr": 50,
        "is_active": True,
    },
    {
        "plan_code": "ANNUAL_PASS",
        "id": "annual",
        "name_en": "Annual Pass",
        "name_bn": "অ্যানুয়াল পাস",
        "tagline_en": "1-Year Complete Prep (Best Value)",
        "tagline_bn": "১ বছরের পুরো প্রস্তুতি",
        "billing_interval": "annual",
        "duration_days": 365,
        "base_price_inr": 400,
        "is_active": True,
    },
]

PLAN_META_BY_CODE: Dict[str, dict] = {p["plan_code"]: p for p in DEFAULT_SUBSCRIPTION_PLANS}
PLAN_CODE_ORDER: Dict[str, int] = {
    "FREE_STARTER": 0,
    "MONTHLY_PRO": 1,
    "ANNUAL_PASS": 2,
}
CHECKOUT_PLAN_ALIAS_MAP: Dict[str, str] = {
    "monthly": "MONTHLY_PRO",
    "MONTHLY_PRO": "MONTHLY_PRO",
    "annual": "ANNUAL_PASS",
    "ANNUAL_PASS": "ANNUAL_PASS",
}


class SubscriptionService:
    """Authoritative database-backed subscription pricing and checkout order service."""

    @staticmethod
    def calculate_discounted_price_inr(base_price_inr: int, discount_percent: int) -> int:
        """
        Computes slashed INR price matching JS Math.round(base * (1 - pct / 100)).
        Clamps discount_percent defensively to [0, 90].
        """
        if base_price_inr <= 0:
            return 0
        pct = max(0, min(90, int(discount_percent or 0)))
        if pct == 0:
            return base_price_inr
        raw = (Decimal(base_price_inr) * Decimal(100 - pct)) / Decimal(100)
        return int(raw.quantize(Decimal("1"), rounding=ROUND_HALF_UP))

    @staticmethod
    async def ensure_default_plans_seeded(db: AsyncSession) -> List[SubscriptionPlan]:
        """Seeds the three canonical subscription plans if subscription_plans is empty."""
        res = await db.execute(select(SubscriptionPlan))
        existing = list(res.scalars().all())
        existing_codes = {p.plan_code for p in existing}

        inserted = False
        for cfg in DEFAULT_SUBSCRIPTION_PLANS:
            if cfg["plan_code"] not in existing_codes:
                plan = SubscriptionPlan(
                    plan_code=cfg["plan_code"],
                    name_en=cfg["name_en"],
                    name_bn=cfg["name_bn"],
                    tagline_en=cfg["tagline_en"],
                    tagline_bn=cfg["tagline_bn"],
                    base_price_inr=cfg["base_price_inr"],
                    duration_days=cfg["duration_days"],
                    is_active=cfg["is_active"],
                )
                db.add(plan)
                existing.append(plan)
                inserted = True

        if inserted:
            await db.flush()

        existing.sort(key=lambda p: PLAN_CODE_ORDER.get(p.plan_code, 99))
        return existing

    @staticmethod
    def _to_plan_item(plan: SubscriptionPlan, discount_pct: int) -> SubscriptionPlanItem:
        meta = PLAN_META_BY_CODE[plan.plan_code]
        base_inr = int(plan.base_price_inr)
        applied_discount = discount_pct if base_inr > 0 else 0
        final_inr = SubscriptionService.calculate_discounted_price_inr(base_inr, applied_discount)
        return SubscriptionPlanItem(
            plan_code=plan.plan_code,  # type: ignore[arg-type]
            id=meta["id"],
            name=plan.name_en,
            name_en=plan.name_en,
            name_bn=plan.name_bn,
            tagline_en=plan.tagline_en,
            tagline_bn=plan.tagline_bn,
            billing_interval=meta["billing_interval"],
            duration_days=plan.duration_days,
            base_price_inr=base_inr,
            discount_percent=applied_discount,
            sale_price_inr=final_inr,
            final_price_inr=final_inr,
            savings_inr=max(0, base_inr - final_inr),
            is_active=bool(plan.is_active),
            updated_at=getattr(plan, "updated_at", None),
        )

    @staticmethod
    async def get_plans_with_active_sale(db: AsyncSession) -> SubscriptionPlansResponse:
        rows = await SubscriptionService.ensure_default_plans_seeded(db)
        discount_pct = await PromotionService.get_active_subscription_sale_discount(db)
        plans = [
            SubscriptionService._to_plan_item(row, discount_pct)
            for row in rows
            if row.is_active
        ]
        return SubscriptionPlansResponse(
            plans=plans,
            active_sale_discount_percent=discount_pct,
        )

    @staticmethod
    async def get_admin_plans(db: AsyncSession) -> AdminSubscriptionPlansResponse:
        rows = await SubscriptionService.ensure_default_plans_seeded(db)
        discount_pct = await PromotionService.get_active_subscription_sale_discount(db)
        plans = [SubscriptionService._to_plan_item(row, discount_pct) for row in rows]
        return AdminSubscriptionPlansResponse(
            plans=plans,
            active_sale_discount_percent=discount_pct,
        )

    @staticmethod
    async def update_admin_plan(
        db: AsyncSession,
        plan_code: str,
        payload: AdminSubscriptionPlanUpdateRequest,
    ) -> SubscriptionPlanItem:
        normalized_code = (plan_code or "").strip().upper()
        if normalized_code not in PLAN_META_BY_CODE:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription plan not found.",
            )

        await SubscriptionService.ensure_default_plans_seeded(db)
        plan = await db.get(SubscriptionPlan, normalized_code)
        if not plan:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Subscription plan not found.",
            )

        if payload.base_price_inr is not None:
            if normalized_code == "FREE_STARTER" and payload.base_price_inr != 0:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="FREE_STARTER base_price_inr must remain 0.",
                )
            if normalized_code != "FREE_STARTER" and (
                payload.base_price_inr < 1 or payload.base_price_inr > 100000
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Paid plan base_price_inr must be between 1 and 100000.",
                )
            plan.base_price_inr = payload.base_price_inr

        if payload.is_active is not None:
            plan.is_active = payload.is_active
        if payload.tagline_en is not None:
            clean_en = payload.tagline_en.strip()
            if not clean_en:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="tagline_en cannot be blank.",
                )
            plan.tagline_en = clean_en
        if payload.tagline_bn is not None:
            plan.tagline_bn = payload.tagline_bn.strip() or None

        await db.flush()
        await db.refresh(plan)
        discount_pct = await PromotionService.get_active_subscription_sale_discount(db)
        return SubscriptionService._to_plan_item(plan, discount_pct)

    @staticmethod
    async def create_checkout_order(
        db: AsyncSession,
        user_id: uuid.UUID,
        plan_id: str,
    ) -> SubscriptionCheckoutOrderResponse:
        target_code = CHECKOUT_PLAN_ALIAS_MAP.get(plan_id)
        if not target_code:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid subscription plan ID.",
            )

        await SubscriptionService.ensure_default_plans_seeded(db)
        plan = await db.get(SubscriptionPlan, target_code)
        if not plan or not plan.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected subscription plan is not currently available.",
            )

        meta = PLAN_META_BY_CODE[target_code]
        discount_pct = await PromotionService.get_active_subscription_sale_discount(db)
        base_inr = int(plan.base_price_inr)
        payable_inr = SubscriptionService.calculate_discounted_price_inr(base_inr, discount_pct)
        payable_paise = payable_inr * 100
        savings_inr = max(0, base_inr - payable_inr)

        key_id = (settings.RAZORPAY_KEY_ID or "").strip()
        key_secret = (settings.RAZORPAY_KEY_SECRET or "").strip()
        if not key_id or not key_secret:
            return SubscriptionCheckoutOrderResponse(
                plan_id=meta["id"],
                plan_code=target_code,  # type: ignore[arg-type]
                plan_name=plan.name_en,
                base_price_inr=base_inr,
                discount_percent=discount_pct,
                payable_amount_inr=payable_inr,
                payable_amount_paise=payable_paise,
                savings_inr=savings_inr,
                gateway_configured=False,
                status="PAYMENT_GATEWAY_PENDING",
                message=(
                    "Payment gateway credentials are not yet configured. "
                    "Server-calculated checkout amount includes active subscription sale discount."
                ),
            )

        receipt = f"sub_{meta['id']}_{str(user_id).replace('-', '')[:12]}"
        order_payload = {
            "amount": payable_paise,
            "currency": "INR",
            "receipt": receipt,
            "notes": {
                "plan_id": meta["id"],
                "plan_code": target_code,
                "user_id": str(user_id),
                "base_price_inr": str(base_inr),
                "discount_percent": str(discount_pct),
            },
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://api.razorpay.com/v1/orders",
                auth=(key_id, key_secret),
                json=order_payload,
            )
            if resp.status_code >= 400:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail="Unable to initialize payment gateway order.",
                )
            data = resp.json()

        return SubscriptionCheckoutOrderResponse(
            plan_id=meta["id"],
            plan_code=target_code,  # type: ignore[arg-type]
            plan_name=plan.name_en,
            base_price_inr=base_inr,
            discount_percent=discount_pct,
            payable_amount_inr=payable_inr,
            payable_amount_paise=payable_paise,
            savings_inr=savings_inr,
            gateway_configured=True,
            status="ORDER_CREATED",
            razorpay_order_id=data.get("id"),
            razorpay_key_id=key_id,
            message="Checkout order initialized successfully.",
        )

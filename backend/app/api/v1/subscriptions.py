import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthenticatedUser, get_current_admin, get_current_user
from app.db.session import get_db
from app.schemas.subscription import (
    AdminSubscriptionPlanUpdateRequest,
    AdminSubscriptionPlansResponse,
    SubscriptionCheckoutOrderRequest,
    SubscriptionCheckoutOrderResponse,
    SubscriptionPlanItem,
    SubscriptionPlansResponse,
)
from app.services.subscription_service import SubscriptionService

router = APIRouter(prefix="/subscriptions", tags=["Subscriptions & Checkout"])
admin_subscriptions_router = APIRouter(
    prefix="/admin/subscriptions", tags=["Admin Subscriptions"]
)


@router.get(
    "/plans",
    response_model=SubscriptionPlansResponse,
    summary="List subscription plans with active sale discount",
)
async def get_subscription_plans(db: AsyncSession = Depends(get_db)):
    """Returns active subscription plans with authoritative DB base prices and active sale discount."""
    res = await SubscriptionService.get_plans_with_active_sale(db)
    await db.commit()
    return res


@router.post(
    "/checkout/order",
    response_model=SubscriptionCheckoutOrderResponse,
    summary="Create subscription checkout order with active sale discount",
)
async def create_subscription_checkout_order(
    payload: SubscriptionCheckoutOrderRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Calculates authoritative subscription payable amount from DB plan base price and
    active promotional sale discount, initializing a Razorpay order when configured.
    """
    try:
        user_uuid = uuid.UUID(str(current_user.id))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identification token.",
        )

    res = await SubscriptionService.create_checkout_order(
        db=db,
        user_id=user_uuid,
        plan_id=payload.plan_id,
    )
    await db.commit()
    return res


@admin_subscriptions_router.get(
    "/plans",
    response_model=AdminSubscriptionPlansResponse,
    summary="Admin: List all subscription plans with live sale pricing",
)
async def list_admin_subscription_plans(
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Lists all configured subscription plans with base price, active sale %, and final price."""
    res = await SubscriptionService.get_admin_plans(db)
    await db.commit()
    return res


@admin_subscriptions_router.patch(
    "/plans/{plan_code}",
    response_model=SubscriptionPlanItem,
    summary="Admin: Update subscription plan pricing or availability",
)
async def update_admin_subscription_plan(
    plan_code: str,
    payload: AdminSubscriptionPlanUpdateRequest,
    admin: AuthenticatedUser = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Updates base_price_inr, is_active, or taglines for FREE_STARTER, MONTHLY_PRO, or ANNUAL_PASS."""
    updated = await SubscriptionService.update_admin_plan(db, plan_code, payload)
    await db.commit()
    return updated

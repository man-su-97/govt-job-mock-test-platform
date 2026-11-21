import uuid
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import AuthenticatedUser, get_current_user
from app.db.session import get_db
from app.schemas.promotion import (
    ActivePromotionsResponse,
    CouponRedeemRequest,
    CouponRedeemResponse,
    WalletHistoryResponse,
    WalletTransactionItem,
)
from app.services.promotion_service import PromotionService
from app.services.wallet_service import WalletService

router = APIRouter(tags=["Promotions & Coupons"])


@router.post(
    "/coupons/redeem",
    response_model=CouponRedeemResponse,
    status_code=status.HTTP_200_OK,
    summary="Redeem promotional coupon code",
)
async def redeem_coupon(
    payload: CouponRedeemRequest,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Redeems a promotional coupon for free mock credits.

    - **Atomic & Idempotent**: Prevents race conditions and duplicates.
    - **Stable Replay**: A retry with the same idempotency_key returns the original post-redemption balance.
    - **Collision Safeguards**: Prevents reusing an idempotency key across different coupons or operations.
    """
    try:
        user_uuid = uuid.UUID(str(current_user.id))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identification token.",
        )

    res = await PromotionService.redeem_coupon(
        db=db,
        user_id=user_uuid,
        code=payload.code,
        idempotency_key=payload.idempotency_key,
    )
    await db.commit()
    return res


@router.get(
    "/promotions/active",
    response_model=ActivePromotionsResponse,
    summary="Get currently active promotional banners",
)
async def get_active_promotions(
    page: Optional[str] = Query("ALL", description="Target page filter (ALL, DASHBOARD, EXAM_CATALOG)"),
    db: AsyncSession = Depends(get_db),
):
    """
    Returns active promotional flash sale banners for student visibility along with
    authoritative server UTC timestamp to eliminate client clock drift on countdown timers.
    """
    return await PromotionService.get_active_banners(db=db, page_target=page)


@router.get(
    "/users/me/wallet",
    response_model=WalletHistoryResponse,
    summary="Get user mock credit balance and ledger history",
)
async def get_my_wallet_history(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """
    Retrieves the authenticated user's current live mock credit balance and complete
    auditable transaction history, ordered newest first.
    """
    try:
        user_uuid = uuid.UUID(str(current_user.id))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid user identification token.",
        )

    balance = await WalletService.get_user_balance(db, user_uuid)
    transactions = await WalletService.get_user_wallet_history(db, user_uuid)

    return WalletHistoryResponse(
        current_balance=balance,
        transactions=[WalletTransactionItem.model_validate(tx) for tx in transactions],
    )

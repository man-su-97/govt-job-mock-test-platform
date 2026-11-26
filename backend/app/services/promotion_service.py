from __future__ import annotations
import uuid
from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.models.promotion import Coupon, CouponRedemption, PromotionalBanner
from app.schemas.promotion import (
    ActivePromotionsResponse,
    CouponCreateRequest,
    CouponRedeemResponse,
    CouponResponse,
    CouponUpdateRequest,
    PromotionalBannerCreateRequest,
    PromotionalBannerResponse,
    PromotionalBannerUpdateRequest,
)
from app.services.wallet_service import WalletService


class PromotionService:
    """
    Centralized service for promotional banners, coupon lifecycle, and atomic coupon redemption.
    """

    # -------------------------------------------------------------------------
    # Coupon Redemption Engine
    # -------------------------------------------------------------------------
    @staticmethod
    async def redeem_coupon(
        db: AsyncSession,
        user_id: uuid.UUID,
        code: str,
        idempotency_key: str,
    ) -> CouponRedeemResponse:
        """
        Redeems a promotional coupon code for mock credits atomically and idempotently.

        Guarantees:
        1. Code Normalization: Stripped and uppercase (case-insensitive).
        2. Idempotency Key Validation: Must be non-empty string.
        3. Stable Replay: A retry with an existing (user_id, idempotency_key) verifies the matching
           coupon code and returns the original `post_redemption_balance` and `credits_granted`
           without deducting/adding extra credits or failing if subsequent transactions occurred.
        4. Cross-Operation Collision Guard: Using the same idempotency key for a different coupon
           is rejected with 400 Bad Request.
        5. Row Locking: Locks coupon row (SELECT ... FOR UPDATE) to prevent race conditions exceeding usage limits.
        6. Limits Verification: Verifies platform total usage limit and per-user redemption limit.
        7. Date Verification: Verifies valid_from <= now <= valid_until.
        8. Atomic Balance Mutation: Grants credits via WalletService.grant_promotional_credit with mandatory
           scoped idempotency_key, recording transaction and updating user balance in one database transaction.
        9. Stored Post-Redemption Balance: Records post_redemption_balance in CouponRedemption for stable replays.
        """
        # 1. Normalize and validate inputs
        if not code or not code.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Coupon code cannot be empty.",
            )
        clean_code = code.strip().upper()

        if not idempotency_key or not idempotency_key.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A valid, non-empty idempotency_key is mandatory for coupon redemption.",
            )
        clean_idem_key = idempotency_key.strip()

        # 2. Helper to check existing redemption by (user_id, idempotency_key)
        async def _check_existing_redemption() -> Optional[CouponRedeemResponse]:
            existing_redemption = (await db.execute(
                select(CouponRedemption)
                .options(selectinload(CouponRedemption.coupon))
                .where(
                    CouponRedemption.user_id == user_id,
                    CouponRedemption.idempotency_key == clean_idem_key,
                )
            )).scalar_one_or_none()

            if not existing_redemption:
                return None

            # Verify if this redemption matches the requested coupon code
            coupon_match = False
            if existing_redemption.coupon and existing_redemption.coupon.code == clean_code:
                coupon_match = True
            elif existing_redemption.metadata_json and existing_redemption.metadata_json.get("code") == clean_code:
                coupon_match = True

            if not coupon_match:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Idempotency key collision: this key has already been used for a different coupon or operation.",
                )

            # Return stable replay response using stored post-redemption balance
            return CouponRedeemResponse(
                success=True,
                code=clean_code,
                credits_granted=existing_redemption.credits_granted,
                new_balance=existing_redemption.post_redemption_balance,
                message="Coupon already redeemed (idempotent replay).",
                redeemed_at=existing_redemption.created_at or datetime.now(timezone.utc),
            )

        # 2a. Fast pre-lock check for existing redemption
        cached_resp = await _check_existing_redemption()
        if cached_resp:
            return cached_resp

        # 3. Lock Coupon row with SELECT ... FOR UPDATE
        coupon = (await db.execute(
            select(Coupon).where(func.upper(Coupon.code) == clean_code).with_for_update()
        )).scalar_one_or_none()

        # 3b. Double-check under lock (in case concurrent request completed while waiting for lock)
        cached_resp = await _check_existing_redemption()
        if cached_resp:
            return cached_resp

        if not coupon:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Coupon code '{clean_code}' is invalid or does not exist.",
            )

        if not coupon.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This coupon is currently inactive.",
            )

        now = datetime.now(timezone.utc)
        if now < coupon.valid_from or now > coupon.valid_until:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This coupon has expired or is not yet active.",
            )

        if coupon.usage_limit_total is not None and coupon.times_used >= coupon.usage_limit_total:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This coupon has reached its maximum total usage limit.",
            )

        # 4. Check user-specific redemption limit
        user_usage_count = (await db.execute(
            select(func.count(CouponRedemption.id)).where(
                CouponRedemption.coupon_id == coupon.id,
                CouponRedemption.user_id == user_id,
            )
        )).scalar() or 0

        if user_usage_count >= coupon.usage_limit_per_user:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="You have already redeemed this coupon the maximum allowed times.",
            )

        # 5. Check coupon type
        if coupon.discount_type != "FREE_CREDITS":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This coupon provides a discount on monetary checkout and cannot be redeemed for free mock credits directly.",
            )

        if coupon.credit_bonus <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This coupon does not provide any bonus mock credits.",
            )

        # 6. Grant promotional credits via WalletService
        wallet_idem_key = f"coupon_redemption:{user_id}:{coupon.id}:{clean_idem_key}"
        wallet_tx = await WalletService.grant_promotional_credit(
            db=db,
            user_id=user_id,
            amount=coupon.credit_bonus,
            description=f"Redeemed coupon {coupon.code}",
            idempotency_key=wallet_idem_key,
            reference_id=str(coupon.id),
        )

        # 7. Record coupon redemption & increment usage inside SAVEPOINT
        try:
            async with db.begin_nested():
                coupon.times_used += 1
                redemption = CouponRedemption(
                    id=uuid.uuid4(),
                    coupon_id=coupon.id,
                    user_id=user_id,
                    discount_applied=Decimal("0.00"),
                    credits_granted=coupon.credit_bonus,
                    post_redemption_balance=wallet_tx.balance_after,
                    idempotency_key=clean_idem_key,
                    metadata_json={
                        "code": coupon.code,
                        "wallet_tx_id": str(wallet_tx.id),
                    },
                    created_at=now,
                )
                db.add(redemption)
                await db.flush()
                await db.refresh(redemption)
        except IntegrityError:
            # In case of concurrent race with exact same user & idempotency key:
            winning_redemption = (await db.execute(
                select(CouponRedemption)
                .options(selectinload(CouponRedemption.coupon))
                .where(
                    CouponRedemption.user_id == user_id,
                    CouponRedemption.idempotency_key == clean_idem_key,
                )
            )).scalar_one_or_none()

            if winning_redemption:
                if winning_redemption.coupon_id != coupon.id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Idempotency key collision across different coupons.",
                    )
                return CouponRedeemResponse(
                    success=True,
                    code=coupon.code,
                    credits_granted=winning_redemption.credits_granted,
                    new_balance=winning_redemption.post_redemption_balance,
                    message="Coupon already redeemed (idempotent replay).",
                    redeemed_at=winning_redemption.created_at,
                )
            raise

        return CouponRedeemResponse(
            success=True,
            code=coupon.code,
            credits_granted=coupon.credit_bonus,
            new_balance=wallet_tx.balance_after,
            message=f"Successfully redeemed {coupon.credit_bonus} mock credits!",
            redeemed_at=redemption.created_at or now,
        )

    # -------------------------------------------------------------------------
    # Admin Coupon Management
    # -------------------------------------------------------------------------
    @staticmethod
    async def create_coupon(
        db: AsyncSession,
        payload: CouponCreateRequest,
        admin_id: Optional[uuid.UUID] = None,
    ) -> Coupon:
        """Creates a new coupon with case-insensitive uniqueness and type-specific rules."""
        # Check if code already exists (case-insensitive)
        existing = (await db.execute(
            select(Coupon).where(func.upper(Coupon.code) == payload.code)
        )).scalar_one_or_none()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Coupon code '{payload.code}' already exists.",
            )

        coupon = Coupon(
            id=uuid.uuid4(),
            code=payload.code,
            description=payload.description,
            discount_type=payload.discount_type,
            discount_value=payload.discount_value,
            credit_bonus=payload.credit_bonus,
            min_order_amount=payload.min_order_amount,
            max_discount_amount=payload.max_discount_amount,
            usage_limit_total=payload.usage_limit_total,
            usage_limit_per_user=payload.usage_limit_per_user,
            valid_from=payload.valid_from,
            valid_until=payload.valid_until,
            is_active=payload.is_active,
            created_by_id=admin_id,
            updated_by_id=admin_id,
        )
        db.add(coupon)
        await db.flush()
        await db.refresh(coupon)
        return coupon

    @staticmethod
    async def get_coupons(
        db: AsyncSession,
        is_active: Optional[bool] = None,
        skip: int = 0,
        limit: int = 50,
    ) -> List[Coupon]:
        """Lists platform coupons with optional status filter."""
        query = select(Coupon).order_by(Coupon.created_at.desc()).offset(skip).limit(limit)
        if is_active is not None:
            query = query.where(Coupon.is_active == is_active)
        res = await db.execute(query)
        return list(res.scalars().all())

    @staticmethod
    async def get_coupon_by_id(db: AsyncSession, coupon_id: uuid.UUID) -> Coupon:
        """Retrieves a coupon by ID or raises 404."""
        coupon = await db.get(Coupon, coupon_id)
        if not coupon:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Coupon not found.",
            )
        return coupon

    @staticmethod
    async def update_coupon(
        db: AsyncSession,
        coupon_id: uuid.UUID,
        payload: CouponUpdateRequest,
        admin_id: Optional[uuid.UUID] = None,
    ) -> Coupon:
        """Updates coupon properties."""
        coupon = await db.get(Coupon, coupon_id)
        if not coupon:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Coupon not found.",
            )

        if payload.description is not None:
            coupon.description = payload.description
        if payload.usage_limit_total is not None:
            if payload.usage_limit_total < coupon.times_used:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Cannot reduce usage limit below times already used ({coupon.times_used}).",
                )
            coupon.usage_limit_total = payload.usage_limit_total
        if payload.usage_limit_per_user is not None:
            coupon.usage_limit_per_user = payload.usage_limit_per_user
        if payload.valid_until is not None:
            if payload.valid_until <= coupon.valid_from:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="valid_until must be strictly after valid_from.",
                )
            coupon.valid_until = payload.valid_until
        if payload.is_active is not None:
            coupon.is_active = payload.is_active
            if not payload.is_active:
                coupon.disabled_by_id = admin_id
                coupon.disabled_at = datetime.now(timezone.utc)

        coupon.updated_by_id = admin_id
        await db.flush()
        await db.refresh(coupon)
        return coupon

    @staticmethod
    async def delete_coupon(db: AsyncSession, coupon_id: uuid.UUID) -> None:
        """Deletes an unused coupon, or disables it if already redeemed."""
        coupon = await db.get(Coupon, coupon_id)
        if not coupon:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Coupon not found.")

        if coupon.times_used > 0:
            coupon.is_active = False
            coupon.disabled_at = datetime.now(timezone.utc)
            await db.flush()
        else:
            await db.delete(coupon)
            await db.flush()

    # -------------------------------------------------------------------------
    # Promotional Banners & Discovery
    # -------------------------------------------------------------------------
    @staticmethod
    async def create_banner(
        db: AsyncSession,
        payload: PromotionalBannerCreateRequest,
        admin_id: Optional[uuid.UUID] = None,
    ) -> PromotionalBanner:
        """Creates a new promotional flash sale banner."""
        # If coupon_id provided, verify coupon exists
        if payload.coupon_id:
            coupon = await db.get(Coupon, payload.coupon_id)
            if not coupon:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Referenced coupon does not exist.",
                )

        banner = PromotionalBanner(
            id=uuid.uuid4(),
            title=payload.title,
            message_en=payload.message_en,
            message_bn=payload.message_bn,
            coupon_id=payload.coupon_id,
            coupon_code=payload.coupon_code,
            banner_type=payload.banner_type,
            cta_text_en=payload.cta_text_en,
            cta_text_bn=payload.cta_text_bn,
            cta_link=payload.cta_link,
            page_target=payload.page_target,
            theme_style=payload.theme_style,
            discount_percent=payload.discount_percent,
            starts_at=payload.starts_at,
            ends_at=payload.ends_at,
            priority=payload.priority,
            is_active=payload.is_active,
            created_by_id=admin_id,
            updated_by_id=admin_id,
        )
        db.add(banner)
        await db.flush()
        await db.refresh(banner)
        return banner

    @staticmethod
    async def get_banners(
        db: AsyncSession,
        is_active: Optional[bool] = None,
        page_target: Optional[str] = None,
        skip: int = 0,
        limit: int = 50,
    ) -> List[PromotionalBanner]:
        """Lists promotional banners for admin view."""
        query = select(PromotionalBanner).order_by(
            PromotionalBanner.priority.desc(),
            PromotionalBanner.starts_at.desc(),
        ).offset(skip).limit(limit)

        if is_active is not None:
            query = query.where(PromotionalBanner.is_active == is_active)
        if page_target is not None and page_target.upper() != "ALL":
            query = query.where(PromotionalBanner.page_target.in_([page_target.upper(), "ALL"]))

        res = await db.execute(query)
        return list(res.scalars().all())

    @staticmethod
    async def get_active_banners(
        db: AsyncSession,
        page_target: Optional[str] = None,
    ) -> ActivePromotionsResponse:
        """
        Retrieves active banners for student view along with server UTC time for drift offset.
        """
        now = datetime.now(timezone.utc)
        query = (
            select(PromotionalBanner)
            .where(
                PromotionalBanner.is_active == True,  # noqa: E712
                PromotionalBanner.starts_at <= now,
                PromotionalBanner.ends_at >= now,
            )
            .order_by(
                PromotionalBanner.priority.desc(),
                PromotionalBanner.starts_at.asc(),
            )
        )

        if page_target is not None and page_target.strip().upper() != "ALL":
            query = query.where(
                PromotionalBanner.page_target.in_([page_target.strip().upper(), "ALL"])
            )

        res = await db.execute(query)
        banners = list(res.scalars().all())
        sale_discount = max(
            (
                int(b.discount_percent or 0)
                for b in banners
                if b.banner_type in {"FLASH_SALE", "DISCOUNT_OFFER"}
                and int(b.discount_percent or 0) > 0
            ),
            default=0,
        )
        return ActivePromotionsResponse(
            banners=[PromotionalBannerResponse.model_validate(b) for b in banners],
            active_sale_discount_percent=sale_discount,
            server_time_utc=now,
        )

    @staticmethod
    async def get_active_subscription_sale_discount(db: AsyncSession) -> int:
        """Returns the highest active subscription sale percentage (0-90) across active banners."""
        active_res = await PromotionService.get_active_banners(db=db, page_target="ALL")
        return max(
            (
                int(b.discount_percent or 0)
                for b in active_res.banners
                if b.banner_type in {"FLASH_SALE", "DISCOUNT_OFFER"}
                and int(b.discount_percent or 0) > 0
            ),
            default=0,
        )

    @staticmethod
    async def update_banner(
        db: AsyncSession,
        banner_id: uuid.UUID,
        payload: PromotionalBannerUpdateRequest,
        admin_id: Optional[uuid.UUID] = None,
    ) -> PromotionalBanner:
        """Updates a promotional banner."""
        banner = await db.get(PromotionalBanner, banner_id)
        if not banner:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Banner not found.")

        if payload.title is not None:
            banner.title = payload.title
        if payload.message_en is not None:
            banner.message_en = payload.message_en
        if payload.message_bn is not None:
            banner.message_bn = payload.message_bn
        if payload.coupon_id is not None:
            banner.coupon_id = payload.coupon_id
        if payload.coupon_code is not None:
            banner.coupon_code = payload.coupon_code
        if payload.banner_type is not None:
            banner.banner_type = payload.banner_type
        if payload.cta_text_en is not None:
            banner.cta_text_en = payload.cta_text_en
        if payload.cta_text_bn is not None:
            banner.cta_text_bn = payload.cta_text_bn
        if payload.cta_link is not None:
            banner.cta_link = payload.cta_link
        if payload.page_target is not None:
            banner.page_target = payload.page_target
        if payload.theme_style is not None:
            banner.theme_style = payload.theme_style
        if payload.discount_percent is not None:
            banner.discount_percent = payload.discount_percent
        if payload.starts_at is not None:
            banner.starts_at = payload.starts_at
        if payload.ends_at is not None:
            if payload.ends_at <= (payload.starts_at or banner.starts_at):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="ends_at must be strictly after starts_at.",
                )
            banner.ends_at = payload.ends_at
        if payload.priority is not None:
            banner.priority = payload.priority
        if payload.is_active is not None:
            banner.is_active = payload.is_active

        banner.updated_by_id = admin_id
        await db.flush()
        await db.refresh(banner)
        return banner

    @staticmethod
    async def delete_banner(db: AsyncSession, banner_id: uuid.UUID) -> None:
        """Deletes a promotional banner."""
        banner = await db.get(PromotionalBanner, banner_id)
        if not banner:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Banner not found.")
        await db.delete(banner)
        await db.flush()

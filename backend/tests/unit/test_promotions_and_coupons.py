import unittest
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi import HTTPException
from pydantic import ValidationError

from app.db.models.promotion import Coupon, CouponRedemption, PromotionalBanner, WalletTransaction
from app.db.models.user import User
from app.schemas.promotion import (
    CouponCreateRequest,
    CouponRedeemRequest,
    PromotionalBannerCreateRequest,
    PromotionalBannerUpdateRequest,
)
from app.services.promotion_service import PromotionService


class TestPromotionsAndCouponsUnit(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user_id = uuid.uuid4()
        self.admin_id = uuid.uuid4()
        self.now = datetime.now(timezone.utc)

    # -------------------------------------------------------------------------
    # 1. Schema Validation Tests
    # -------------------------------------------------------------------------
    def test_coupon_code_normalization_and_validation(self):
        """Test coupon code normalization and format constraints."""
        valid_payload = {
            "code": "  holi_2026-bonus  ",
            "discount_type": "FREE_CREDITS",
            "credit_bonus": 10,
            "valid_from": self.now - timedelta(days=1),
            "valid_until": self.now + timedelta(days=5),
        }
        req = CouponCreateRequest(**valid_payload)
        self.assertEqual(req.code, "HOLI_2026-BONUS")

        # Invalid codes with spaces or special symbols
        for invalid_code in ["WBCS 2026", "SAVE@10", "A!", "AB", "TOOLONG" * 5]:
            with self.assertRaises(ValidationError):
                CouponCreateRequest(**{**valid_payload, "code": invalid_code})

    def test_coupon_type_specific_rules(self):
        """Test strict validation of type-specific attributes."""
        base = {
            "code": "TESTCODE",
            "valid_from": self.now,
            "valid_until": self.now + timedelta(days=1),
        }

        # FREE_CREDITS must have credit_bonus > 0 and discount_value == 0
        with self.assertRaises(ValidationError):
            CouponCreateRequest(**base, discount_type="FREE_CREDITS", credit_bonus=0)

        with self.assertRaises(ValidationError):
            CouponCreateRequest(**base, discount_type="FREE_CREDITS", credit_bonus=10, discount_value=Decimal("50.00"))

        with self.assertRaises(ValidationError):
            CouponCreateRequest(**base, discount_type="FREE_CREDITS", credit_bonus=10, max_discount_amount=Decimal("100.00"))

        # PERCENTAGE must have 0 < discount_value <= 100 and credit_bonus == 0
        req_pct = CouponCreateRequest(**base, discount_type="PERCENTAGE", discount_value=Decimal("20.00"), credit_bonus=0)
        self.assertEqual(req_pct.discount_value, Decimal("20.00"))

        with self.assertRaises(ValidationError):
            CouponCreateRequest(**base, discount_type="PERCENTAGE", discount_value=Decimal("150.00"), credit_bonus=0)

        with self.assertRaises(ValidationError):
            CouponCreateRequest(**base, discount_type="PERCENTAGE", discount_value=Decimal("20.00"), credit_bonus=5)

        # FIXED_AMOUNT must have discount_value > 0 and credit_bonus == 0
        req_fix = CouponCreateRequest(**base, discount_type="FIXED_AMOUNT", discount_value=Decimal("100.00"), credit_bonus=0)
        self.assertEqual(req_fix.discount_value, Decimal("100.00"))

        with self.assertRaises(ValidationError):
            CouponCreateRequest(**base, discount_type="FIXED_AMOUNT", discount_value=Decimal("0.00"), credit_bonus=0)

        # Dates validation (valid_until <= valid_from)
        with self.assertRaises(ValidationError):
            CouponCreateRequest(
                code="BAD_DATES",
                discount_type="FREE_CREDITS",
                credit_bonus=10,
                valid_from=self.now + timedelta(days=2),
                valid_until=self.now + timedelta(days=1),
            )

    def test_promotional_banner_url_security_boundaries(self):
        """Test strict rejection of external URLs, protocol-relative slashes, and non-approved paths."""
        base = {
            "title": "Grand Flash Sale",
            "message_en": "50% off on all mocks",
            "starts_at": self.now,
            "ends_at": self.now + timedelta(hours=24),
        }

        # Valid approved internal routes
        valid_routes = [
            "/dashboard",
            "/dashboard?tab=mocks",
            "/exams",
            "/exams/wbcs-prelims",
            "/exams/wbcs-prelims-2026",
            "/exams/wbcs-prelims?year=2026",
            "/profile",
            "/#redeem",
            "/#redeem-holi",
        ]
        for valid_url in valid_routes:
            banner = PromotionalBannerCreateRequest(**base, cta_link=valid_url)
            self.assertEqual(banner.cta_link, valid_url)
            update_req = PromotionalBannerUpdateRequest(cta_link=valid_url)
            self.assertEqual(update_req.cta_link, valid_url)

        # Dangerous, path-traversal, encoded, and unapproved routes
        malicious_routes = [
            "/dashboard/../../admin",
            "/dashboard/%2e%2e/admin",
            "/dashboard/%2E%2E/admin",
            "/dashboard/%252e%252e/admin",
            "/dashboard/%2f%2e%2e%2fadmin",
            "/dashboard/%5c../admin",
            "//evil.com",
            "https://evil.com",
            "http://evil.com",
            "/\\evil.com",
            "/dashboard-malicious",
            "/profile/../../secret",
            "/exams/../../admin",
            "/dashboard\\evil",
            "javascript:alert(1)",
            "/admin/system-secrets",
            "/api/v1/delete-all",
        ]
        for malicious_url in malicious_routes:
            with self.assertRaises(ValidationError, msg=f"Should reject: {malicious_url}"):
                PromotionalBannerCreateRequest(**base, cta_link=malicious_url)
            with self.assertRaises(ValidationError, msg=f"Should reject in update: {malicious_url}"):
                PromotionalBannerUpdateRequest(cta_link=malicious_url)

    # -------------------------------------------------------------------------
    # 2. Coupon Redemption Unit Tests
    # -------------------------------------------------------------------------
    def create_mock_db(self):
        db = AsyncMock()
        db.add = MagicMock()
        db.flush = AsyncMock()
        db.commit = AsyncMock()
        db.refresh = AsyncMock()
        return db

    async def test_redeem_coupon_success(self):
        """Test successful coupon redemption with atomic wallet credit grant."""
        coupon_id = uuid.uuid4()
        coupon = Coupon(
            id=coupon_id,
            code="HOLI10",
            discount_type="FREE_CREDITS",
            credit_bonus=10,
            usage_limit_total=100,
            usage_limit_per_user=1,
            times_used=0,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=5),
            is_active=True,
        )

        mock_wallet_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=10,
            balance_before=20,
            balance_after=30,
            transaction_type="PROMOTIONAL_REWARD",
        )

        db = self.create_mock_db()

        # Step 2: existing redemption check -> None
        # Step 3: lock coupon -> coupon
        # Step 3b: existing check under lock -> None
        # Step 4: user count -> 0
        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),   # 2: pre-lock check
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon)), # 3: lock coupon
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),   # 3b: check under lock
            MagicMock(scalar=MagicMock(return_value=0)),                  # 4: user count
        ]

        class NestedMock:
            async def __aenter__(self):
                return self
            async def __aexit__(self, exc_type, exc_val, exc_tb):
                return False

        db.begin_nested = MagicMock(return_value=NestedMock())

        with patch("app.services.promotion_service.WalletService.grant_promotional_credit", new_callable=AsyncMock) as mock_grant:
            mock_grant.return_value = mock_wallet_tx

            res = await PromotionService.redeem_coupon(
                db,
                user_id=self.user_id,
                code="  holi10  ",
                idempotency_key="idem_u1_1",
            )

            self.assertTrue(res.success)
            self.assertEqual(res.code, "HOLI10")
            self.assertEqual(res.credits_granted, 10)
            self.assertEqual(res.new_balance, 30)
            self.assertEqual(coupon.times_used, 1)
            mock_grant.assert_called_once()
            db.add.assert_called()

    async def test_redeem_coupon_stable_replay(self):
        """Test that replaying with existing (user_id, idempotency_key) returns stored post_redemption_balance."""
        coupon_id = uuid.uuid4()
        existing_redemption = CouponRedemption(
            id=uuid.uuid4(),
            coupon_id=coupon_id,
            user_id=self.user_id,
            credits_granted=10,
            post_redemption_balance=30,  # Original balance after redemption
            idempotency_key="idem_u1_1",
            metadata_json={"code": "HOLI10"},
            created_at=self.now,
        )
        existing_redemption.coupon = Coupon(id=coupon_id, code="HOLI10")

        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_redemption))

        res = await PromotionService.redeem_coupon(
            db,
            user_id=self.user_id,
            code="HOLI10",
            idempotency_key="idem_u1_1",
        )

        self.assertTrue(res.success)
        self.assertEqual(res.credits_granted, 10)
        self.assertEqual(res.new_balance, 30, "Must return stored post_redemption_balance!")
        self.assertIn("replay", res.message.lower())
        db.add.assert_not_called()

    async def test_redeem_coupon_idempotency_collision_different_coupon_rejected(self):
        """Test that reusing an idempotency key for a different coupon is rejected with 400 Bad Request."""
        coupon_id = uuid.uuid4()
        existing_redemption = CouponRedemption(
            id=uuid.uuid4(),
            coupon_id=coupon_id,
            user_id=self.user_id,
            credits_granted=10,
            post_redemption_balance=30,
            idempotency_key="idem_shared",
            metadata_json={"code": "ORIGINAL_CODE"},
            created_at=self.now,
        )
        existing_redemption.coupon = Coupon(id=coupon_id, code="ORIGINAL_CODE")

        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_redemption))

        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(
                db,
                user_id=self.user_id,
                code="DIFFERENT_CODE",
                idempotency_key="idem_shared",
            )

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("collision", ctx.exception.detail.lower())

    async def test_redeem_coupon_expired_rejected(self):
        """Test that an expired coupon is rejected with 400 Bad Request."""
        coupon = Coupon(
            id=uuid.uuid4(),
            code="EXPIRED10",
            discount_type="FREE_CREDITS",
            credit_bonus=10,
            valid_from=self.now - timedelta(days=10),
            valid_until=self.now - timedelta(days=1),
            is_active=True,
        )
        db = self.create_mock_db()
        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),   # pre-lock check
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon)), # lock coupon
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),   # check under lock
        ]

        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(db, self.user_id, "EXPIRED10", "key_1")
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("expired", ctx.exception.detail.lower())

    async def test_redeem_coupon_usage_limits_enforced(self):
        """Test total platform and per-user usage limits."""
        # 1. Total usage limit reached
        coupon_maxed = Coupon(
            id=uuid.uuid4(),
            code="MAXED10",
            discount_type="FREE_CREDITS",
            credit_bonus=10,
            usage_limit_total=5,
            times_used=5,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=1),
            is_active=True,
        )
        db = self.create_mock_db()
        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),         # pre-lock check
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon_maxed)), # lock coupon
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),         # check under lock
        ]
        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(db, self.user_id, "MAXED10", "key_2")
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("total usage limit", ctx.exception.detail.lower())

        # 2. Per-user limit reached
        coupon_avail = Coupon(
            id=uuid.uuid4(),
            code="PERUSER1",
            discount_type="FREE_CREDITS",
            credit_bonus=10,
            usage_limit_total=100,
            usage_limit_per_user=1,
            times_used=10,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=1),
            is_active=True,
        )
        db = self.create_mock_db()
        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),         # pre-lock check
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon_avail)), # lock coupon
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),         # check under lock
            MagicMock(scalar=MagicMock(return_value=1)),                        # user already used 1 time
        ]
        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(db, self.user_id, "PERUSER1", "key_3")
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("maximum allowed times", ctx.exception.detail.lower())


if __name__ == "__main__":
    unittest.main()

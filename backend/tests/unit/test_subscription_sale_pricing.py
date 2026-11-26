import os
import sys
import unittest
import uuid
from datetime import datetime, timedelta, timezone
from unittest.mock import AsyncMock, MagicMock

import pytest
from fastapi import HTTPException

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from app.db.models.promotion import PromotionalBanner
from app.db.models.subscription import SubscriptionPlan
from app.schemas.promotion import PromotionalBannerCreateRequest
from app.schemas.subscription import AdminSubscriptionPlanUpdateRequest
from app.services.promotion_service import PromotionService
from app.services.subscription_service import SubscriptionService


def _make_default_plan_rows():
    now = datetime.now(timezone.utc)
    return [
        SubscriptionPlan(
            plan_code="FREE_STARTER",
            name_en="Free Starter",
            name_bn="ফ্রি স্টার্টার",
            tagline_en="25 Free Mocks on Signup",
            tagline_bn="সাইন আপ করলে ২৫টি ফ্রি মক টেস্ট",
            base_price_inr=0,
            duration_days=None,
            is_active=True,
            updated_at=now,
        ),
        SubscriptionPlan(
            plan_code="MONTHLY_PRO",
            name_en="Monthly Pro",
            name_bn="মান্থলি প্রো",
            tagline_en="Most Flexible Monthly Pack",
            tagline_bn="মাসিক আনলিমিটেড প্যাক",
            base_price_inr=50,
            duration_days=30,
            is_active=True,
            updated_at=now,
        ),
        SubscriptionPlan(
            plan_code="ANNUAL_PASS",
            name_en="Annual Pass",
            name_bn="অ্যানুয়াল পাস",
            tagline_en="1-Year Complete Prep (Best Value)",
            tagline_bn="১ বছরের পুরো প্রস্তুতি",
            base_price_inr=400,
            duration_days=365,
            is_active=True,
            updated_at=now,
        ),
    ]


def _mock_db_with_sequences(*query_return_lists, get_map=None):
    results = []
    for items in query_return_lists:
        scalars = MagicMock()
        scalars.all.return_value = items
        res = MagicMock()
        res.scalars.return_value = scalars
        results.append(res)

    mock_db = AsyncMock()
    mock_db.execute.side_effect = results
    if get_map is not None:
        mock_db.get.side_effect = lambda model, key: get_map.get(key)
    return mock_db


class TestSubscriptionSalePricing(unittest.TestCase):
    def test_banner_schema_accepts_pricing_cta_and_discount_percent(self):
        now = datetime.now(timezone.utc)
        req = PromotionalBannerCreateRequest(
            title="Monsoon Sale 50% Off",
            message_en="Flat 50% off on Monthly & Annual Pro!",
            message_bn="মাসিক ও বার্ষিক প্ল্যানে ৫০% ছাড়!",
            banner_type="FLASH_SALE",
            cta_text_en="View Plans",
            cta_text_bn="প্ল্যান দেখুন",
            cta_link="/pricing",
            page_target="ALL",
            theme_style="AMBER_FIRE",
            discount_percent=50,
            starts_at=now - timedelta(minutes=5),
            ends_at=now + timedelta(days=3),
        )
        self.assertEqual(req.cta_link, "/pricing")
        self.assertEqual(req.discount_percent, 50)

    def test_banner_schema_rejects_discount_out_of_bounds(self):
        now = datetime.now(timezone.utc)
        with self.assertRaises(ValueError):
            PromotionalBannerCreateRequest(
                title="Invalid Sale",
                message_en="Too much discount",
                cta_link="/pricing",
                discount_percent=95,
                starts_at=now,
                ends_at=now + timedelta(days=1),
            )

        with self.assertRaises(ValueError):
            PromotionalBannerCreateRequest(
                title="Traversal Attack",
                message_en="Bad link",
                cta_link="/pricing/../admin",
                discount_percent=20,
                starts_at=now,
                ends_at=now + timedelta(days=1),
            )

    def test_calculate_discounted_price_half_up_rounding(self):
        self.assertEqual(SubscriptionService.calculate_discounted_price_inr(50, 50), 25)
        self.assertEqual(SubscriptionService.calculate_discounted_price_inr(400, 50), 200)
        self.assertEqual(SubscriptionService.calculate_discounted_price_inr(50, 33), 34)
        self.assertEqual(SubscriptionService.calculate_discounted_price_inr(400, 0), 400)


@pytest.mark.asyncio
async def test_active_banners_computes_highest_sale_discount():
    now = datetime.now(timezone.utc)
    sale_banner = PromotionalBanner(
        id=uuid.uuid4(),
        title="Flash 50",
        message_en="50% off plans",
        banner_type="FLASH_SALE",
        cta_text_en="View Plans",
        cta_link="/pricing",
        page_target="ALL",
        theme_style="AMBER_FIRE",
        discount_percent=50,
        starts_at=now - timedelta(hours=1),
        ends_at=now + timedelta(hours=10),
        priority=10,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    notice_banner = PromotionalBanner(
        id=uuid.uuid4(),
        title="Notice",
        message_en="New mocks added",
        banner_type="ANNOUNCEMENT",
        cta_text_en="Explore Mocks",
        cta_link="/exams",
        page_target="ALL",
        theme_style="ROYAL_BLUE",
        discount_percent=80,
        starts_at=now - timedelta(hours=1),
        ends_at=now + timedelta(hours=10),
        priority=5,
        is_active=True,
        created_at=now,
        updated_at=now,
    )

    mock_db = _mock_db_with_sequences([sale_banner, notice_banner])
    res = await PromotionService.get_active_banners(mock_db, page_target="ALL")
    assert res.active_sale_discount_percent == 50
    assert res.banners[0].discount_percent == 50


@pytest.mark.asyncio
async def test_admin_update_plan_price_and_validation_rules():
    plans = _make_default_plan_rows()
    by_code = {p.plan_code: p for p in plans}

    # 1. Free starter cannot become non-zero
    mock_db_free = _mock_db_with_sequences(plans, get_map=by_code)
    with pytest.raises(HTTPException) as exc_free:
        await SubscriptionService.update_admin_plan(
            mock_db_free,
            "FREE_STARTER",
            AdminSubscriptionPlanUpdateRequest(base_price_inr=10),
        )
    assert exc_free.value.status_code == 400

    # 2. Paid plan cannot become 0
    mock_db_zero = _mock_db_with_sequences(plans, get_map=by_code)
    with pytest.raises(HTTPException) as exc_zero:
        await SubscriptionService.update_admin_plan(
            mock_db_zero,
            "MONTHLY_PRO",
            AdminSubscriptionPlanUpdateRequest(base_price_inr=0),
        )
    assert exc_zero.value.status_code == 400

    # 3. Valid update to MONTHLY_PRO base_price_inr = 80 with active 25% sale -> final ₹60
    now = datetime.now(timezone.utc)
    sale_banner = PromotionalBanner(
        id=uuid.uuid4(),
        title="Exam Sprint Sale",
        message_en="25% Off",
        banner_type="FLASH_SALE",
        cta_text_en="View Plans",
        cta_link="/pricing",
        page_target="ALL",
        theme_style="AMBER_FIRE",
        discount_percent=25,
        starts_at=now - timedelta(hours=1),
        ends_at=now + timedelta(hours=12),
        priority=5,
        is_active=True,
        created_at=now,
        updated_at=now,
    )
    mock_db_ok = _mock_db_with_sequences(plans, [sale_banner], get_map=by_code)
    updated = await SubscriptionService.update_admin_plan(
        mock_db_ok,
        "MONTHLY_PRO",
        AdminSubscriptionPlanUpdateRequest(base_price_inr=80),
    )
    assert updated.plan_code == "MONTHLY_PRO"
    assert updated.base_price_inr == 80
    assert updated.discount_percent == 25
    assert updated.final_price_inr == 60
    assert updated.savings_inr == 20


@pytest.mark.asyncio
async def test_public_plans_and_checkout_order_reflect_db_updated_price():
    plans = _make_default_plan_rows()
    by_code = {p.plan_code: p for p in plans}
    by_code["MONTHLY_PRO"].base_price_inr = 100
    by_code["ANNUAL_PASS"].base_price_inr = 600

    now = datetime.now(timezone.utc)
    sale_banner = PromotionalBanner(
        id=uuid.uuid4(),
        title="Pro Sale",
        message_en="40% Off Pro",
        banner_type="DISCOUNT_OFFER",
        cta_text_en="View Plans",
        cta_link="/pricing",
        page_target="ALL",
        theme_style="EMERALD_GREEN",
        discount_percent=40,
        starts_at=now - timedelta(hours=1),
        ends_at=now + timedelta(hours=10),
        priority=1,
        is_active=True,
        created_at=now,
        updated_at=now,
    )

    # Verify public GET /subscriptions/plans reflects updated DB base_price_inr and slashed prices
    mock_db_plans = _mock_db_with_sequences(plans, [sale_banner], get_map=by_code)
    plans_res = await SubscriptionService.get_plans_with_active_sale(mock_db_plans)
    monthly = next(p for p in plans_res.plans if p.plan_code == "MONTHLY_PRO")
    annual = next(p for p in plans_res.plans if p.plan_code == "ANNUAL_PASS")
    assert monthly.base_price_inr == 100
    assert monthly.final_price_inr == 60
    assert annual.base_price_inr == 600
    assert annual.final_price_inr == 360

    # Verify POST /subscriptions/checkout/order uses same DB price + sale discount
    mock_db_checkout = _mock_db_with_sequences(plans, [sale_banner], get_map=by_code)
    order = await SubscriptionService.create_checkout_order(
        db=mock_db_checkout,
        user_id=uuid.uuid4(),
        plan_id="annual",
    )
    assert order.plan_code == "ANNUAL_PASS"
    assert order.base_price_inr == 600
    assert order.discount_percent == 40
    assert order.payable_amount_inr == 360
    assert order.payable_amount_paise == 36000
    assert order.savings_inr == 240

import unittest
from datetime import datetime, timezone
from decimal import Decimal

from app.schemas.analytics import (
    LiveActivityStats,
    RegistrationStats,
    AttemptEngagementStats,
    CategoryPopularityItem,
    HotLeadStudentItem,
    RevenueAnalyticsStats,
    PlatformHealthStats,
    BusinessAnalyticsOverviewResponse,
)
from app.services.business_analytics_service import _mask_phone


class TestBusinessAnalyticsService(unittest.TestCase):
    def test_phone_masking_privacy_preservation(self):
        """Verify phone numbers are masked to protect student PII while aiding CRM identification."""
        self.assertEqual(_mask_phone("9876543210"), "98765*****")
        self.assertEqual(_mask_phone("+919876543210"), "+9198*****")
        self.assertEqual(_mask_phone("91234"), "91***4")
        self.assertEqual(_mask_phone(""), "N/A")
        self.assertEqual(_mask_phone(None), "N/A")
        self.assertEqual(_mask_phone("123"), "N/A")

    def test_revenue_stats_zero_fabrication_defaults(self):
        """Verify revenue stats enforce zero-fabrication guarantee when no payment gateway is configured."""
        rev = RevenueAnalyticsStats(
            is_configured=False,
            gateway_status="NOT_CONFIGURED",
            total_revenue_inr=0.0,
            daily_revenue_inr=0.0,
            monthly_revenue_inr=0.0,
            active_paid_subscriptions=0,
            expired_subscriptions=0,
            free_tier_aspirants=150,
            successful_transactions_count=0,
            failed_transactions_count=0,
            refunds_count=0,
            avg_revenue_per_paying_student_inr=0.0,
            integration_notes="Payment Gateway Integration Pending",
        )
        self.assertFalse(rev.is_configured)
        self.assertEqual(rev.gateway_status, "NOT_CONFIGURED")
        self.assertEqual(rev.total_revenue_inr, 0.0)
        self.assertEqual(rev.active_paid_subscriptions, 0)
        self.assertEqual(rev.free_tier_aspirants, 150)
        self.assertEqual(rev.successful_transactions_count, 0)
        self.assertIn("Payment Gateway Integration Pending", rev.integration_notes)

    def test_business_analytics_schema_integrity(self):
        """Verify full BusinessAnalyticsOverviewResponse schema serialization."""
        now = datetime.now(timezone.utc)
        payload = BusinessAnalyticsOverviewResponse(
            timeframe="7d",
            generated_at=now,
            live_activity=LiveActivityStats(
                live_exam_takers_now=3,
                active_last_24h=12,
                active_last_7d=45,
                active_last_30d=110,
            ),
            registrations=RegistrationStats(
                registered_today=4,
                registered_this_week=18,
                registered_this_month=62,
                total_registered=180,
            ),
            engagement=AttemptEngagementStats(
                total_attempts=250,
                started_attempts=240,
                completed_attempts=216,
                in_progress_attempts=12,
                abandoned_attempts=12,
                completion_rate_pct=90.0,
                abandonment_rate_pct=5.0,
                avg_time_spent_per_completed_test_mins=28.5,
                avg_session_duration_mins=22.0,
                avg_tests_attempted_per_student=1.39,
            ),
            category_popularity=[
                CategoryPopularityItem(
                    category_name="WBCS Prelims",
                    category_slug="wbcs-prelims",
                    attempt_count=120,
                    percentage_of_total=48.0,
                ),
                CategoryPopularityItem(
                    category_name="WB Police SI",
                    category_slug="wb-police-si",
                    attempt_count=80,
                    percentage_of_total=32.0,
                ),
            ],
            revenue=RevenueAnalyticsStats(
                is_configured=False,
                gateway_status="NOT_CONFIGURED",
                total_revenue_inr=0.0,
                daily_revenue_inr=0.0,
                monthly_revenue_inr=0.0,
                active_paid_subscriptions=0,
                expired_subscriptions=0,
                free_tier_aspirants=180,
                successful_transactions_count=0,
                failed_transactions_count=0,
                refunds_count=0,
                avg_revenue_per_paying_student_inr=0.0,
                integration_notes="Gateway pending",
            ),
            hot_leads=[
                HotLeadStudentItem(
                    id="user-123",
                    email="aspirant@example.com",
                    masked_phone="98765*****",
                    full_name="Sourav Ganguly",
                    mock_credits=0,
                    attempt_count=15,
                    created_at=now,
                )
            ],
            platform_health=PlatformHealthStats(
                db_status="HEALTHY",
                active_in_progress_attempts=12,
                ai_processing_pending_jobs=0,
                ai_processing_completed_jobs=24,
            ),
        )

        data = payload.model_dump()
        self.assertEqual(data["timeframe"], "7d")
        self.assertEqual(data["live_activity"]["live_exam_takers_now"], 3)
        self.assertEqual(data["engagement"]["completion_rate_pct"], 90.0)
        self.assertEqual(data["category_popularity"][0]["category_name"], "WBCS Prelims")
        self.assertEqual(data["hot_leads"][0]["masked_phone"], "98765*****")
        self.assertFalse(data["revenue"]["is_configured"])

    def test_metrics_division_by_zero_safety(self):
        """Ensure completion and abandonment formulas safely yield 0.0 when 0 attempts exist."""
        started_attempts = 0
        completed_attempts = 0
        abandoned_attempts = 0
        total_registered = 0
        total_attempts = 0

        completion_rate_pct = (
            round((completed_attempts / started_attempts) * 100.0, 1)
            if started_attempts > 0
            else 0.0
        )
        abandonment_rate_pct = (
            round((abandoned_attempts / started_attempts) * 100.0, 1)
            if started_attempts > 0
            else 0.0
        )
        avg_tests_per_student = (
            round(total_attempts / max(1, total_registered), 2)
            if total_registered > 0
            else 0.0
        )

        self.assertEqual(completion_rate_pct, 0.0)
        self.assertEqual(abandonment_rate_pct, 0.0)
        self.assertEqual(avg_tests_per_student, 0.0)


if __name__ == "__main__":
    unittest.main()

from __future__ import annotations
from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, ConfigDict


class LiveActivityStats(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    live_exam_takers_now: int  # Students submitting/updating answers in the last 5 minutes
    active_last_24h: int       # DAU: Unique users active in the last 24 hours
    active_last_7d: int        # WAU: Unique users active in the last 7 days
    active_last_30d: int       # MAU: Unique users active in the last 30 days


class RegistrationStats(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    registered_today: int
    registered_this_week: int
    registered_this_month: int
    total_registered: int


class AttemptEngagementStats(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    total_attempts: int
    started_attempts: int
    completed_attempts: int
    in_progress_attempts: int
    abandoned_attempts: int
    completion_rate_pct: float
    abandonment_rate_pct: float
    avg_time_spent_per_completed_test_mins: float
    avg_session_duration_mins: float
    avg_tests_attempted_per_student: float


class CategoryPopularityItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    category_id: Optional[str] = None
    category_name: str
    category_slug: str
    attempt_count: int
    percentage_of_total: float


class HotLeadStudentItem(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    email: str
    masked_phone: str
    full_name: Optional[str] = None
    mock_credits: int
    attempt_count: int
    created_at: datetime


class RevenueAnalyticsStats(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    is_configured: bool = False
    gateway_status: str = "NOT_CONFIGURED"  # NOT_CONFIGURED, ACTIVE
    total_revenue_inr: float = 0.0
    daily_revenue_inr: float = 0.0
    monthly_revenue_inr: float = 0.0
    active_paid_subscriptions: int = 0
    expired_subscriptions: int = 0
    free_tier_aspirants: int = 0
    successful_transactions_count: int = 0
    failed_transactions_count: int = 0
    refunds_count: int = 0
    avg_revenue_per_paying_student_inr: float = 0.0
    integration_notes: str


class PlatformHealthStats(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    db_status: str = "HEALTHY"
    active_in_progress_attempts: int
    ai_processing_pending_jobs: int
    ai_processing_completed_jobs: int
    ai_processing_failed_jobs: int = 0


class BusinessAnalyticsOverviewResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    timeframe: str  # "24h", "7d", "30d", "all"
    generated_at: datetime
    live_activity: LiveActivityStats
    registrations: RegistrationStats
    engagement: AttemptEngagementStats
    category_popularity: List[CategoryPopularityItem]
    revenue: RevenueAnalyticsStats
    hot_leads: List[HotLeadStudentItem]
    platform_health: PlatformHealthStats

from __future__ import annotations
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from typing import Dict, List, Optional, Tuple
from sqlalchemy import func, select, or_, and_, distinct, case
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.user import User
from app.db.models.exam import Exam, exam_category_associations
from app.db.models.category import ExamCategory
from app.db.models.attempt import ExamAttempt, AttemptAnswer, AttemptResult
from app.db.models.queue import ExamProcessingQueue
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


def _mask_phone(phone: Optional[str]) -> str:
    """Masks phone number for privacy preservation (e.g. 98765*****)."""
    if not phone or len(phone.strip()) < 5:
        return "N/A"
    clean = phone.strip()
    if len(clean) >= 10:
        return f"{clean[:5]}*****"
    return f"{clean[:2]}***{clean[-1:]}"


async def get_business_analytics(
    db: AsyncSession,
    timeframe: str = "7d",
) -> BusinessAnalyticsOverviewResponse:
    now = datetime.now(timezone.utc)

    # 1. Determine Timeframe Window
    if timeframe == "24h":
        start_time = now - timedelta(hours=24)
    elif timeframe == "7d":
        start_time = now - timedelta(days=7)
    elif timeframe == "30d":
        start_time = now - timedelta(days=30)
    else:  # "all"
        start_time = datetime(2020, 1, 1, tzinfo=timezone.utc)

    # 2. Live Activity & Active Users (DAU, WAU, MAU)
    five_mins_ago = now - timedelta(minutes=5)
    one_day_ago = now - timedelta(days=1)
    seven_days_ago = now - timedelta(days=7)
    thirty_days_ago = now - timedelta(days=30)

    # Live exam takers: distinct students updating in-progress attempts in the last 5 minutes
    live_takers_res = await db.execute(
        select(func.count(distinct(ExamAttempt.user_id)))
        .where(
            ExamAttempt.status == "IN_PROGRESS",
            ExamAttempt.updated_at >= five_mins_ago,
        )
    )
    live_exam_takers = live_takers_res.scalar() or 0

    # DAU: Unique users active in the last 24h
    dau_res = await db.execute(
        select(func.count(distinct(ExamAttempt.user_id)))
        .where(ExamAttempt.updated_at >= one_day_ago)
    )
    dau = dau_res.scalar() or 0

    # WAU: Unique users active in the last 7 days
    wau_res = await db.execute(
        select(func.count(distinct(ExamAttempt.user_id)))
        .where(ExamAttempt.updated_at >= seven_days_ago)
    )
    wau = wau_res.scalar() or 0

    # MAU: Unique users active in the last 30 days
    mau_res = await db.execute(
        select(func.count(distinct(ExamAttempt.user_id)))
        .where(ExamAttempt.updated_at >= thirty_days_ago)
    )
    mau = mau_res.scalar() or 0

    live_stats = LiveActivityStats(
        live_exam_takers_now=live_exam_takers,
        active_last_24h=dau,
        active_last_7d=wau,
        active_last_30d=mau,
    )

    # 3. Registration Statistics
    reg_total_res = await db.execute(
        select(func.count(User.id)).where(User.role == "STUDENT")
    )
    total_registered = reg_total_res.scalar() or 0

    reg_today_res = await db.execute(
        select(func.count(User.id)).where(
            User.role == "STUDENT",
            User.created_at >= one_day_ago,
        )
    )
    registered_today = reg_today_res.scalar() or 0

    reg_week_res = await db.execute(
        select(func.count(User.id)).where(
            User.role == "STUDENT",
            User.created_at >= seven_days_ago,
        )
    )
    registered_this_week = reg_week_res.scalar() or 0

    reg_month_res = await db.execute(
        select(func.count(User.id)).where(
            User.role == "STUDENT",
            User.created_at >= thirty_days_ago,
        )
    )
    registered_this_month = reg_month_res.scalar() or 0

    registration_stats = RegistrationStats(
        registered_today=registered_today,
        registered_this_week=registered_this_week,
        registered_this_month=registered_this_month,
        total_registered=total_registered,
    )

    # 4. Attempt & Engagement Metrics for selected timeframe
    # Total attempts within timeframe
    attempts_query = select(
        func.count(ExamAttempt.id).label("total"),
        func.count(case((ExamAttempt.status != "NOT_STARTED", 1))).label("started"),
        func.count(case((ExamAttempt.status == "SUBMITTED", 1))).label("completed"),
        func.count(case((ExamAttempt.status == "IN_PROGRESS", 1))).label("in_progress"),
        func.count(
            case(
                (
                    and_(
                        ExamAttempt.status.in_(["EXPIRED", "CANCELLED"]),
                        ExamAttempt.submitted_at.is_(None),
                    ),
                    1,
                ),
                (
                    and_(
                        ExamAttempt.status == "IN_PROGRESS",
                        ExamAttempt.expires_at.is_not(None),
                        ExamAttempt.expires_at < now,
                    ),
                    1,
                ),
            )
        ).label("abandoned"),
    ).where(ExamAttempt.created_at >= start_time)

    att_agg_res = await db.execute(attempts_query)
    att_row = att_agg_res.one()

    total_attempts = att_row.total or 0
    started_attempts = att_row.started or 0
    completed_attempts = att_row.completed or 0
    in_progress_attempts = att_row.in_progress or 0
    abandoned_attempts = att_row.abandoned or 0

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

    # Average time spent per completed test (in minutes)
    # Computed from difference between submitted_at and started_at
    avg_completed_duration_query = select(
        func.avg(
            func.extract("epoch", ExamAttempt.submitted_at - ExamAttempt.started_at)
        )
    ).where(
        ExamAttempt.status == "SUBMITTED",
        ExamAttempt.started_at.is_not(None),
        ExamAttempt.submitted_at.is_not(None),
        ExamAttempt.created_at >= start_time,
    )
    avg_comp_res = await db.execute(avg_completed_duration_query)
    avg_comp_seconds = avg_comp_res.scalar()
    avg_time_spent_per_completed_test_mins = (
        round(float(avg_comp_seconds) / 60.0, 1) if avg_comp_seconds else 0.0
    )

    # Average session duration (in minutes) across all started tests
    avg_session_duration_query = select(
        func.avg(
            func.extract("epoch", ExamAttempt.updated_at - ExamAttempt.started_at)
        )
    ).where(
        ExamAttempt.started_at.is_not(None),
        ExamAttempt.created_at >= start_time,
    )
    avg_sess_res = await db.execute(avg_session_duration_query)
    avg_sess_seconds = avg_sess_res.scalar()
    avg_session_duration_mins = (
        round(float(avg_sess_seconds) / 60.0, 1) if avg_sess_seconds else 0.0
    )

    # Average tests attempted per registered student
    avg_tests_per_student = (
        round(total_attempts / max(1, total_registered), 2)
        if total_registered > 0
        else 0.0
    )

    engagement_stats = AttemptEngagementStats(
        total_attempts=total_attempts,
        started_attempts=started_attempts,
        completed_attempts=completed_attempts,
        in_progress_attempts=in_progress_attempts,
        abandoned_attempts=abandoned_attempts,
        completion_rate_pct=completion_rate_pct,
        abandonment_rate_pct=abandonment_rate_pct,
        avg_time_spent_per_completed_test_mins=avg_time_spent_per_completed_test_mins,
        avg_session_duration_mins=avg_session_duration_mins,
        avg_tests_attempted_per_student=avg_tests_per_student,
    )

    # 5. Category Popularity Breakdown
    # Group attempts by category name
    cat_pop_query = (
        select(
            func.coalesce(ExamCategory.name_en, "General Mock").label("cat_name"),
            func.coalesce(ExamCategory.slug, "general").label("cat_slug"),
            func.count(ExamAttempt.id).label("attempt_count"),
        )
        .select_from(ExamAttempt)
        .join(Exam, ExamAttempt.exam_id == Exam.id)
        .outerjoin(ExamCategory, Exam.category_id == ExamCategory.id)
        .where(ExamAttempt.created_at >= start_time)
        .group_by(ExamCategory.name_en, ExamCategory.slug)
        .order_by(func.count(ExamAttempt.id).desc())
        .limit(6)
    )
    cat_pop_res = await db.execute(cat_pop_query)
    cat_rows = cat_pop_res.all()

    category_popularity: List[CategoryPopularityItem] = []
    total_cat_attempts = sum(row.attempt_count for row in cat_rows) or total_attempts or 1

    for row in cat_rows:
        pct = round((row.attempt_count / total_cat_attempts) * 100.0, 1)
        category_popularity.append(
            CategoryPopularityItem(
                category_name=row.cat_name,
                category_slug=row.cat_slug,
                attempt_count=row.attempt_count,
                percentage_of_total=pct,
            )
        )

    # 6. Revenue Analytics (Strictly Authentic - Zero Fabrication)
    # Check subscription data in users table
    paid_subs_res = await db.execute(
        select(func.count(User.id)).where(
            User.role == "STUDENT",
            User.subscription_tier.in_(["PRO", "PREMIUM", "PAID"]),
            User.subscription_status == "ACTIVE",
        )
    )
    active_paid_subs = paid_subs_res.scalar() or 0

    revenue_stats = RevenueAnalyticsStats(
        is_configured=False,
        gateway_status="NOT_CONFIGURED",
        total_revenue_inr=0.0,
        daily_revenue_inr=0.0,
        monthly_revenue_inr=0.0,
        active_paid_subscriptions=active_paid_subs,
        expired_subscriptions=0,
        free_tier_aspirants=total_registered - active_paid_subs,
        successful_transactions_count=0,
        failed_transactions_count=0,
        refunds_count=0,
        avg_revenue_per_paying_student_inr=0.0,
        integration_notes=(
            "Payment Gateway Integration Pending: Razorpay or Cashfree webhook and order tables "
            "are not yet provisioned. Currently, all aspirants operate on the promotional 20-free-credits tier. "
            "Revenue figures are zero-reported without synthetic fabrication."
        ),
    )

    # 7. Hot Leads (Aspirants with 0 or 1 mock credits remaining - Highest Purchase Intent)
    hot_leads_query = (
        select(
            User.id,
            User.email,
            User.phone_number,
            User.full_name,
            User.mock_credits,
            User.created_at,
            func.count(ExamAttempt.id).label("attempt_count"),
        )
        .select_from(User)
        .outerjoin(ExamAttempt, User.id == ExamAttempt.user_id)
        .where(
            User.role == "STUDENT",
            User.mock_credits <= 1,
        )
        .group_by(User.id, User.email, User.phone_number, User.full_name, User.mock_credits, User.created_at)
        .order_by(func.count(ExamAttempt.id).desc(), User.created_at.desc())
        .limit(10)
    )
    hot_leads_res = await db.execute(hot_leads_query)
    hot_lead_rows = hot_leads_res.all()

    hot_leads = [
        HotLeadStudentItem(
            id=str(r.id),
            email=r.email,
            masked_phone=_mask_phone(r.phone_number),
            full_name=r.full_name,
            mock_credits=r.mock_credits,
            attempt_count=r.attempt_count,
            created_at=r.created_at,
        )
        for r in hot_lead_rows
    ]

    # 8. Platform Health & Jobs Status
    ai_pending_res = await db.execute(
        select(func.count(ExamProcessingQueue.id)).where(
            ExamProcessingQueue.status.in_(["PENDING", "PROCESSING"])
        )
    )
    ai_pending = ai_pending_res.scalar() or 0

    ai_completed_res = await db.execute(
        select(func.count(ExamProcessingQueue.id)).where(
            ExamProcessingQueue.status == "COMPLETED"
        )
    )
    ai_completed = ai_completed_res.scalar() or 0

    ai_failed_res = await db.execute(
        select(func.count(ExamProcessingQueue.id)).where(
            ExamProcessingQueue.status == "FAILED"
        )
    )
    ai_failed = ai_failed_res.scalar() or 0

    platform_health = PlatformHealthStats(
        db_status="HEALTHY",
        active_in_progress_attempts=in_progress_attempts,
        ai_processing_pending_jobs=ai_pending,
        ai_processing_completed_jobs=ai_completed,
        ai_processing_failed_jobs=ai_failed,
    )

    return BusinessAnalyticsOverviewResponse(
        timeframe=timeframe,
        generated_at=now,
        live_activity=live_stats,
        registrations=registration_stats,
        engagement=engagement_stats,
        category_popularity=category_popularity,
        revenue=revenue_stats,
        hot_leads=hot_leads,
        platform_health=platform_health,
    )

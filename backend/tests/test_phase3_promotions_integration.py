import asyncio
import os
import sys
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from fastapi import HTTPException

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings
from app.db.models.promotion import Coupon, CouponRedemption, PromotionalBanner, WalletTransaction
from app.db.models.user import User
from app.schemas.promotion import (
    CouponCreateRequest,
    CouponUpdateRequest,
    PromotionalBannerCreateRequest,
    PromotionalBannerUpdateRequest,
)
from app.services.promotion_service import PromotionService
from app.services.wallet_service import WalletService


async def run_phase3_integration_suite():
    print("\n==================================================================")
    print("STARTING PHASE 3 PROMOTIONS & COUPON ENGINE INTEGRATION TEST SUITE")
    print("==================================================================")

    raw_url = settings.DATABASE_URL
    if raw_url.startswith("postgres://"):
        raw_url = raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
        raw_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    connect_args = {"ssl": "require", "statement_cache_size": 0}
    engine = create_async_engine(raw_url, connect_args=connect_args)

    test_schema = f"promo_iso_{uuid.uuid4().hex[:8]}"

    schema_connect_args = {
        "ssl": "require",
        "statement_cache_size": 0,
        "server_settings": {"search_path": test_schema},
    }
    iso_engine = create_async_engine(raw_url, connect_args=schema_connect_args)
    async_session = async_sessionmaker(iso_engine, class_=AsyncSession, expire_on_commit=False)

    try:
        # Step 1: Create isolated disposable schema and all 5 tables
        print(f"\n1. Creating disposable schema: {test_schema}")
        async with engine.begin() as conn:
            await conn.execute(sa.text(f"CREATE SCHEMA {test_schema};"))
            await conn.execute(sa.text(f"SET search_path TO {test_schema};"))

            # Create users table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.users (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    email VARCHAR(255) NOT NULL UNIQUE,
                    phone_number VARCHAR(32),
                    hashed_password VARCHAR(255),
                    full_name VARCHAR(128),
                    role VARCHAR(32) DEFAULT 'STUDENT',
                    preferred_language VARCHAR(8) DEFAULT 'en',
                    subscription_tier VARCHAR(32) DEFAULT 'FREE',
                    batch_name VARCHAR(128) DEFAULT 'General 2025 Aspirant Batch',
                    subscription_status VARCHAR(32) DEFAULT 'ACTIVE',
                    mock_credits INTEGER NOT NULL DEFAULT 0,
                    last_login_at TIMESTAMPTZ,
                    is_active BOOLEAN NOT NULL DEFAULT TRUE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
            """))

            # Create wallet_transactions table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.wallet_transactions (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    user_id UUID NOT NULL REFERENCES {test_schema}.users(id) ON DELETE RESTRICT,
                    amount INTEGER NOT NULL,
                    balance_before INTEGER NOT NULL,
                    balance_after INTEGER NOT NULL,
                    transaction_type VARCHAR(32) NOT NULL,
                    reference_id VARCHAR(128),
                    idempotency_key VARCHAR(128),
                    description TEXT NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    CONSTRAINT ck_wallet_balance_math CHECK (balance_after = balance_before + amount),
                    CONSTRAINT ck_wallet_non_negative CHECK (balance_after >= 0),
                    CONSTRAINT ck_wallet_transaction_type CHECK (
                        transaction_type IN ('OPENING_BALANCE', 'SIGNUP_PROMOTION', 'MOCK_ATTEMPT_DEDUCTION', 'PROMOTIONAL_REWARD', 'ADMIN_ADJUSTMENT', 'PURCHASE', 'REFUND')
                    )
                );
            """))
            await conn.execute(sa.text(f"CREATE UNIQUE INDEX ix_wallet_transactions_idempotency_key ON {test_schema}.wallet_transactions (idempotency_key);"))
            await conn.execute(sa.text(f"CREATE INDEX ix_wallet_user_created ON {test_schema}.wallet_transactions (user_id, created_at);"))
            await conn.execute(sa.text(f"CREATE UNIQUE INDEX uq_wallet_one_opening_balance_per_user ON {test_schema}.wallet_transactions (user_id) WHERE transaction_type = 'OPENING_BALANCE';"))
            await conn.execute(sa.text(f"CREATE UNIQUE INDEX uq_wallet_attempt_deduction ON {test_schema}.wallet_transactions (reference_id) WHERE transaction_type = 'MOCK_ATTEMPT_DEDUCTION';"))

            # Create coupons table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.coupons (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    code VARCHAR(32) NOT NULL UNIQUE,
                    description TEXT,
                    discount_type VARCHAR(20) NOT NULL,
                    discount_value NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
                    credit_bonus INTEGER NOT NULL DEFAULT 0,
                    min_order_amount NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
                    max_discount_amount NUMERIC(10, 2),
                    usage_limit_total INTEGER,
                    usage_limit_per_user INTEGER NOT NULL DEFAULT 1,
                    times_used INTEGER NOT NULL DEFAULT 0,
                    valid_from TIMESTAMPTZ NOT NULL,
                    valid_until TIMESTAMPTZ NOT NULL,
                    is_active BOOLEAN NOT NULL DEFAULT TRUE,
                    created_by_id UUID REFERENCES {test_schema}.users(id) ON DELETE SET NULL,
                    updated_by_id UUID REFERENCES {test_schema}.users(id) ON DELETE SET NULL,
                    disabled_by_id UUID REFERENCES {test_schema}.users(id) ON DELETE SET NULL,
                    disabled_at TIMESTAMPTZ,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    CONSTRAINT ck_coupons_code_format CHECK (code ~ '^[A-Z0-9_-]{{3,32}}$'),
                    CONSTRAINT ck_coupons_discount_type CHECK (discount_type IN ('FREE_CREDITS', 'PERCENTAGE', 'FIXED_AMOUNT')),
                    CONSTRAINT ck_coupons_valid_dates CHECK (valid_until > valid_from),
                    CONSTRAINT ck_coupons_limits CHECK ((usage_limit_total IS NULL OR usage_limit_total > 0) AND usage_limit_per_user > 0),
                    CONSTRAINT ck_coupons_min_order CHECK (min_order_amount >= 0),
                    CONSTRAINT ck_coupons_type_specific_rules CHECK (
                        (discount_type = 'FREE_CREDITS' AND credit_bonus > 0 AND discount_value = 0 AND max_discount_amount IS NULL)
                        OR
                        (discount_type = 'PERCENTAGE' AND discount_value > 0 AND discount_value <= 100 AND credit_bonus = 0)
                        OR
                        (discount_type = 'FIXED_AMOUNT' AND discount_value > 0 AND credit_bonus = 0)
                    )
                );
            """))
            await conn.execute(sa.text(f"CREATE UNIQUE INDEX ix_coupons_code_upper ON {test_schema}.coupons (UPPER(code));"))

            # Create coupon_redemptions table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.coupon_redemptions (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    coupon_id UUID NOT NULL REFERENCES {test_schema}.coupons(id) ON DELETE RESTRICT,
                    user_id UUID NOT NULL REFERENCES {test_schema}.users(id) ON DELETE RESTRICT,
                    discount_applied NUMERIC(10, 2) NOT NULL DEFAULT 0.00,
                    credits_granted INTEGER NOT NULL DEFAULT 0,
                    post_redemption_balance INTEGER NOT NULL,
                    idempotency_key VARCHAR(128) NOT NULL,
                    metadata_json JSONB NOT NULL DEFAULT '{{}}',
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    CONSTRAINT uq_coupon_redemptions_user_idempotency UNIQUE (user_id, idempotency_key)
                );
            """))
            await conn.execute(sa.text(f"CREATE INDEX ix_redemptions_coupon_user ON {test_schema}.coupon_redemptions (coupon_id, user_id);"))

            # Create promotional_banners table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.promotional_banners (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    title VARCHAR(128) NOT NULL,
                    message_en VARCHAR(255) NOT NULL,
                    message_bn VARCHAR(255),
                    coupon_id UUID REFERENCES {test_schema}.coupons(id) ON DELETE SET NULL,
                    coupon_code VARCHAR(32),
                    banner_type VARCHAR(32) NOT NULL DEFAULT 'FLASH_SALE',
                    cta_text_en VARCHAR(64) NOT NULL DEFAULT 'Get Offer',
                    cta_text_bn VARCHAR(64),
                    cta_link VARCHAR(255) NOT NULL DEFAULT '/profile',
                    page_target VARCHAR(32) NOT NULL DEFAULT 'ALL',
                    theme_style VARCHAR(32) NOT NULL DEFAULT 'AMBER_FIRE',
                    discount_percent INTEGER NOT NULL DEFAULT 0,
                    starts_at TIMESTAMPTZ NOT NULL,
                    ends_at TIMESTAMPTZ NOT NULL,
                    priority INTEGER NOT NULL DEFAULT 0,
                    is_active BOOLEAN NOT NULL DEFAULT TRUE,
                    created_by_id UUID REFERENCES {test_schema}.users(id) ON DELETE SET NULL,
                    updated_by_id UUID REFERENCES {test_schema}.users(id) ON DELETE SET NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    CONSTRAINT ck_banners_type CHECK (banner_type IN ('FLASH_SALE', 'DISCOUNT_OFFER', 'ANNOUNCEMENT', 'EXAM_ALERT')),
                    CONSTRAINT ck_banners_valid_dates CHECK (ends_at > starts_at),
                    CONSTRAINT ck_banners_priority CHECK (priority >= 0),
                    CONSTRAINT ck_banners_page_target CHECK (page_target IN ('ALL', 'DASHBOARD', 'EXAM_CATALOG')),
                    CONSTRAINT ck_banners_exact_internal_route CHECK (
                        cta_link ~ '^/(dashboard|exams|profile)([/\\?#][^\\\\:]*)?$'
                        OR cta_link = '/dashboard'
                        OR cta_link = '/exams'
                        OR cta_link = '/profile'
                        OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
                    )
                );
            """))
            await conn.execute(sa.text(f"CREATE INDEX ix_banners_active_dates_priority ON {test_schema}.promotional_banners (is_active, starts_at, ends_at, priority);"))
            print("   ✓ Isolated tables and indexes created successfully")

        now = datetime.now(timezone.utc)
        admin_id = uuid.uuid4()
        user1_id = uuid.uuid4()
        user2_id = uuid.uuid4()
        user3_id = uuid.uuid4()

        # Seed Users
        async with async_session() as db:
            db.add_all([
                User(id=admin_id, email="admin@test.com", role="ADMIN", mock_credits=0),
                User(id=user1_id, email="student1@test.com", role="STUDENT", mock_credits=25),
                User(id=user2_id, email="student2@test.com", role="STUDENT", mock_credits=25),
                User(id=user3_id, email="student3@test.com", role="STUDENT", mock_credits=25),
            ])
            await db.commit()
            print("   ✓ Test users created with starting 25 mock credits")

        # Step 2: Admin creates coupons
        print("\n2. Testing Admin Coupon Creation...")
        async with async_session() as db:
            c1_req = CouponCreateRequest(
                code="FESTIVAL10",
                description="Holi Festival 10 Bonus Credits",
                discount_type="FREE_CREDITS",
                credit_bonus=10,
                usage_limit_total=2,  # Max 2 redemptions across platform
                usage_limit_per_user=1,
                valid_from=now - timedelta(hours=1),
                valid_until=now + timedelta(days=7),
            )
            c1 = await PromotionService.create_coupon(db, c1_req, admin_id=admin_id)

            c_exp_req = CouponCreateRequest(
                code="EXPIRED_CODE",
                description="Past coupon",
                discount_type="FREE_CREDITS",
                credit_bonus=15,
                usage_limit_total=10,
                usage_limit_per_user=1,
                valid_from=now - timedelta(days=10),
                valid_until=now - timedelta(days=2),
            )
            c_exp = await PromotionService.create_coupon(db, c_exp_req, admin_id=admin_id)

            c_pct_req = CouponCreateRequest(
                code="PERCENT50",
                description="50% off monetary purchases",
                discount_type="PERCENTAGE",
                discount_value=Decimal("50.00"),
                credit_bonus=0,
                usage_limit_total=100,
                usage_limit_per_user=1,
                valid_from=now - timedelta(hours=1),
                valid_until=now + timedelta(days=7),
            )
            c_pct = await PromotionService.create_coupon(db, c_pct_req, admin_id=admin_id)
            await db.commit()
            print(f"   ✓ Created coupons: {c1.code} (bonus=10), {c_exp.code} (expired), {c_pct.code} (percentage)")

        # Step 3: User 1 redeems FESTIVAL10
        print("\n3. Testing Atomic Coupon Redemption for User 1...")
        async with async_session() as db:
            redeem_res = await PromotionService.redeem_coupon(
                db,
                user_id=user1_id,
                code="festival10",  # Test case-insensitivity
                idempotency_key="u1_idem_key_001",
            )
            await db.commit()

            assert redeem_res.success is True
            assert redeem_res.code == "FESTIVAL10"
            assert redeem_res.credits_granted == 10
            assert redeem_res.new_balance == 35
            bal1 = await WalletService.get_user_balance(db, user1_id)
            assert bal1 == 35, f"User 1 balance must be 35, got {bal1}"
            print(f"   ✓ User 1 successfully redeemed FESTIVAL10: balance 25 -> {bal1}")

        # Step 4: User 1 spends credits, then replays original redemption
        print("\n4. Testing Stable Replay with Stored Post-Redemption Balance...")
        attempt_id = uuid.uuid4()
        async with async_session() as db:
            # Spend 1 credit
            await WalletService.consume_attempt_credit(db, user1_id, attempt_id)
            await db.commit()
            bal_after_spend = await WalletService.get_user_balance(db, user1_id)
            assert bal_after_spend == 34
            print(f"   ✓ User 1 took an exam attempt: balance 35 -> {bal_after_spend}")

            # Replay original redemption request
            replay_res = await PromotionService.redeem_coupon(
                db,
                user_id=user1_id,
                code="FESTIVAL10",
                idempotency_key="u1_idem_key_001",
            )
            await db.commit()

            assert replay_res.success is True
            # STABLE REPLAY ASSERTION: new_balance must be 35 (the stored post_redemption_balance), NOT 34!
            assert replay_res.new_balance == 35, f"Replay MUST return stored post_redemption_balance (35)! Got {replay_res.new_balance}"
            assert replay_res.credits_granted == 10
            assert "replay" in replay_res.message.lower()

            # Live balance must still remain 34 (0 extra credits granted)
            bal_check = await WalletService.get_user_balance(db, user1_id)
            assert bal_check == 34, f"Live balance must remain 34! Got {bal_check}"
            print("   ✓ Stable replay verified: returned stored post_redemption_balance (35), live balance untouched at 34")

        # Step 5: User 1 attempts second redemption with new idempotency key
        print("\n5. Testing Per-User Usage Limit Enforcement...")
        async with async_session() as db:
            try:
                await PromotionService.redeem_coupon(
                    db,
                    user_id=user1_id,
                    code="FESTIVAL10",
                    idempotency_key="u1_idem_key_002",
                )
                assert False, "Should have failed due to usage_limit_per_user!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "maximum allowed times" in e.detail.lower()
                print("   ✓ User 1 second redemption correctly rejected with 400 Bad Request")

        # Step 6: User 2 redeems FESTIVAL10 (reaching total usage limit = 2)
        print("\n6. Testing Platform Total Usage Limit...")
        async with async_session() as db:
            u2_res = await PromotionService.redeem_coupon(
                db,
                user_id=user2_id,
                code="FESTIVAL10",
                idempotency_key="u2_idem_key_001",
            )
            await db.commit()
            assert u2_res.success is True
            bal2 = await WalletService.get_user_balance(db, user2_id)
            assert bal2 == 35
            print(f"   ✓ User 2 redeemed coupon: balance 25 -> {bal2} (Platform total usage now 2/2)")

            # User 3 attempts to redeem FESTIVAL10 -> should be rejected because times_used == 2 == usage_limit_total
            try:
                await PromotionService.redeem_coupon(
                    db,
                    user_id=user3_id,
                    code="FESTIVAL10",
                    idempotency_key="u3_idem_key_001",
                )
                assert False, "Should have failed due to usage_limit_total!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "total usage limit" in e.detail.lower()
                print("   ✓ User 3 redemption correctly rejected with 400 (Coupon usage limit reached)")

        # Step 7: Test Expired Coupon & Non-FREE_CREDITS Coupon
        print("\n7. Testing Expired and Non-Credit Coupon Rejections...")
        async with async_session() as db:
            # Expired coupon
            try:
                await PromotionService.redeem_coupon(db, user3_id, "EXPIRED_CODE", "u3_idem_exp")
                assert False, "Should reject expired coupon!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "expired" in e.detail.lower()
                print("   ✓ Expired coupon correctly rejected with 400 Bad Request")

            # Non-FREE_CREDITS coupon (PERCENT50)
            try:
                await PromotionService.redeem_coupon(db, user3_id, "PERCENT50", "u3_idem_pct")
                assert False, "Should reject non-free-credits coupon!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "monetary checkout" in e.detail.lower()
                print("   ✓ Monetary percentage coupon correctly rejected for mock credit redemption with 400")

        # Step 8: Idempotency Key Cross-Coupon Collision Guard
        print("\n8. Testing Cross-Coupon Idempotency Key Collision Guard...")
        async with async_session() as db:
            # Create another coupon
            c2_req = CouponCreateRequest(
                code="SUMMER_2026",
                discount_type="FREE_CREDITS",
                credit_bonus=5,
                valid_from=now - timedelta(hours=1),
                valid_until=now + timedelta(days=7),
            )
            c2 = await PromotionService.create_coupon(db, c2_req, admin_id=admin_id)
            await db.commit()

            # Attempt to use User 1's previous idempotency key with the new coupon code
            try:
                await PromotionService.redeem_coupon(
                    db,
                    user_id=user1_id,
                    code="SUMMER_2026",
                    idempotency_key="u1_idem_key_001",  # Key already used for FESTIVAL10!
                )
                assert False, "Should have failed cross-coupon idempotency collision!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "collision" in e.detail.lower()
                print("   ✓ Reusing an idempotency key across different coupons strictly rejected with 400")

        # Step 9: Concurrent Redemption Race
        print("\n9. Testing Concurrent Coupon Redemption Race on identical key...")
        user4_id = uuid.uuid4()
        race_key = f"race_u4_{uuid.uuid4().hex[:6]}"
        async with async_session() as db:
            db.add(User(id=user4_id, email="student4@test.com", mock_credits=25))
            await db.commit()

        async def concurrent_redeem_worker():
            async with async_session() as s:
                res = await PromotionService.redeem_coupon(
                    s,
                    user_id=user4_id,
                    code="SUMMER_2026",
                    idempotency_key=race_key,
                )
                await s.commit()
                return res

        race_results = await asyncio.gather(concurrent_redeem_worker(), concurrent_redeem_worker())
        assert race_results[0].credits_granted == race_results[1].credits_granted == 5
        assert race_results[0].new_balance == race_results[1].new_balance == 30
        async with async_session() as db:
            bal4 = await WalletService.get_user_balance(db, user4_id)
            assert bal4 == 30, f"Expected 30, got {bal4}"
            print(f"   ✓ Concurrent redemption race resolved safely: exactly 1 grant applied ({bal4} credits)")

        # Step 10: Promotional Flash Sale Banners CRUD & Student Discovery
        print("\n10. Testing Promotional Banners and Server Time Synchronization...")
        async with async_session() as db:
            banner_req = PromotionalBannerCreateRequest(
                title="Holi Mock Mega Sale",
                message_en="Get 10 Free mock credits with code FESTIVAL10!",
                message_bn="FESTIVAL10 কোড দিয়ে ১০টি ফ্রি মক টেস্ট পান!",
                coupon_code="FESTIVAL10",
                banner_type="FLASH_SALE",
                cta_text_en="Redeem Now",
                cta_link="/dashboard?tab=mocks",
                page_target="DASHBOARD",
                theme_style="AMBER_FIRE",
                starts_at=now - timedelta(minutes=5),
                ends_at=now + timedelta(hours=48),
                priority=10,
            )
            banner = await PromotionService.create_banner(db, banner_req, admin_id=admin_id)
            await db.commit()
            assert banner.id is not None
            print(f"   ✓ Flash Sale Banner created: '{banner.title}' linking to {banner.cta_link}")

            # Discovery
            active_promos = await PromotionService.get_active_banners(db, page_target="DASHBOARD")
            assert len(active_promos.banners) >= 1
            assert active_promos.banners[0].title == "Holi Mock Mega Sale"
            assert active_promos.server_time_utc is not None
            print(f"   ✓ Retrieved {len(active_promos.banners)} active banners with authoritative server UTC time")

        # Step 11: User Wallet History Ledger API
        print("\n11. Testing User Wallet History & Ledger Verification...")
        async with async_session() as db:
            history1 = await WalletService.get_user_wallet_history(db, user1_id)
            assert len(history1) >= 2  # Redeem promo reward + exam attempt deduction
            print(f"   ✓ User 1 ledger contains {len(history1)} fully auditable transactions")

    finally:
        # Step 12: Safe cleanup of disposable schema
        print(f"\n12. Safely dropping disposable schema {test_schema}...")
        await iso_engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {test_schema} CASCADE;"))
            print(f"   ✓ Schema {test_schema} dropped. Live tables remained completely untouched!")
        await engine.dispose()

    print("\n==================================================================")
    print("ALL PHASE 3 PROMOTIONS & COUPON ENGINE INTEGRATION TESTS PASSED!")
    print("==================================================================\n")


if __name__ == "__main__":
    asyncio.run(run_phase3_integration_suite())

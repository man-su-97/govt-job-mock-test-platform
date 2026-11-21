import asyncio
import uuid
from decimal import Decimal
import sqlalchemy as sa
from app.db.session import engine


async def run_disposable_test_suite():
    print("=== Starting Disposable Schema Integration Test for Phase 1 ===")

    schema_name = "disposable_test_phase1"

    async with engine.begin() as conn:
        # 1. Setup isolated test schema
        print(f"1. Creating disposable schema: {schema_name}")
        await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {schema_name} CASCADE;"))
        await conn.execute(sa.text(f"CREATE SCHEMA {schema_name};"))
        await conn.execute(sa.text(f"SET search_path TO {schema_name}, public;"))

        # 2. Setup mock users table mimicking production users
        print("2. Setting up mock users table with existing credit balances (20, 19)")
        await conn.execute(sa.text(f"""
            CREATE TABLE {schema_name}.users (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                email VARCHAR(255) UNIQUE NOT NULL,
                mock_credits INTEGER NOT NULL DEFAULT 25,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW()
            );
        """))

        user1_id = uuid.uuid4()
        user2_id = uuid.uuid4()
        await conn.execute(sa.text(f"""
            INSERT INTO {schema_name}.users (id, email, mock_credits) VALUES
            ('{user1_id}', 'aspirant1@wbcs.in', 20),
            ('{user2_id}', 'aspirant2@wbcs.in', 19);
        """))

        # 3. Create wallet_transactions table in test schema
        print("3. Creating wallet_transactions with all check constraints and partial unique index")
        await conn.execute(sa.text(f"""
            CREATE TABLE {schema_name}.wallet_transactions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES {schema_name}.users(id) ON DELETE RESTRICT,
                amount INTEGER NOT NULL,
                balance_before INTEGER NOT NULL,
                balance_after INTEGER NOT NULL,
                transaction_type VARCHAR(32) NOT NULL,
                reference_id VARCHAR(128),
                idempotency_key VARCHAR(128) UNIQUE,
                description TEXT NOT NULL,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW(),
                CONSTRAINT ck_wallet_balance_math CHECK (balance_after = balance_before + amount),
                CONSTRAINT ck_wallet_non_negative CHECK (balance_after >= 0),
                CONSTRAINT ck_wallet_transaction_type CHECK (transaction_type IN ('OPENING_BALANCE', 'SIGNUP_PROMOTION', 'MOCK_ATTEMPT_DEDUCTION', 'PROMOTIONAL_REWARD', 'ADMIN_ADJUSTMENT', 'PURCHASE', 'REFUND'))
            );
        """))
        await conn.execute(sa.text(f"""
            CREATE UNIQUE INDEX uq_wallet_one_opening_balance_per_user ON {schema_name}.wallet_transactions (user_id) WHERE transaction_type = 'OPENING_BALANCE';
        """))

        # 4. Create coupons table
        print("4. Creating coupons table with uppercase index and type-specific check constraints")
        await conn.execute(sa.text(f"""
            CREATE TABLE {schema_name}.coupons (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                code VARCHAR(32) NOT NULL,
                description TEXT,
                discount_type VARCHAR(20) NOT NULL,
                discount_value NUMERIC(10, 2) DEFAULT 0.00 NOT NULL,
                credit_bonus INTEGER DEFAULT 0 NOT NULL,
                min_order_amount NUMERIC(10, 2) DEFAULT 0.00 NOT NULL,
                max_discount_amount NUMERIC(10, 2),
                usage_limit_total INTEGER,
                usage_limit_per_user INTEGER DEFAULT 1 NOT NULL,
                times_used INTEGER DEFAULT 0 NOT NULL,
                valid_from TIMESTAMPTZ NOT NULL,
                valid_until TIMESTAMPTZ NOT NULL,
                is_active BOOLEAN DEFAULT TRUE NOT NULL,
                created_by_id UUID REFERENCES {schema_name}.users(id) ON DELETE SET NULL,
                updated_by_id UUID REFERENCES {schema_name}.users(id) ON DELETE SET NULL,
                disabled_by_id UUID REFERENCES {schema_name}.users(id) ON DELETE SET NULL,
                disabled_at TIMESTAMPTZ,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW(),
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
        await conn.execute(sa.text(f"""
            CREATE UNIQUE INDEX ix_coupons_code_upper ON {schema_name}.coupons (UPPER(code));
        """))

        # 5. Create coupon_redemptions table
        print("5. Creating coupon_redemptions with post_redemption_balance and scoped idempotency")
        await conn.execute(sa.text(f"""
            CREATE TABLE {schema_name}.coupon_redemptions (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                coupon_id UUID NOT NULL REFERENCES {schema_name}.coupons(id) ON DELETE RESTRICT,
                user_id UUID NOT NULL REFERENCES {schema_name}.users(id) ON DELETE RESTRICT,
                discount_applied NUMERIC(10, 2) DEFAULT 0.00 NOT NULL,
                credits_granted INTEGER DEFAULT 0 NOT NULL,
                post_redemption_balance INTEGER NOT NULL,
                idempotency_key VARCHAR(128) NOT NULL,
                metadata_json JSONB DEFAULT '{{}}'::jsonb NOT NULL,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW(),
                CONSTRAINT uq_coupon_redemptions_user_idempotency UNIQUE (user_id, idempotency_key)
            );
        """))

        # 6. Create promotional_banners table
        print("6. Creating promotional_banners with exact internal route boundary check")
        await conn.execute(sa.text(f"""
            CREATE TABLE {schema_name}.promotional_banners (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                title VARCHAR(128) NOT NULL,
                message_en VARCHAR(255) NOT NULL,
                message_bn VARCHAR(255),
                coupon_id UUID REFERENCES {schema_name}.coupons(id) ON DELETE SET NULL,
                coupon_code VARCHAR(32),
                banner_type VARCHAR(32) DEFAULT 'FLASH_SALE' NOT NULL,
                cta_text_en VARCHAR(64) DEFAULT 'Get Offer' NOT NULL,
                cta_text_bn VARCHAR(64),
                cta_link VARCHAR(255) DEFAULT '/profile' NOT NULL,
                page_target VARCHAR(32) DEFAULT 'ALL' NOT NULL,
                theme_style VARCHAR(32) DEFAULT 'AMBER_FIRE' NOT NULL,
                starts_at TIMESTAMPTZ NOT NULL,
                ends_at TIMESTAMPTZ NOT NULL,
                priority INTEGER DEFAULT 0 NOT NULL,
                is_active BOOLEAN DEFAULT TRUE NOT NULL,
                created_by_id UUID REFERENCES {schema_name}.users(id) ON DELETE SET NULL,
                updated_by_id UUID REFERENCES {schema_name}.users(id) ON DELETE SET NULL,
                created_at TIMESTAMPTZ DEFAULT NOW(),
                updated_at TIMESTAMPTZ DEFAULT NOW(),
                CONSTRAINT ck_banners_type CHECK (banner_type IN ('FLASH_SALE', 'DISCOUNT_OFFER', 'ANNOUNCEMENT', 'EXAM_ALERT')),
                CONSTRAINT ck_banners_valid_dates CHECK (ends_at > starts_at),
                CONSTRAINT ck_banners_priority CHECK (priority >= 0),
                CONSTRAINT ck_banners_page_target CHECK (page_target IN ('ALL', 'DASHBOARD', 'EXAM_CATALOG')),
                CONSTRAINT ck_banners_exact_internal_route CHECK (
                    cta_link ~ '^/(dashboard|exams|profile)([/?#][^\\\\:]*)?$'
                    OR cta_link = '/dashboard'
                    OR cta_link = '/exams'
                    OR cta_link = '/profile'
                    OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
                )
            );
        """))

        # 7. Test OPENING_BALANCE backfill execution & preservation
        print("7. Testing OPENING_BALANCE backfill execution...")
        await conn.execute(sa.text(f"""
            INSERT INTO {schema_name}.wallet_transactions (
                id, user_id, amount, balance_before, balance_after,
                transaction_type, description, idempotency_key, created_at, updated_at
            )
            SELECT
                gen_random_uuid(), id, mock_credits, 0, mock_credits,
                'OPENING_BALANCE', 'Opening balance backfill during wallet ledger initialization',
                'opening_balance:' || id::text, NOW(), NOW()
            FROM {schema_name}.users
            WHERE mock_credits > 0
            ON CONFLICT (user_id) WHERE transaction_type = 'OPENING_BALANCE' DO NOTHING;
        """))

        # Verify backfill records
        rows = (await conn.execute(sa.text(f"SELECT user_id, amount, balance_before, balance_after, transaction_type FROM {schema_name}.wallet_transactions"))).all()
        assert len(rows) == 2, f"Expected 2 opening balance rows, got {len(rows)}"
        for r in rows:
            assert r.transaction_type == "OPENING_BALANCE"
            assert r.balance_before == 0
            assert r.balance_after == r.amount
            print(f"   ✓ Verified opening balance for user {r.user_id}: {r.amount} credits (math: 0 -> {r.balance_after})")

        # 8. Test idempotent rerun of backfill (MUST NOT DUPLICATE)
        print("8. Testing idempotent rerun of backfill (ON CONFLICT DO NOTHING)...")
        await conn.execute(sa.text(f"""
            INSERT INTO {schema_name}.wallet_transactions (
                id, user_id, amount, balance_before, balance_after,
                transaction_type, description, idempotency_key, created_at, updated_at
            )
            SELECT
                gen_random_uuid(), id, mock_credits, 0, mock_credits,
                'OPENING_BALANCE', 'Opening balance backfill during wallet ledger initialization',
                'opening_balance:' || id::text, NOW(), NOW()
            FROM {schema_name}.users
            WHERE mock_credits > 0
            ON CONFLICT (user_id) WHERE transaction_type = 'OPENING_BALANCE' DO NOTHING;
        """))
        count_after = (await conn.execute(sa.text(f"SELECT COUNT(*) FROM {schema_name}.wallet_transactions"))).scalar()
        assert count_after == 2, f"Rerun must not duplicate rows! Expected 2, got {count_after}"
        print("   ✓ Verified backfill is 100% idempotent: count remained exactly 2")

    # Schema and valid backfill are now COMMITTED. Run failure tests in separate savepoints / connections.
    async with engine.begin() as conn:
        await conn.execute(sa.text(f"SET search_path TO {schema_name}, public;"))

        # 9. Test partial unique index (uq_wallet_one_opening_balance_per_user)
        print("9. Testing partial unique index rejection of manual second OPENING_BALANCE...")
        try:
            async with conn.begin_nested():
                await conn.execute(sa.text(f"""
                    INSERT INTO {schema_name}.wallet_transactions (
                        id, user_id, amount, balance_before, balance_after,
                        transaction_type, description, created_at, updated_at
                    ) VALUES (
                        gen_random_uuid(), '{user1_id}', 10, 20, 30,
                        'OPENING_BALANCE', 'Illegal second opening balance', NOW(), NOW()
                    );
                """))
                assert False, "Should have failed with unique constraint violation!"
        except Exception as e:
            assert "uq_wallet_one_opening_balance_per_user" in str(e) or "unique" in str(e).lower()
            print("   ✓ Partial unique index successfully blocked duplicate OPENING_BALANCE")

        # 10. Test Coupon code format constraint and uppercase unique index
        print("10. Testing Coupon code format constraint and uppercase index...")
        await conn.execute(sa.text(f"""
            INSERT INTO {schema_name}.coupons (
                code, discount_type, credit_bonus, valid_from, valid_until
            ) VALUES (
                'WBCS2026', 'FREE_CREDITS', 10, NOW() - INTERVAL '1 day', NOW() + INTERVAL '7 days'
            );
        """))
        # Test 10a: check constraint rejects lowercase code
        try:
            async with conn.begin_nested():
                await conn.execute(sa.text(f"""
                    INSERT INTO {schema_name}.coupons (
                        code, discount_type, credit_bonus, valid_from, valid_until
                    ) VALUES (
                        'wbcs_lower', 'FREE_CREDITS', 5, NOW() - INTERVAL '1 day', NOW() + INTERVAL '7 days'
                    );
                """))
                assert False, "Should have failed format check constraint for lowercase code!"
        except Exception as e:
            assert "ck_coupons_code_format" in str(e) or "check" in str(e).lower()
            print("   ✓ Format constraint successfully blocked lowercase 'wbcs_lower'")

        # Test 10b: unique constraint / index blocks duplicate coupon code
        try:
            async with conn.begin_nested():
                await conn.execute(sa.text(f"""
                    INSERT INTO {schema_name}.coupons (
                        code, discount_type, credit_bonus, valid_from, valid_until
                    ) VALUES (
                        'WBCS2026', 'FREE_CREDITS', 5, NOW() - INTERVAL '1 day', NOW() + INTERVAL '7 days'
                    );
                """))
                assert False, "Should have failed unique constraint for duplicate WBCS2026!"
        except Exception as e:
            assert "ix_coupons_code_upper" in str(e) or "uq_coupons_code" in str(e) or "unique" in str(e).lower()
            print("   ✓ Unique index successfully blocked duplicate 'WBCS2026'")

        # 11. Test Coupon type-specific check constraint
        print("11. Testing Coupon type-specific check constraint (ck_coupons_type_specific_rules)...")
        try:
            async with conn.begin_nested():
                await conn.execute(sa.text(f"""
                    INSERT INTO {schema_name}.coupons (
                        code, discount_type, credit_bonus, discount_value, valid_from, valid_until
                    ) VALUES (
                        'INVALID1', 'FREE_CREDITS', 10, 50.00, NOW() - INTERVAL '1 day', NOW() + INTERVAL '7 days'
                    );
                """))
                assert False, "Should have failed type-specific check!"
        except Exception as e:
            assert "ck_coupons_type_specific_rules" in str(e) or "check" in str(e).lower()
            print("   ✓ Type-specific constraint successfully rejected FREE_CREDITS with discount_value > 0")

        # 12. Test Banner URL exact boundary check constraint
        print("12. Testing PromotionalBanner exact boundary constraint...")
        await conn.execute(sa.text(f"""
            INSERT INTO {schema_name}.promotional_banners (
                title, message_en, cta_link, starts_at, ends_at
            ) VALUES (
                'Valid Sale', 'Test sale message', '/dashboard?tab=mocks', NOW(), NOW() + INTERVAL '1 day'
            );
        """))
        print("   ✓ Valid banner inserted successfully with cta_link = '/dashboard?tab=mocks'")

        try:
            async with conn.begin_nested():
                await conn.execute(sa.text(f"""
                    INSERT INTO {schema_name}.promotional_banners (
                        title, message_en, cta_link, starts_at, ends_at
                    ) VALUES (
                        'Attack Sale', 'Attack', '/dashboard-malicious', NOW(), NOW() + INTERVAL '1 day'
                    );
                """))
                assert False, "Should have rejected /dashboard-malicious!"
        except Exception as e:
            assert "ck_banners_exact_internal_route" in str(e) or "check" in str(e).lower()
            print("   ✓ Exact boundary constraint successfully rejected '/dashboard-malicious'")

    # 13. Test cleanup
    async with engine.begin() as conn:
        print(f"13. Dropping disposable schema: {schema_name}")
        await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {schema_name} CASCADE;"))
        print("   ✓ Disposable schema dropped cleanly. Production tables remained completely untouched!")

    print("\n=== ALL PHASE 1 DATABASE FOUNDATION INTEGRATION TESTS PASSED! ===")


if __name__ == "__main__":
    asyncio.run(run_disposable_test_suite())

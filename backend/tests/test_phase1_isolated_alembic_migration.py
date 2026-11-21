import asyncio
import os
import sys
import uuid
from decimal import Decimal
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import create_async_engine
from alembic.config import Config
from alembic import command

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings


async def run_alembic_isolation_suite():
    print("\n==================================================================")
    print("STARTING ISOLATED ALEMBIC MIGRATION TEST SUITE (20261115_0006 -> 20261116_0007)")
    print("==================================================================")

    raw_url = settings.DATABASE_URL
    if raw_url.startswith("postgres://"):
        raw_url = raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
        raw_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    connect_args = {"ssl": "require", "statement_cache_size": 0}
    main_engine = create_async_engine(raw_url, connect_args=connect_args)

    test_schema = f"alembic_iso_{uuid.uuid4().hex[:8]}"
    user1_id = uuid.uuid4()
    user2_id = uuid.uuid4()
    user3_id = uuid.uuid4()

    try:
        # Step 1: Create isolated disposable schema and pre-migration state (revision 20261115_0006)
        print(f"\n1. Creating isolated disposable schema: {test_schema}")
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"CREATE SCHEMA {test_schema};"))
            await conn.execute(sa.text(f"SET search_path TO {test_schema};"))

            # Create users table as it existed at 20261115_0006
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.users (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    email VARCHAR(255) NOT NULL UNIQUE,
                    mock_credits INTEGER NOT NULL DEFAULT 0,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
            """))

            # Seed existing users with credit balances (simulating live users)
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.users (id, email, mock_credits) VALUES
                ('{user1_id}', 'student1@example.com', 20),
                ('{user2_id}', 'student2@example.com', 19),
                ('{user3_id}', 'student3_zero@example.com', 0);
            """))

            # Create alembic_version table at revision 20261115_0006
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.alembic_version (
                    version_num VARCHAR(32) PRIMARY KEY
                );
            """))
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.alembic_version (version_num) VALUES ('20261115_0006');
            """))
            print(f"   ✓ Seeded pre-migration users in {test_schema} (balances: 20, 19, 0)")
            print(f"   ✓ Seeded {test_schema}.alembic_version at '20261115_0006'")

        # Step 2: Run Alembic upgrade command targeting the isolated schema
        print(f"\n2. Executing Alembic upgrade 20261115_0006 -> 20261116_0007 in schema {test_schema}...")
        alembic_ini_path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "alembic.ini")
        alembic_cfg = Config(alembic_ini_path)
        alembic_cfg.set_main_option("script_location", os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "alembic"))
        # Set target schema via x_args
        alembic_cfg.cmd_opts = type("CmdOpts", (), {"x": [f"schema={test_schema}"]})()

        # Run command.upgrade in synchronous thread
        await asyncio.to_thread(command.upgrade, alembic_cfg, "20261116_0007")
        print("   ✓ command.upgrade(cfg, '20261116_0007') completed successfully!")

        # Step 3: Verify alembic_version in isolated schema
        print(f"\n3. Verifying Alembic current version in {test_schema}...")
        async with main_engine.begin() as conn:
            curr_rev = (await conn.execute(sa.text(f"SELECT version_num FROM {test_schema}.alembic_version;"))).scalar()
            assert curr_rev == "20261116_0007", f"Expected version 20261116_0007, got {curr_rev}"
            print(f"   ✓ Alembic version in {test_schema} is verified as: {curr_rev} (HEAD)")

            # Step 4: Verify tables created in isolated schema
            print(f"\n4. Verifying created tables in {test_schema}...")
            tables_res = (await conn.execute(sa.text(f"""
                SELECT table_name FROM information_schema.tables WHERE table_schema = '{test_schema}' ORDER BY table_name;
            """))).scalars().all()
            expected_tables = {"alembic_version", "coupon_redemptions", "coupons", "promotional_banners", "users", "wallet_transactions"}
            assert expected_tables.issubset(set(tables_res)), f"Missing tables! Got: {tables_res}"
            print(f"   ✓ Verified all expected tables exist: {tables_res}")

            # Step 5: Verify indexes on wallet_transactions
            print(f"\n5. Verifying indexes on {test_schema}.wallet_transactions...")
            idx_res = (await conn.execute(sa.text(f"""
                SELECT indexname, indexdef FROM pg_indexes WHERE schemaname = '{test_schema}' AND tablename = 'wallet_transactions';
            """))).all()
            idx_dict = {row[0]: row[1] for row in idx_res}
            print(f"   ✓ Found indexes: {list(idx_dict.keys())}")
            assert "uq_wallet_one_opening_balance_per_user" in idx_dict, "Missing opening balance index!"
            assert "uq_wallet_attempt_deduction" in idx_dict, "Missing attempt deduction index!"
            assert "ix_wallet_transactions_idempotency_key" in idx_dict, "Missing idempotency key index!"
            
            # Verify attempt deduction index explicitly indexes reference_id
            attempt_idx_def = idx_dict["uq_wallet_attempt_deduction"]
            assert "(reference_id)" in attempt_idx_def or "reference_id" in attempt_idx_def, f"uq_wallet_attempt_deduction must index reference_id! Def: {attempt_idx_def}"
            assert "transaction_type = 'MOCK_ATTEMPT_DEDUCTION'" in attempt_idx_def or "MOCK_ATTEMPT_DEDUCTION" in attempt_idx_def, f"Predicate mismatch: {attempt_idx_def}"
            print(f"   ✓ Verified uq_wallet_attempt_deduction definition: {attempt_idx_def}")

            # Step 6: Verify opening balance backfill
            print(f"\n6. Verifying opening balance backfill for existing users...")
            tx_rows = (await conn.execute(sa.text(f"""
                SELECT user_id, amount, balance_before, balance_after, transaction_type, description
                FROM {test_schema}.wallet_transactions
                ORDER BY amount DESC;
            """))).all()
            assert len(tx_rows) == 2, f"Expected 2 opening balance transactions, got {len(tx_rows)}"
            assert tx_rows[0].user_id == user1_id and tx_rows[0].amount == 20 and tx_rows[0].balance_after == 20
            assert tx_rows[1].user_id == user2_id and tx_rows[1].amount == 19 and tx_rows[1].balance_after == 19
            print(f"   ✓ User 1 backfilled: {tx_rows[0].balance_before} -> {tx_rows[0].balance_after} credits")
            print(f"   ✓ User 2 backfilled: {tx_rows[1].balance_before} -> {tx_rows[1].balance_after} credits")
            print("   ✓ User 3 (0 credits) correctly had no opening transaction generated")

            # Step 7: Test attempt-deduction idempotency with PostgreSQL index test
            print(f"\n7. Testing attempt-deduction uniqueness on reference_id via PostgreSQL...")
            attempt_id = str(uuid.uuid4())
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.wallet_transactions (
                    id, user_id, amount, balance_before, balance_after,
                    transaction_type, reference_id, idempotency_key, description, created_at, updated_at
                ) VALUES (
                    gen_random_uuid(), '{user1_id}', -1, 20, 19,
                    'MOCK_ATTEMPT_DEDUCTION', '{attempt_id}', 'attempt_deduction:{attempt_id}', 'Attempt test fee', NOW(), NOW()
                );
            """))
            print(f"   ✓ Inserted first attempt deduction for attempt_id={attempt_id}")

            # Attempt duplicate insert with same reference_id
            duplicate_blocked = False
            try:
                async with conn.begin_nested():
                    await conn.execute(sa.text(f"""
                        INSERT INTO {test_schema}.wallet_transactions (
                            id, user_id, amount, balance_before, balance_after,
                            transaction_type, reference_id, idempotency_key, description, created_at, updated_at
                        ) VALUES (
                            gen_random_uuid(), '{user1_id}', -1, 19, 18,
                            'MOCK_ATTEMPT_DEDUCTION', '{attempt_id}', 'another_key_retry', 'Duplicate attempt deduction', NOW(), NOW()
                        );
                    """))
            except Exception as e:
                duplicate_blocked = True
                assert "uq_wallet_attempt_deduction" in str(e) or "unique" in str(e).lower()
                print(f"   ✓ Duplicate attempt deduction strictly rejected by PostgreSQL: uq_wallet_attempt_deduction")
            assert duplicate_blocked, "Database should have blocked duplicate attempt deduction!"

            # Verify non-attempt transactions with same reference_id do not conflict
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.wallet_transactions (
                    id, user_id, amount, balance_before, balance_after,
                    transaction_type, reference_id, idempotency_key, description, created_at, updated_at
                ) VALUES (
                    gen_random_uuid(), '{user1_id}', 5, 19, 24,
                    'ADMIN_ADJUSTMENT', '{attempt_id}', 'admin_grant_1', 'Admin goodwill credit', NOW(), NOW()
                );
            """))
            print(f"   ✓ ADMIN_ADJUSTMENT with reference_id={attempt_id} succeeded (partial index unaffected)")

        # Step 8: Verify Complete Downgrade Protection
        print(f"\n8. Testing Downgrade Safeguards and Policy Enforcement...")

        # Test 8a: Downgrade attempt with live non-opening wallet transaction
        print("   Test 8a: Attempting downgrade when live wallet transactions exist...")
        try:
            await asyncio.to_thread(command.downgrade, alembic_cfg, "20261115_0006")
            assert False, "Downgrade should have been refused due to live wallet transactions!"
        except Exception as e:
            assert "Refusing to execute destructive downgrade" in str(e) or "live wallet transactions exist" in str(e)
            print("   ✓ Downgrade successfully refused: detected live wallet transactions")

        # Clean non-opening wallet transactions
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"DELETE FROM {test_schema}.wallet_transactions WHERE transaction_type != 'OPENING_BALANCE';"))

            # Test 8b: Insert coupon and coupon redemption
            coupon_id = uuid.uuid4()
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.coupons (
                    id, code, discount_type, credit_bonus, valid_from, valid_until
                ) VALUES (
                    '{coupon_id}', 'WBCSSALE', 'FREE_CREDITS', 5, NOW() - INTERVAL '1 day', NOW() + INTERVAL '7 days'
                );
            """))
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.coupon_redemptions (
                    id, coupon_id, user_id, credits_granted, post_redemption_balance, idempotency_key
                ) VALUES (
                    gen_random_uuid(), '{coupon_id}', '{user1_id}', 5, 25, 'idem_redemption_1'
                );
            """))

        print("   Test 8b: Attempting downgrade when coupon redemptions exist...")
        try:
            await asyncio.to_thread(command.downgrade, alembic_cfg, "20261115_0006")
            assert False, "Downgrade should have been refused due to live coupon redemptions!"
        except Exception as e:
            assert "Refusing to execute destructive downgrade" in str(e) or "coupon redemptions exist" in str(e)
            print("   ✓ Downgrade successfully refused: detected live coupon redemptions")

        # Test 8c: Delete redemption but leave UNUSED coupon (times_used = 0)
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"DELETE FROM {test_schema}.coupon_redemptions;"))
            await conn.execute(sa.text(f"UPDATE {test_schema}.coupons SET times_used = 0 WHERE id = '{coupon_id}';"))

        print("   Test 8c: Attempting downgrade when UNUSED coupons exist...")
        try:
            await asyncio.to_thread(command.downgrade, alembic_cfg, "20261115_0006")
            assert False, "Downgrade should have been refused due to configured unused coupons!"
        except Exception as e:
            assert "Refusing to execute destructive downgrade" in str(e) or "coupons exist" in str(e)
            print("   ✓ Downgrade successfully refused: detected unused configured coupons")

        # Test 8d: Delete coupon but insert a promotional banner
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"DELETE FROM {test_schema}.coupons;"))
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.promotional_banners (
                    id, title, message_en, starts_at, ends_at
                ) VALUES (
                    gen_random_uuid(), 'Flash Sale', 'Discount mock tests', NOW(), NOW() + INTERVAL '1 day'
                );
            """))

        print("   Test 8d: Attempting downgrade when promotional banners exist...")
        try:
            await asyncio.to_thread(command.downgrade, alembic_cfg, "20261115_0006")
            assert False, "Downgrade should have been refused due to promotional banners!"
        except Exception as e:
            assert "Refusing to execute destructive downgrade" in str(e) or "promotional banners exist" in str(e)
            print("   ✓ Downgrade successfully refused: detected promotional banners")

        # Test 8e: Test offline downgrade without ALLOW_DESTRUCTIVE_DOWNGRADE flag
        print("   Test 8e: Attempting offline downgrade SQL generation without ALLOW_DESTRUCTIVE_DOWNGRADE...")
        try:
            # sql=True for offline mode requires fromrev:torev
            await asyncio.to_thread(command.downgrade, alembic_cfg, "20261116_0007:20261115_0006", sql=True)
            assert False, "Offline downgrade should have been refused by forward-only policy!"
        except Exception as e:
            assert "Refusing to generate destructive offline downgrade SQL" in str(e)
            print("   ✓ Offline downgrade successfully refused by forward-only policy guard")

        # Clean promotional banners so only opening balances exist
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"DELETE FROM {test_schema}.promotional_banners;"))

        # Test 8f: Clean downgrade when only pristine opening balances exist
        print("   Test 8f: Executing clean downgrade when only pristine opening balances exist...")
        await asyncio.to_thread(command.downgrade, alembic_cfg, "20261115_0006")
        
        async with main_engine.begin() as conn:
            downgraded_rev = (await conn.execute(sa.text(f"SELECT version_num FROM {test_schema}.alembic_version;"))).scalar()
            assert downgraded_rev == "20261115_0006", f"Expected version 20261115_0006, got {downgraded_rev}"
            print(f"   ✓ Clean downgrade succeeded! Current version restored to: {downgraded_rev}")

            # Verify tables dropped
            rem_tables = (await conn.execute(sa.text(f"""
                SELECT table_name FROM information_schema.tables WHERE table_schema = '{test_schema}';
            """))).scalars().all()
            assert "wallet_transactions" not in rem_tables
            assert "coupons" not in rem_tables
            assert "coupon_redemptions" not in rem_tables
            assert "promotional_banners" not in rem_tables
            assert "users" in rem_tables
            print(f"   ✓ Promotional & wallet tables dropped cleanly. Base users table preserved: {rem_tables}")

    finally:
        # Step 9: Safe cleanup of disposable schema
        print(f"\n9. Safely dropping disposable schema {test_schema}...")
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {test_schema} CASCADE;"))
            print(f"   ✓ Schema {test_schema} dropped. Production database is completely untouched!")
        await main_engine.dispose()

    print("\n==================================================================")
    print("ALL ISOLATED ALEMBIC MIGRATION AND DOWNGRADE TESTS PASSED SUCCESSFULLY!")
    print("==================================================================\n")


if __name__ == "__main__":
    asyncio.run(run_alembic_isolation_suite())

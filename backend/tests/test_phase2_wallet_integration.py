import asyncio
import os
import sys
import uuid
from decimal import Decimal

import sqlalchemy as sa
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from fastapi import HTTPException

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings
from app.db.models.promotion import WalletTransaction
from app.db.models.user import User
from app.services.wallet_service import WalletService


async def run_phase2_integration_suite():
    print("\n==================================================================")
    print("STARTING PHASE 2 WALLET SERVICE INTEGRATION TEST SUITE")
    print("==================================================================")

    raw_url = settings.DATABASE_URL
    if raw_url.startswith("postgres://"):
        raw_url = raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
        raw_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    connect_args = {"ssl": "require", "statement_cache_size": 0}
    engine = create_async_engine(raw_url, connect_args=connect_args)

    test_schema = f"wallet_iso_{uuid.uuid4().hex[:8]}"

    # Engine with search_path set to test_schema
    schema_connect_args = {
        "ssl": "require",
        "statement_cache_size": 0,
        "server_settings": {"search_path": test_schema},
    }
    iso_engine = create_async_engine(raw_url, connect_args=schema_connect_args)
    async_session = async_sessionmaker(iso_engine, class_=AsyncSession, expire_on_commit=False)

    try:
        # Step 1: Create isolated disposable schema and tables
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

            # Create wallet_transactions table with constraints and indexes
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
            print("   ✓ Isolated tables and indexes created successfully")

        # Step 2: Test initialize_user_wallet for new user
        print("\n2. Testing initialize_user_wallet on fresh user...")
        user1_id = uuid.uuid4()
        async with async_session() as db:
            user1 = User(
                id=user1_id,
                email="newbie@example.com",
                full_name="New Student",
                role="STUDENT",
                mock_credits=0,
            )
            db.add(user1)
            await db.flush()

            tx = await WalletService.initialize_user_wallet(db, user_id=user1_id, initial_credits=25)
            await db.commit()

            assert tx is not None
            assert tx.amount == 25
            assert tx.balance_before == 0
            assert tx.balance_after == 25
            assert tx.transaction_type == "SIGNUP_PROMOTION"
            print(f"   ✓ User 1 initialized: balance = {tx.balance_after}, tx_type = {tx.transaction_type}")

        # Step 3: Test initialize_user_wallet idempotency (calling again on same user)
        print("\n3. Testing initialize_user_wallet idempotency on already initialized user...")
        async with async_session() as db:
            tx2 = await WalletService.initialize_user_wallet(db, user_id=user1_id, initial_credits=25)
            await db.commit()

            assert tx2 is not None
            assert tx2.id == tx.id, "Must return the exact original transaction!"
            
            # Verify balance did not change to 50
            bal = await WalletService.get_user_balance(db, user1_id)
            assert bal == 25, f"Balance must remain 25! Got: {bal}"
            print("   ✓ Idempotent re-initialization returned existing transaction without granting duplicate credits")

        # Step 4: Test existing user balance preservation (e.g. user backfilled with opening balance)
        print("\n4. Testing existing user balance preservation...")
        user2_id = uuid.uuid4()
        async with async_session() as db:
            # User with 19 credits and prior OPENING_BALANCE
            user2 = User(
                id=user2_id,
                email="existing_student@example.com",
                mock_credits=19,
            )
            db.add(user2)
            await db.flush()

            op_tx = WalletTransaction(
                id=uuid.uuid4(),
                user_id=user2_id,
                amount=19,
                balance_before=0,
                balance_after=19,
                transaction_type="OPENING_BALANCE",
                idempotency_key=f"opening_balance:{user2_id}",
                description="Opening balance backfill",
            )
            db.add(op_tx)
            await db.commit()

        # Now call initialize_user_wallet on this existing user
        async with async_session() as db:
            res = await WalletService.initialize_user_wallet(db, user_id=user2_id, initial_credits=25)
            await db.commit()
            assert res is None, "Must return None when existing transactions are detected!"
            bal = await WalletService.get_user_balance(db, user2_id)
            assert bal == 19, f"Existing user balance must remain 19 intact! Got: {bal}"
            print("   ✓ Existing user balance preserved strictly at 19 credits")

        # Step 5: Test concurrent initialize_user_wallet calls
        print("\n5. Testing concurrent initialize_user_wallet calls with same user...")
        user3_id = uuid.uuid4()
        async with async_session() as db:
            user3 = User(id=user3_id, email="racer@example.com", mock_credits=0)
            db.add(user3)
            await db.commit()

        async def init_worker():
            async with async_session() as s:
                res = await WalletService.initialize_user_wallet(s, user_id=user3_id, initial_credits=25)
                await s.commit()
                return res

        results = await asyncio.gather(init_worker(), init_worker())
        assert results[0].amount == 25 and results[1].amount == 25
        assert results[0].id == results[1].id, "Both workers must resolve to the identical transaction!"
        
        async with async_session() as db:
            bal3 = await WalletService.get_user_balance(db, user3_id)
            assert bal3 == 25, f"Concurrent initializations must not double grant! Expected 25, got {bal3}"
            print(f"   ✓ Concurrent initialization handled safely: final balance is exactly {bal3}")

        # Step 6: Test consume_attempt_credit
        print("\n6. Testing consume_attempt_credit deduction & idempotency...")
        attempt1_id = uuid.uuid4()
        async with async_session() as db:
            tx_att1 = await WalletService.consume_attempt_credit(db, user_id=user1_id, attempt_id=attempt1_id)
            await db.commit()

            assert tx_att1.amount == -1
            assert tx_att1.balance_before == 25
            assert tx_att1.balance_after == 24
            assert tx_att1.transaction_type == "MOCK_ATTEMPT_DEDUCTION"
            assert tx_att1.reference_id == str(attempt1_id)
            print(f"   ✓ Consumed 1 credit: 25 -> {tx_att1.balance_after}")

        # Test retry of SAME attempt deduction
        async with async_session() as db:
            tx_att1_retry = await WalletService.consume_attempt_credit(db, user_id=user1_id, attempt_id=attempt1_id)
            await db.commit()

            assert tx_att1_retry.id == tx_att1.id, "Retry must return original transaction!"
            bal1 = await WalletService.get_user_balance(db, user1_id)
            assert bal1 == 24, f"Retry must not deduct another credit! Expected 24, got {bal1}"
            print("   ✓ Attempt deduction retry was 100% idempotent: balance remained 24")

        # Step 7: Test concurrent attempt deductions for the SAME attempt ID
        print("\n7. Testing concurrent attempt deductions for identical attempt ID...")
        attempt2_id = uuid.uuid4()
        
        async def attempt_worker():
            async with async_session() as s:
                tx_res = await WalletService.consume_attempt_credit(s, user_id=user1_id, attempt_id=attempt2_id)
                await s.commit()
                return tx_res

        att_results = await asyncio.gather(attempt_worker(), attempt_worker())
        assert att_results[0].id == att_results[1].id, "Both concurrent attempt calls must return the same deduction!"
        async with async_session() as db:
            bal_after_race = await WalletService.get_user_balance(db, user1_id)
            assert bal_after_race == 23, f"Expected 23 after exactly one deduction, got {bal_after_race}"
            print(f"   ✓ Concurrent attempt race resolved cleanly: exactly 1 deduction recorded (balance 24 -> {bal_after_race})")

        # Step 8: Test insufficient balance rejection (mock_credits <= 0)
        print("\n8. Testing insufficient balance prevention (402 PAYMENT_REQUIRED)...")
        broke_user_id = uuid.uuid4()
        async with async_session() as db:
            broke_user = User(id=broke_user_id, email="broke_user@example.com", mock_credits=0)
            db.add(broke_user)
            await db.commit()

        async with async_session() as db:
            try:
                await WalletService.consume_attempt_credit(db, user_id=broke_user_id, attempt_id=uuid.uuid4())
                assert False, "Should have raised 402 PAYMENT_REQUIRED!"
            except HTTPException as e:
                assert e.status_code == 402
                assert "You have used all 25 free mock credits" in e.detail
                print("   ✓ Insufficient balance strictly rejected with 402 PAYMENT_REQUIRED")

        # Step 9: Test failed transaction rollback
        print("\n9. Testing atomic rollback on failure...")
        crash_user_id = uuid.uuid4()
        async with async_session() as db:
            crash_user = User(id=crash_user_id, email="crash@example.com", mock_credits=20)
            db.add(crash_user)
            await db.commit()

        async with async_session() as db:
            # Attempt a valid deduction
            await WalletService.consume_attempt_credit(db, user_id=crash_user_id, attempt_id=uuid.uuid4())
            # Explicitly rollback the session (simulating error/abort)
            await db.rollback()

        async with async_session() as db:
            bal_after_rollback = await WalletService.get_user_balance(db, crash_user_id)
            assert bal_after_rollback == 20, f"Rollback failed! Expected 20, got {bal_after_rollback}"
            txs = await WalletService.get_user_wallet_history(db, crash_user_id)
            assert len(txs) == 0, f"No transactions should exist after rollback! Found {len(txs)}"
            print(f"   ✓ Rollback verified: balance remained untouched at {bal_after_rollback}, zero ledger records persisted")

        # Step 10: Test Admin Credit Adjustments (+/-)
        print("\n10. Testing Admin credit adjustments and audit trail...")
        admin_id = uuid.uuid4()
        async with async_session() as db:
            # Positive adjustment
            adj_tx = await WalletService.adjust_user_credits(
                db,
                user_id=user1_id,
                amount=5,
                description="Special exam marathon bonus",
                admin_id=admin_id,
                idempotency_key="admin_adj_p1",
            )
            await db.commit()
            assert adj_tx.amount == 5
            assert adj_tx.balance_after == 28
            assert adj_tx.transaction_type == "ADMIN_ADJUSTMENT"
            assert adj_tx.reference_id == str(admin_id)
            print(f"   ✓ Positive adjustment: 23 -> {adj_tx.balance_after} credits")

            # Negative adjustment
            adj_neg = await WalletService.adjust_user_credits(
                db,
                user_id=user1_id,
                amount=-3,
                description="Administrative correction",
                admin_id=admin_id,
                idempotency_key="admin_adj_n1",
            )
            await db.commit()
            assert adj_neg.amount == -3
            assert adj_neg.balance_after == 25
            print(f"   ✓ Negative adjustment: 28 -> {adj_neg.balance_after} credits")

            # Zero adjustment rejection
            try:
                await WalletService.adjust_user_credits(db, user_id=user1_id, amount=0, description="Invalid zero")
                assert False, "Should reject zero adjustment!"
            except HTTPException as e:
                assert e.status_code == 400
                print("   ✓ Zero adjustment successfully rejected with 400 Bad Request")

            # Negative balance prevention
            try:
                await WalletService.adjust_user_credits(db, user_id=user1_id, amount=-100, description="Clawback")
                assert False, "Should reject negative balance!"
            except HTTPException as e:
                assert e.status_code == 400
                print("   ✓ Excessive deduction successfully rejected with 400 Bad Request")

        # Step 11: Test grant_promotional_credit with strict idempotency and collision rejection
        print("\n11. Testing grant_promotional_credit with strict idempotency & collision guards...")
        promo_key = f"promo_grant_{uuid.uuid4().hex[:6]}"
        async with async_session() as db:
            bal_before_promo = await WalletService.get_user_balance(db, user1_id)
            # 11a: First valid promotional grant
            tx_promo = await WalletService.grant_promotional_credit(
                db,
                user_id=user1_id,
                amount=10,
                description="Community festival reward",
                idempotency_key=promo_key,
                reference_id="ref_festival_2026",
            )
            await db.commit()
            assert tx_promo.amount == 10
            assert tx_promo.balance_after == bal_before_promo + 10
            assert tx_promo.transaction_type == "PROMOTIONAL_REWARD"
            print(f"   ✓ First promotional grant: {bal_before_promo} -> {tx_promo.balance_after}")

            # 11b: Replay with identical parameters returns original transaction without duplicate grant
            tx_replay = await WalletService.grant_promotional_credit(
                db,
                user_id=user1_id,
                amount=10,
                description="Community festival reward",
                idempotency_key=promo_key,
                reference_id="ref_festival_2026",
            )
            await db.commit()
            assert tx_replay.id == tx_promo.id
            bal_after_replay = await WalletService.get_user_balance(db, user1_id)
            assert bal_after_replay == tx_promo.balance_after, "Replay must not grant duplicate credits!"
            print("   ✓ Replay returned existing transaction without duplicate grant")

            # 11c: Key collision with different user -> rejected with 400
            other_user_id = uuid.uuid4()
            other_user = User(id=other_user_id, email="other_promo@example.com", mock_credits=10)
            db.add(other_user)
            await db.commit()

            try:
                await WalletService.grant_promotional_credit(
                    db,
                    user_id=other_user_id,
                    amount=10,
                    description="Collision attempt",
                    idempotency_key=promo_key,
                    reference_id="ref_festival_2026",
                )
                assert False, "Should have rejected cross-user idempotency collision!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "collision" in e.detail.lower()
                print("   ✓ Cross-user key collision strictly rejected with 400 Bad Request")

            # 11d: Key collision with different amount -> rejected with 400
            try:
                await WalletService.grant_promotional_credit(
                    db,
                    user_id=user1_id,
                    amount=50,  # Changed amount!
                    description="Collision amount",
                    idempotency_key=promo_key,
                    reference_id="ref_festival_2026",
                )
                assert False, "Should have rejected cross-amount collision!"
            except HTTPException as e:
                assert e.status_code == 400
                assert "collision" in e.detail.lower()
                print("   ✓ Cross-amount key collision strictly rejected with 400 Bad Request")

            # 11e: Missing or blank key rejected
            for bad_key in ["", "   "]:
                try:
                    await WalletService.grant_promotional_credit(
                        db,
                        user_id=user1_id,
                        amount=10,
                        description="Blank key test",
                        idempotency_key=bad_key,
                    )
                    assert False, "Should have rejected blank key!"
                except HTTPException as e:
                    assert e.status_code == 400
            print("   ✓ Blank or missing idempotency key strictly rejected with 400 Bad Request")

            # 11f: Concurrent identical requests -> exactly one credit grant
            concurrent_promo_key = f"concurrent_promo_{uuid.uuid4().hex[:6]}"
            bal_pre_race = await WalletService.get_user_balance(db, user1_id)

        async def concurrent_promo_worker():
            async with async_session() as s:
                res = await WalletService.grant_promotional_credit(
                    s,
                    user_id=user1_id,
                    amount=5,
                    description="Concurrent grant race",
                    idempotency_key=concurrent_promo_key,
                )
                await s.commit()
                return res

        promo_results = await asyncio.gather(concurrent_promo_worker(), concurrent_promo_worker())
        assert promo_results[0].id == promo_results[1].id, "Both workers must return the identical transaction!"
        async with async_session() as db:
            bal_post_race = await WalletService.get_user_balance(db, user1_id)
            assert bal_post_race == bal_pre_race + 5, f"Expected {bal_pre_race + 5}, got {bal_post_race}"
            print(f"   ✓ Concurrent promotional grant race: exactly 1 grant applied ({bal_pre_race} -> {bal_post_race})")

            # 11g: Concurrent conflicting requests (same key, different amounts)
            conflict_key = f"conflict_key_{uuid.uuid4().hex[:6]}"

        async def worker_amount(amt):
            async with async_session() as s:
                try:
                    res = await WalletService.grant_promotional_credit(
                        s,
                        user_id=user1_id,
                        amount=amt,
                        description="Conflict test",
                        idempotency_key=conflict_key,
                    )
                    await s.commit()
                    return ("OK", res)
                except HTTPException as he:
                    return ("ERR", he.status_code)

        conf_res = await asyncio.gather(worker_amount(10), worker_amount(20))
        statuses = [r[0] for r in conf_res]
        assert "OK" in statuses and "ERR" in statuses, f"One must succeed and one must be rejected! Got: {statuses}"
        err_res = next(r for r in conf_res if r[0] == "ERR")
        assert err_res[1] == 400
        print("   ✓ Concurrent conflicting requests: winning operation succeeded, conflicting operation rejected with 400")

        # Step 12: Test get_user_wallet_history
        print("\n12. Testing get_user_wallet_history...")
        async with async_session() as db:
            history = await WalletService.get_user_wallet_history(db, user_id=user1_id)
            assert len(history) >= 6
            # Verify newest first
            for i in range(len(history) - 1):
                assert history[i].created_at >= history[i + 1].created_at
            print(f"   ✓ Retrieved {len(history)} ledger entries, strictly ordered newest first")

    finally:
        # Step 13: Safe cleanup of disposable schema
        print(f"\n13. Safely dropping disposable schema {test_schema}...")
        await iso_engine.dispose()
        async with engine.begin() as conn:
            await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {test_schema} CASCADE;"))
            print(f"   ✓ Schema {test_schema} dropped. Production tables remained untouched!")
        await engine.dispose()

    print("\n==================================================================")
    print("ALL PHASE 2 WALLET SERVICE INTEGRATION TESTS PASSED SUCCESSFULLY!")
    print("==================================================================\n")


if __name__ == "__main__":
    asyncio.run(run_phase2_integration_suite())

import asyncio
import os
import sys
import uuid
import sqlalchemy as sa
from sqlalchemy.ext.asyncio import create_async_engine
from alembic.config import Config
from alembic import command

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings


async def run_guest_trial_alembic_isolation_suite():
    print("\n==================================================================")
    print("STARTING ISOLATED ALEMBIC MIGRATION TEST SUITE (20261116_0008 -> 20261116_0009)")
    print("==================================================================")

    raw_url = settings.DATABASE_URL
    if raw_url.startswith("postgres://"):
        raw_url = raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
    elif raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
        raw_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)

    connect_args = {"ssl": "require", "statement_cache_size": 0}
    main_engine = create_async_engine(raw_url, connect_args=connect_args)

    test_schema = f"alembic_iso_{uuid.uuid4().hex[:8]}"

    try:
        # Step 1: Create isolated disposable schema and pre-migration state (revision 20261116_0008)
        print(f"\n1. Creating isolated disposable schema: {test_schema}")
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"CREATE SCHEMA {test_schema};"))
            await conn.execute(sa.text(f"SET search_path TO {test_schema};"))

            # Create users table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.users (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    email VARCHAR(255) NOT NULL UNIQUE,
                    mock_credits INTEGER NOT NULL DEFAULT 0,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
            """))

            # Create exams table
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.exams (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    title_en VARCHAR(255) NOT NULL,
                    duration_minutes INTEGER NOT NULL DEFAULT 60,
                    total_marks NUMERIC(6, 2) NOT NULL DEFAULT 100.0,
                    is_published BOOLEAN NOT NULL DEFAULT TRUE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
                );
            """))

            # Seed sample user & exam
            user_id = uuid.uuid4()
            exam_id = uuid.uuid4()
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.users (id, email, mock_credits) VALUES
                ('{user_id}', 'guesttester@example.com', 20);
            """))
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.exams (id, title_en) VALUES
                ('{exam_id}', 'Mock Exam for Guest Trial');
            """))

            # Seed alembic_version at 20261116_0008
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.alembic_version (
                    version_num VARCHAR(32) PRIMARY KEY
                );
            """))
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.alembic_version (version_num) VALUES ('20261116_0008');
            """))

        # Configure Alembic
        backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        ini_path = os.path.join(backend_dir, "alembic.ini")
        alembic_cfg = Config(ini_path)
        alembic_cfg.set_main_option("script_location", os.path.join(backend_dir, "alembic"))
        alembic_cfg.cmd_opts = type("CmdOpts", (), {"x": [f"schema={test_schema}"]})()
        os.environ["ALEMBIC_SCHEMA"] = test_schema

        # Step 2: Upgrade to 20261116_0009
        print(f"\n2. Upgrading isolated schema: 20261116_0008 -> 20261116_0009...")
        await asyncio.to_thread(command.upgrade, alembic_cfg, "20261116_0009")
        print("   ✓ Upgrade to 20261116_0009 succeeded!")

        # Step 3: Test that guest_trials table is in place and enforces constraints
        print(f"\n3. Verifying constraints and indexes in {test_schema}.guest_trials...")
        async with main_engine.begin() as conn:
            token_hash = uuid.uuid4().hex + uuid.uuid4().hex  # 64 chars

            # 3.1 Insert valid guest trial
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.guest_trials (
                    id, token_hash, exam_id, status, ip_address, user_agent, created_at, updated_at
                ) VALUES (
                    gen_random_uuid(), '{token_hash}', '{exam_id}', 'IN_PROGRESS', '127.0.0.1', 'Mozilla/5.0', NOW(), NOW()
                );
            """))
            print("   ✓ Valid guest trial row inserted successfully!")

            # 3.2 Duplicate token_hash rejected by unique constraint
            duplicate_rejected = False
            try:
                async with conn.begin_nested():
                    await conn.execute(sa.text(f"""
                        INSERT INTO {test_schema}.guest_trials (
                            id, token_hash, exam_id, status, created_at, updated_at
                        ) VALUES (
                            gen_random_uuid(), '{token_hash}', '{exam_id}', 'IN_PROGRESS', NOW(), NOW()
                        );
                    """))
            except Exception as e:
                assert "unique" in str(e).lower() or "ix_guest_trials_token_hash" in str(e)
                duplicate_rejected = True

            assert duplicate_rejected, "Expected unique constraint violation for duplicate token_hash!"
            print("   ✓ Unique constraint uq/ix_guest_trials_token_hash correctly rejected duplicate token_hash!")

            # 3.3 Invalid status rejected by check constraint
            invalid_status_rejected = False
            try:
                async with conn.begin_nested():
                    another_hash = uuid.uuid4().hex + uuid.uuid4().hex
                    await conn.execute(sa.text(f"""
                        INSERT INTO {test_schema}.guest_trials (
                            id, token_hash, exam_id, status, created_at, updated_at
                        ) VALUES (
                            gen_random_uuid(), '{another_hash}', '{exam_id}', 'MALICIOUS_STATUS', NOW(), NOW()
                        );
                    """))
            except Exception as e:
                assert "ck_guest_trials_status" in str(e) or "check" in str(e).lower()
                invalid_status_rejected = True

            assert invalid_status_rejected, "Expected check constraint violation for invalid status!"
            print("   ✓ Check constraint ck_guest_trials_status correctly rejected invalid status!")

        # Step 4: Test Downgrade 20261116_0009 -> 20261116_0008
        print(f"\n4. Testing downgrade: 20261116_0009 -> 20261116_0008...")
        await asyncio.to_thread(command.downgrade, alembic_cfg, "20261116_0008")
        print("   ✓ Downgrade command succeeded!")

        async with main_engine.begin() as conn:
            # Verify table guest_trials dropped
            res = await conn.execute(sa.text(f"""
                SELECT EXISTS (
                    SELECT FROM information_schema.tables 
                    WHERE table_schema = '{test_schema}' AND table_name = 'guest_trials'
                );
            """))
            table_exists = res.scalar()
            assert not table_exists, f"Expected {test_schema}.guest_trials to be dropped!"
            print("   ✓ Confirmed guest_trials table was cleanly dropped on downgrade!")

            # Verify alembic_version returned to 20261116_0008
            res = await conn.execute(sa.text(f"SELECT version_num FROM {test_schema}.alembic_version;"))
            ver = res.scalar()
            assert ver == "20261116_0008", f"Expected version 20261116_0008, got {ver}"
            print(f"   ✓ Version correctly restored to {ver}!")

        # Step 5: Test re-upgrade to 20261116_0009
        print(f"\n5. Testing re-upgrade: 20261116_0008 -> 20261116_0009...")
        await asyncio.to_thread(command.upgrade, alembic_cfg, "20261116_0009")
        print("   ✓ Re-upgrade succeeded!")

        print("\n==================================================================")
        print("ALL ISOLATED ALEMBIC TESTS PASSED FOR 20261116_0009!")
        print("==================================================================")

    finally:
        # Cleanup isolated schema
        print(f"\nCleaning up isolated schema {test_schema}...")
        try:
            async with main_engine.begin() as conn:
                await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {test_schema} CASCADE;"))
                await conn.execute(sa.text("SET search_path TO \"$user\", public;"))
            print("   ✓ Isolated schema cleaned up successfully!")
        except Exception as e:
            print(f"   Warning during cleanup: {e}")
        await main_engine.dispose()


if __name__ == "__main__":
    asyncio.run(run_guest_trial_alembic_isolation_suite())

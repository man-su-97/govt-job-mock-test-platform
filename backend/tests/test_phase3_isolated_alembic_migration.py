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


async def run_phase3_alembic_isolation_suite():
    print("\n==================================================================")
    print("STARTING ISOLATED ALEMBIC MIGRATION TEST SUITE (20261116_0007 -> 20261116_0008)")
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

            # Seed sample user
            user_id = uuid.uuid4()
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.users (id, email, mock_credits) VALUES
                ('{user_id}', 'student1@example.com', 20);
            """))

            # Seed alembic_version at 20261115_0006
            await conn.execute(sa.text(f"""
                CREATE TABLE {test_schema}.alembic_version (
                    version_num VARCHAR(32) PRIMARY KEY
                );
            """))
            await conn.execute(sa.text(f"""
                INSERT INTO {test_schema}.alembic_version (version_num) VALUES ('20261115_0006');
            """))

        # Configure Alembic
        backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        ini_path = os.path.join(backend_dir, "alembic.ini")
        alembic_cfg = Config(ini_path)
        alembic_cfg.set_main_option("script_location", os.path.join(backend_dir, "alembic"))
        alembic_cfg.cmd_opts = type("CmdOpts", (), {"x": [f"schema={test_schema}"]})()
        os.environ["ALEMBIC_SCHEMA"] = test_schema

        # Step 3: Upgrade to 20261116_0007 (Phase 1)
        print(f"\n3. Upgrading isolated schema: 20261115_0006 -> 20261116_0007...")
        await asyncio.to_thread(command.upgrade, alembic_cfg, "20261116_0007")
        print("   ✓ Upgrade to 20261116_0007 succeeded!")

        # Step 4: Upgrade to 20261116_0008 (Hardened constraint)
        print(f"\n4. Upgrading isolated schema: 20261116_0007 -> 20261116_0008...")
        await asyncio.to_thread(command.upgrade, alembic_cfg, "20261116_0008")
        print("   ✓ Upgrade to 20261116_0008 succeeded!")

        # Step 5: Test that the hardened constraint is in place and enforces URL security
        print(f"\n5. Verifying database-level constraint enforcement in {test_schema}.promotional_banners...")
        async with main_engine.begin() as conn:
            valid_routes = [
                "/dashboard",
                "/dashboard?tab=mocks",
                "/exams",
                "/exams/wbcs-prelims",
                "/exams/wbcs-prelims?year=2026",
                "/profile",
                "/#redeem",
                "/#redeem-holi",
            ]
            for v in valid_routes:
                await conn.execute(sa.text(f"""
                    INSERT INTO {test_schema}.promotional_banners (
                        id, title, message_en, cta_link, starts_at, ends_at
                    ) VALUES (
                        gen_random_uuid(), 'Test Banner', 'Test', '{v}', NOW(), NOW() + INTERVAL '1 day'
                    );
                """))
            print(f"   ✓ All {len(valid_routes)} valid routes accepted by PostgreSQL!")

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
            ]
            rejected = 0
            for inv in malicious_routes:
                try:
                    async with conn.begin_nested():
                        await conn.execute(sa.text(f"""
                            INSERT INTO {test_schema}.promotional_banners (
                                id, title, message_en, cta_link, starts_at, ends_at
                            ) VALUES (
                                gen_random_uuid(), 'Evil Banner', 'Test', '{inv}', NOW(), NOW() + INTERVAL '1 day'
                            );
                        """))
                    print(f"   FAILED: Route was accepted: {inv}")
                except Exception as e:
                    assert "ck_banners_exact_internal_route" in str(e) or "check" in str(e).lower()
                    rejected += 1

            assert rejected == len(malicious_routes), f"Expected {len(malicious_routes)} rejections, got {rejected}"
            print(f"   ✓ All {rejected}/{len(malicious_routes)} malicious/traversal routes blocked by ck_banners_exact_internal_route!")

        # Step 6: Test Downgrade 20261116_0008 -> 20261116_0007
        print(f"\n6. Testing Downgrade: 20261116_0008 -> 20261116_0007...")
        await asyncio.to_thread(command.downgrade, alembic_cfg, "20261116_0007")
        print("   ✓ Downgrade from 20261116_0008 to 20261116_0007 succeeded!")

        print("\n==================================================================")
        print("ALL ISOLATED ALEMBIC 20261116_0008 MIGRATION TESTS PASSED PERFECTLY!")
        print("==================================================================\n")

    finally:
        # Always clean up isolated schema
        print(f"Cleaning up isolated disposable schema: {test_schema}...")
        os.environ.pop("ALEMBIC_TEST_SCHEMA", None)
        async with main_engine.begin() as conn:
            await conn.execute(sa.text(f"DROP SCHEMA IF EXISTS {test_schema} CASCADE;"))
        await main_engine.dispose()
        print(f"Schema {test_schema} deleted completely.")


if __name__ == "__main__":
    asyncio.run(run_phase3_alembic_isolation_suite())

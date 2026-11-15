"""
Robust Migration Script: Local Docker Postgres -> Supabase Cloud Postgres
Performs clean, lossless, dependency-ordered data replication using SQLAlchemy table reflection.
"""
import asyncio
import os
import sys

# Ensure application root is in sys.path
for candidate in [
    "/app",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..")),
    os.getcwd(),
]:
    if os.path.isdir(candidate) and candidate not in sys.path:
        sys.path.insert(0, candidate)

from sqlalchemy.ext.asyncio import create_async_engine
from sqlalchemy import MetaData, Table, select, text
from app.core.config import settings

LOCAL_URL = os.getenv("LOCAL_DATABASE_URL", "postgresql+asyncpg://postgres:postgrespassword@db:5432/wb_mock_db")
REMOTE_URL = settings.DATABASE_URL

TABLES_IN_ORDER = [
    "users",
    "exam_categories",
    "subjects",
    "topics",
    "exams",
    "questions",
    "question_revisions",
    "question_options",
    "exam_questions",
    "exam_attempts",
    "attempt_answers",
    "attempt_results",
    "exam_processing_queue",
    "alembic_version",
]

async def migrate():
    print("=" * 65)
    print("STARTING LOCAL TO SUPABASE DATABASE MIGRATION")
    print("=" * 65)
    print(f"Source DB: {LOCAL_URL}")
    print(f"Target DB: {REMOTE_URL[:40]}... (Supabase)")
    print("-" * 65)

    local_engine = create_async_engine(
        LOCAL_URL,
        connect_args={"server_settings": {"client_encoding": "utf8"}}
    )
    remote_engine = create_async_engine(
        REMOTE_URL,
        connect_args={
            "ssl": "require",
            "statement_cache_size": 0,
            "server_settings": {"client_encoding": "utf8"},
        }
    )

    try:
        # Step 1: Read all data from local DB
        data_store = {}
        async with local_engine.connect() as l_conn:
            print("\n[1/4] Reading data from local database...")
            for table_name in TABLES_IN_ORDER:
                res = await l_conn.execute(text(f"SELECT * FROM {table_name}"))
                keys = res.keys()
                rows = [dict(zip(keys, row)) for row in res.fetchall()]
                data_store[table_name] = rows
                print(f"  - {table_name:<25}: {len(rows)} rows read")

        # Step 2: Clean existing remote tables (in reverse dependency order)
        async with remote_engine.begin() as r_conn:
            print("\n[2/4] Truncating remote Supabase tables...")
            tables_to_truncate = [t for t in reversed(TABLES_IN_ORDER) if t != "alembic_version"]
            truncate_stmt = f"TRUNCATE TABLE {', '.join(tables_to_truncate)} CASCADE;"
            await r_conn.execute(text(truncate_stmt))
            await r_conn.execute(text("TRUNCATE TABLE alembic_version;"))
            print("  ✓ All remote tables cleared cleanly.")

        # Step 3: Reflect schema and insert data into remote tables
        print("\n[3/4] Migrating records into Supabase...")
        meta = MetaData()
        async with remote_engine.connect() as r_conn:
            await r_conn.run_sync(meta.reflect, only=TABLES_IN_ORDER)

        async with remote_engine.begin() as r_conn:
            for table_name in TABLES_IN_ORDER:
                rows = data_store[table_name]
                if not rows:
                    print(f"  - {table_name:<25}: 0 rows (skipping)")
                    continue

                target_table = meta.tables[table_name]

                # Chunk insert for stability
                chunk_size = 100
                total_inserted = 0
                for i in range(0, len(rows), chunk_size):
                    chunk = rows[i:i + chunk_size]
                    await r_conn.execute(target_table.insert(), chunk)
                    total_inserted += len(chunk)

                print(f"  ✓ {table_name:<25}: {total_inserted} rows inserted successfully")

        # Step 4: Verification
        print("\n[4/4] Verifying row counts on Supabase...")
        async with remote_engine.connect() as r_conn:
            all_matched = True
            for table_name in TABLES_IN_ORDER:
                expected = len(data_store[table_name])
                res = await r_conn.execute(text(f"SELECT COUNT(*) FROM {table_name}"))
                actual = res.scalar()
                status = "MATCH" if expected == actual else "MISMATCH"
                if status == "MISMATCH":
                    all_matched = False
                print(f"  - {table_name:<25}: Expected={expected:<5} Actual={actual:<5} [{status}]")

            if all_matched:
                print("\n SUCCESS! All tables migrated and verified 100% cleanly!")
            else:
                print("\n WARNING: Some row counts did not match expected counts.")

    finally:
        await local_engine.dispose()
        await remote_engine.dispose()

if __name__ == "__main__":
    asyncio.run(migrate())

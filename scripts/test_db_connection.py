"""
Database Connection & Schema Diagnostics Script
Run via:
    docker compose exec backend python /app/scripts/test_db_connection.py
    # or on host:
    python3 scripts/test_db_connection.py
"""
import asyncio
import os
import re
import sys

# Ensure application root is in sys.path (supporting both host and docker container environments)
for candidate in [
    "/app",
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "backend")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..")),
    os.getcwd(),
]:
    if os.path.isdir(candidate) and candidate not in sys.path:
        sys.path.insert(0, candidate)

from sqlalchemy import text
from app.core.config import settings
from app.db.session import engine


async def check_connection():
    masked_url = re.sub(r":([^@]+)@", ":****@", settings.DATABASE_URL)
    print("=" * 60)
    print("DATABASE CONNECTION DIAGNOSTICS")
    print("=" * 60)
    print(f"Target URL: {masked_url}")

    is_supabase = "supabase" in settings.DATABASE_URL.lower()
    is_local = "db:5432" in settings.DATABASE_URL or "localhost:5432" in settings.DATABASE_URL
    print(f"Detected Target: {'SUPABASE CLOUD' if is_supabase else ('LOCAL DOCKER POSTGRES' if is_local else 'CUSTOM REMOTE')}")
    print("-" * 60)

    try:
        async with engine.connect() as conn:
            # 1. Basic Server Information
            res = await conn.execute(text("SELECT current_database(), current_user, version();"))
            db_name, user_name, ver = res.fetchone()
            print(f" Connected successfully!")
            print(f"  - Database: {db_name}")
            print(f"  - User:     {user_name}")
            print(f"  - Version:  {ver[:60]}...")

            # 2. Existing Public Tables
            tables_res = await conn.execute(
                text("SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;")
            )
            tables = [r[0] for r in tables_res.fetchall()]
            print(f"\nPublic Tables in Database ({len(tables)} found):")
            if tables:
                print("  " + ", ".join(tables))
            else:
                print("  (No tables found - Database is brand new and empty)")

            # 3. Check Users Table Columns
            if "users" in tables:
                col_res = await conn.execute(
                    text("SELECT column_name FROM information_schema.columns WHERE table_name = 'users' ORDER BY ordinal_position;")
                )
                columns = [r[0] for r in col_res.fetchall()]
                print(f"\nColumns in 'users' table ({len(columns)}):")
                print("  " + ", ".join(columns))
                has_phone = "phone_number" in columns
                has_credits = "mock_credits" in columns
                print(f"  - Has phone_number: {'YES' if has_phone else 'NO (Needs ALTER TABLE)'}")
                print(f"  - Has mock_credits: {'YES' if has_credits else 'NO (Needs ALTER TABLE)'}")

    except Exception as e:
        print(f" Connection FAILED!")
        print(f"Error Type: {type(e).__name__}")
        print(f"Error Details: {e}")
        print("\nTroubleshooting Tips:")
        if "password authentication failed" in str(e).lower():
            print("  - Password in DATABASE_URL is incorrect or contains unescaped special characters (@, #, %, ?).")
        elif "could not translate host name" in str(e).lower() or "name resolution" in str(e).lower():
            print("  - DNS resolution failure. Check Supabase pooler host spelling.")
        elif "connection refused" in str(e).lower():
            print("  - Port 6543 unreachable or connection blocked by firewall.")
    print("=" * 60)


if __name__ == "__main__":
    asyncio.run(check_connection())

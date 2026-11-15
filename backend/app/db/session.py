from typing import AsyncGenerator
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import settings

# Normalize DATABASE_URL for asyncpg driver (e.g. Supabase, Render, Neon deliver "postgres://" or "postgresql://")
database_url = settings.DATABASE_URL
if database_url.startswith("postgres://"):
    database_url = database_url.replace("postgres://", "postgresql+asyncpg://", 1)
elif database_url.startswith("postgresql://") and not database_url.startswith("postgresql+asyncpg://"):
    database_url = database_url.replace("postgresql://", "postgresql+asyncpg://", 1)

# Clean query parameters incompatible with asyncpg and detect SSL requirements
ssl_required = False
if "?" in database_url:
    base_part, query_part = database_url.split("?", 1)
    filtered_params = []
    for param in query_part.split("&"):
        if param.startswith("sslmode=") or param.startswith("ssl="):
            if any(val in param.lower() for val in ["require", "verify-ca", "verify-full", "true", "1"]):
                ssl_required = True
        else:
            filtered_params.append(param)
    database_url = f"{base_part}?{'&'.join(filtered_params)}" if filtered_params else base_part

# Automatic SSL requirement for known cloud PostgreSQL providers (Supabase, Neon, Render, Railway)
if any(cloud_host in database_url.lower() for cloud_host in ["supabase.co", "pooler.supabase.com", "neon.tech", "render.com", "railway.app"]):
    ssl_required = True

# Detect connection pooler (e.g., Supabase PgBouncer on port 6543 or pooler subdomains)
is_pooler = any(p in database_url.lower() for p in ["supabase", "pooler.supabase.com", ":6543", "pgbouncer=true"])

# Explicit UTF-8 client encoding to prevent Bengali conjunct (যুক্তাক্ষর) corruption
connect_args = {}
if "postgresql" in database_url:
    connect_args = {
        "server_settings": {
            "client_encoding": "utf8",
        }
    }
    if ssl_required:
        connect_args["ssl"] = "require"
    if is_pooler:
        # Disable prepared statement caching in asyncpg and SQLAlchemy when connecting via PgBouncer / Transaction Pooler
        connect_args["statement_cache_size"] = 0

# High Write Concurrency Engine Pool Configuration (burst capacity for mass submissions)
engine_kwargs = {
    "echo": False,
    "future": True,
    "pool_pre_ping": True,
    "connect_args": connect_args,
}

if "postgresql" in database_url:
    engine_kwargs.update({
        "pool_size": 25,
        "max_overflow": 50,
        "pool_timeout": 15.0,
        "pool_recycle": 1800,
    })

engine = create_async_engine(
    database_url,
    **engine_kwargs,
)

async_session_factory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autocommit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_factory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise
        finally:
            await session.close()

import asyncio
from logging.config import fileConfig
import os
import sys

from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from alembic import context

# Append current directory and backend directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from app.core.config import settings
from app.db.base import Base
import app.db.models  # Ensure all models are registered with Base.metadata

# this is the Alembic Config object, which provides
# access to the values within the .ini file in use.
config = context.config

# Interpret the config file for Python logging.
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata

# Set database URL dynamically from environment settings
raw_url = settings.DATABASE_URL
if raw_url.startswith("postgres://"):
    raw_url = raw_url.replace("postgres://", "postgresql+asyncpg://", 1)
elif raw_url.startswith("postgresql://") and not raw_url.startswith("postgresql+asyncpg://"):
    raw_url = raw_url.replace("postgresql://", "postgresql+asyncpg://", 1)

# Clean query parameters incompatible with asyncpg
if "?" in raw_url:
    base_part, query_part = raw_url.split("?", 1)
    filtered_params = [
        p for p in query_part.split("&")
        if not p.startswith("sslmode=") and not p.startswith("ssl=")
    ]
    raw_url = f"{base_part}?{'&'.join(filtered_params)}" if filtered_params else base_part

config.set_main_option("sqlalchemy.url", raw_url)


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url = config.get_main_option("sqlalchemy.url")
    x_args = context.get_x_argument(as_dictionary=True)
    target_schema = x_args.get("schema") or os.environ.get("ALEMBIC_SCHEMA")
    configure_kwargs = {
        "url": url,
        "target_metadata": target_metadata,
        "literal_binds": True,
        "dialect_opts": {"paramstyle": "named"},
    }
    if target_schema:
        configure_kwargs["version_table_schema"] = target_schema

    context.configure(**configure_kwargs)

    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
    x_args = context.get_x_argument(as_dictionary=True)
    target_schema = x_args.get("schema") or os.environ.get("ALEMBIC_SCHEMA")
    if target_schema:
        context.configure(
            connection=connection,
            target_metadata=target_metadata,
            version_table_schema=target_schema,
        )
    else:
        context.configure(connection=connection, target_metadata=target_metadata)

    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
    """In this scenario we need to create an Engine and associate a connection with the context."""
    alembic_connect_args = {}
    if any(h in raw_url.lower() for h in ["supabase", "pooler.supabase.com", "neon.tech", "render.com", "railway.app"]):
        alembic_connect_args["ssl"] = "require"
    if any(p in raw_url.lower() for p in ["supabase", "pooler.supabase.com", ":6543", "pgbouncer=true"]):
        alembic_connect_args["statement_cache_size"] = 0

    x_args = context.get_x_argument(as_dictionary=True)
    target_schema = x_args.get("schema") or os.environ.get("ALEMBIC_SCHEMA")
    if target_schema:
        alembic_connect_args["server_settings"] = {"search_path": target_schema}

    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=alembic_connect_args,
    )

    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)

    await connectable.dispose()


def run_migrations_online() -> None:
    """Run migrations in 'online' mode."""
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()

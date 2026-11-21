"""add_last_login_at_and_auth_events

Revision ID: 20261121_0013
Revises: 20261121_0012
Create Date: 2026-11-21 21:00:00.000000

Objective:
1. Add last_login_at column to users table (TIMESTAMPTZ, nullable).
2. Create lightweight auth_events table to record student login/signup telemetry:
   - id (UUID, PK)
   - event_type (VARCHAR(32), NOT NULL)
   - email (VARCHAR(255), NOT NULL)
   - ip_address (VARCHAR(45), nullable)
   - failure_reason (VARCHAR(255), nullable)
   - created_at (TIMESTAMPTZ, default now)
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261121_0013'
down_revision: Union[str, None] = '20261121_0012'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ;"
        )
    )
    conn.execute(
        sa.text(
            """
            CREATE TABLE IF NOT EXISTS auth_events (
                id UUID PRIMARY KEY,
                event_type VARCHAR(32) NOT NULL,
                email VARCHAR(255) NOT NULL,
                ip_address VARCHAR(45),
                failure_reason VARCHAR(255),
                created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """
        )
    )
    conn.execute(
        sa.text(
            "CREATE INDEX IF NOT EXISTS ix_auth_events_created_at ON auth_events (created_at DESC);"
        )
    )
    conn.execute(
        sa.text(
            "CREATE INDEX IF NOT EXISTS ix_auth_events_event_type ON auth_events (event_type);"
        )
    )
    conn.execute(
        sa.text(
            "CREATE INDEX IF NOT EXISTS ix_auth_events_email ON auth_events (email);"
        )
    )


def downgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "ALTER TABLE users DROP COLUMN IF EXISTS last_login_at;"
        )
    )
    conn.execute(
        sa.text(
            "DROP TABLE IF EXISTS auth_events;"
        )
    )

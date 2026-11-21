"""add_is_active_to_users

Revision ID: 20261121_0014
Revises: 20261121_0013
Create Date: 2026-11-21 21:40:00.000000

Objective:
1. Add is_active column to users table (BOOLEAN, default TRUE, not null).
2. Allows administrative suspension and reactivation of user accounts.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261121_0014'
down_revision: Union[str, None] = '20261121_0013'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;"
        )
    )


def downgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text("ALTER TABLE users DROP COLUMN IF EXISTS is_active;")
    )

"""add_scheduled_live_event_fields_to_exams

Revision ID: 20261121_0012
Revises: 20261116_0011
Create Date: 2026-11-21 17:40:00.000000

Objective:
Add real database fields to the exams table for scheduled live coaching and mega mock events:
- is_scheduled_event (BOOLEAN, default=False)
- scheduled_start_at (TIMESTAMPTZ, nullable)
- scheduled_end_at (TIMESTAMPTZ, nullable)
- syllabus_notes (TEXT, nullable)
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261121_0012'
down_revision: Union[str, None] = '20261116_0011'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS is_scheduled_event BOOLEAN DEFAULT FALSE;"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS scheduled_start_at TIMESTAMPTZ;"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS scheduled_end_at TIMESTAMPTZ;"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE exams ADD COLUMN IF NOT EXISTS syllabus_notes TEXT;"
        )
    )


def downgrade() -> None:
    conn = op.get_bind()
    conn.execute(sa.text("ALTER TABLE exams DROP COLUMN IF EXISTS syllabus_notes;"))
    conn.execute(sa.text("ALTER TABLE exams DROP COLUMN IF EXISTS scheduled_end_at;"))
    conn.execute(sa.text("ALTER TABLE exams DROP COLUMN IF EXISTS scheduled_start_at;"))
    conn.execute(sa.text("ALTER TABLE exams DROP COLUMN IF EXISTS is_scheduled_event;"))

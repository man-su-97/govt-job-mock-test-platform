"""create_guest_trials_table

Revision ID: 20261116_0009
Revises: 20261116_0008
Create Date: 2026-11-16 16:00:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261116_0009'
down_revision: Union[str, None] = '20261116_0008'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        existing_tables = insp.get_table_names()
    except Exception:
        existing_tables = []

    if 'guest_trials' not in existing_tables:
        op.create_table(
            'guest_trials',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column('token_hash', sa.String(length=64), nullable=False),
            sa.Column('exam_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('exams.id', ondelete='RESTRICT'), nullable=False),
            sa.Column('status', sa.String(length=32), server_default='IN_PROGRESS', nullable=False),
            sa.Column('ip_address', sa.String(length=45), nullable=True),
            sa.Column('user_agent', sa.String(length=512), nullable=True),
            sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('claimed_by_user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.CheckConstraint(
                "status IN ('IN_PROGRESS', 'COMPLETED')",
                name='ck_guest_trials_status'
            ),
        )
        op.create_index('ix_guest_trials_token_hash', 'guest_trials', ['token_hash'], unique=True)
        op.create_index('ix_guest_trials_ip_created', 'guest_trials', ['ip_address', 'created_at'])
        op.create_index('ix_guest_trials_exam_created', 'guest_trials', ['exam_id', 'created_at'])


def downgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        existing_tables = insp.get_table_names()
    except Exception:
        existing_tables = []

    if 'guest_trials' in existing_tables:
        op.drop_table('guest_trials')

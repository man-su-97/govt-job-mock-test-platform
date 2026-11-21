"""add_attempt_mode_to_exam_attempts

Revision ID: 20261116_0010
Revises: 20261116_0009
Create Date: 2026-11-16 19:50:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261116_0010'
down_revision: Union[str, None] = '20261116_0009'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        columns = [c['name'] for c in insp.get_columns('exam_attempts')]
    except Exception:
        columns = []

    if 'attempt_mode' not in columns:
        op.add_column(
            'exam_attempts',
            sa.Column(
                'attempt_mode',
                sa.String(32),
                nullable=False,
                server_default='EXAM',
            ),
        )

    try:
        existing_indices = [idx['name'] for idx in insp.get_indexes('exam_attempts')]
    except Exception:
        existing_indices = []

    if 'ix_exam_attempts_exam_id_mode' not in existing_indices:
        op.create_index(
            'ix_exam_attempts_exam_id_mode',
            'exam_attempts',
            ['exam_id', 'attempt_mode'],
        )


def downgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        existing_indices = [idx['name'] for idx in insp.get_indexes('exam_attempts')]
        columns = [c['name'] for c in insp.get_columns('exam_attempts')]
    except Exception:
        existing_indices = []
        columns = []

    if 'ix_exam_attempts_exam_id_mode' in existing_indices:
        op.drop_index('ix_exam_attempts_exam_id_mode', table_name='exam_attempts')

    if 'attempt_mode' in columns:
        op.drop_column('exam_attempts', 'attempt_mode')

"""add_exam_ai_processing_status

Revision ID: 20261114_0003
Revises: 20261114_0002
Create Date: 2026-11-14 10:41:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261114_0003'
down_revision: Union[str, None] = '20261114_0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'exams',
        sa.Column('ai_processing_status', sa.String(32), nullable=False, server_default='NONE')
    )
    op.add_column(
        'exams',
        sa.Column('ai_total_questions', sa.Integer(), nullable=False, server_default='0')
    )
    op.add_column(
        'exams',
        sa.Column('ai_processed_questions', sa.Integer(), nullable=False, server_default='0')
    )


def downgrade() -> None:
    op.drop_column('exams', 'ai_processed_questions')
    op.drop_column('exams', 'ai_total_questions')
    op.drop_column('exams', 'ai_processing_status')

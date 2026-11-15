"""add_scoring_snapshot_and_test_versioning

Revision ID: 20261114_0001
Revises: None
Create Date: 2026-11-14 07:30:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261114_0001'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # 1. Add versioning column to exams
    op.add_column('exams', sa.Column('version', sa.Integer(), nullable=False, server_default='1'))

    # 2. Add exam_version and scoring_snapshot to exam_attempts
    op.add_column('exam_attempts', sa.Column('exam_version', sa.Integer(), nullable=False, server_default='1'))
    op.add_column('exam_attempts', sa.Column('scoring_snapshot', sa.JSON(), nullable=True))

    # 3. Create high-concurrency indexes for mass submissions
    op.create_index('ix_exam_attempts_exam_status', 'exam_attempts', ['exam_id', 'status'], unique=False)
    op.create_index('ix_attempt_results_score', 'attempt_results', [sa.text('score DESC')], unique=False)
    op.create_index('ix_attempt_answers_attempt_q', 'attempt_answers', ['attempt_id', 'question_id'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_attempt_answers_attempt_q', table_name='attempt_answers')
    op.drop_index('ix_attempt_results_score', table_name='attempt_results')
    op.drop_index('ix_exam_attempts_exam_status', table_name='exam_attempts')
    op.drop_column('exam_attempts', 'scoring_snapshot')
    op.drop_column('exam_attempts', 'exam_version')
    op.drop_column('exams', 'version')

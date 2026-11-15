"""add_exam_processing_queue

Revision ID: 20261114_0004
Revises: 20261114_0003
Create Date: 2026-11-14 10:55:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261114_0004'
down_revision: Union[str, None] = '20261114_0003'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'exam_processing_queue',
        sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
        sa.Column('exam_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('exams.id', ondelete='CASCADE'), nullable=False),
        sa.Column('status', sa.String(32), nullable=False, server_default='PENDING'),
        sa.Column('error_log', sa.Text(), nullable=True),
        sa.Column('explicit_api_key', sa.String(255), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.text('now()')),
    )
    op.create_index('ix_exam_processing_queue_exam_id', 'exam_processing_queue', ['exam_id'])
    op.create_index('ix_exam_processing_queue_status', 'exam_processing_queue', ['status'])
    op.create_index('ix_exam_processing_queue_created_at', 'exam_processing_queue', ['created_at'])


def downgrade() -> None:
    op.drop_index('ix_exam_processing_queue_created_at', table_name='exam_processing_queue')
    op.drop_index('ix_exam_processing_queue_status', table_name='exam_processing_queue')
    op.drop_index('ix_exam_processing_queue_exam_id', table_name='exam_processing_queue')
    op.drop_table('exam_processing_queue')

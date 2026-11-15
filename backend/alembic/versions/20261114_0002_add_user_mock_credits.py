"""add_user_mock_credits

Revision ID: 20261114_0002
Revises: 20261114_0001
Create Date: 2026-11-14 10:30:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261114_0002'
down_revision: Union[str, None] = '20261114_0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'users',
        sa.Column('mock_credits', sa.Integer(), nullable=False, server_default='20')
    )


def downgrade() -> None:
    op.drop_column('users', 'mock_credits')

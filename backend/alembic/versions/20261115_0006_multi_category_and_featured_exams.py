"""multi_category_and_featured_exams

Revision ID: 20261115_0006
Revises: 20261114_0005
Create Date: 2026-11-15 10:15:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261115_0006'
down_revision: Union[str, None] = '20261114_0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    insp = sa.inspect(conn)

    # 1. Make name_bn optional on exam_categories
    op.alter_column(
        'exam_categories',
        'name_bn',
        existing_type=sa.String(length=255),
        nullable=True
    )

    # 2. Add is_featured flag to exams if not exists
    exam_cols = [c['name'] for c in insp.get_columns('exams')]
    if 'is_featured' not in exam_cols:
        op.add_column(
            'exams',
            sa.Column('is_featured', sa.Boolean(), server_default=sa.text('false'), nullable=False)
        )

    # 3. Allow category_id on exams to be nullable for flexible decoupling
    op.alter_column(
        'exams',
        'category_id',
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=True
    )

    # 4. Create many-to-many association table if not exists
    tables = insp.get_table_names()
    if 'exam_category_associations' not in tables:
        op.create_table(
            'exam_category_associations',
            sa.Column(
                'exam_id',
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey('exams.id', ondelete='CASCADE'),
                primary_key=True,
                nullable=False
            ),
            sa.Column(
                'category_id',
                postgresql.UUID(as_uuid=True),
                sa.ForeignKey('exam_categories.id', ondelete='CASCADE'),
                primary_key=True,
                nullable=False
            ),
        )

    # 5. Data Migration: Preserve all existing single-category relationships
    op.execute("""
        INSERT INTO exam_category_associations (exam_id, category_id)
        SELECT id, category_id FROM exams
        WHERE category_id IS NOT NULL
        ON CONFLICT DO NOTHING;
    """)


def downgrade() -> None:
    # Drop association table
    op.execute("DROP TABLE IF EXISTS exam_category_associations;")

    # Remove is_featured column
    op.drop_column('exams', 'is_featured')

    # Revert category_id to NOT NULL
    op.alter_column(
        'exams',
        'category_id',
        existing_type=postgresql.UUID(as_uuid=True),
        nullable=False
    )

    # Revert name_bn to NOT NULL (fill nulls with name_en before making not null)
    op.execute("UPDATE exam_categories SET name_bn = name_en WHERE name_bn IS NULL")
    op.alter_column(
        'exam_categories',
        'name_bn',
        existing_type=sa.String(length=255),
        nullable=False
    )

"""harden_promotional_banner_cta_traversal

Revision ID: 20261116_0008
Revises: 20261116_0007
Create Date: 2026-11-16 13:00:00.000000
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

# revision identifiers, used by Alembic.
revision: str = '20261116_0008'
down_revision: Union[str, None] = '20261116_0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


HARDENED_CONSTRAINT_SQL = """
(
    cta_link NOT LIKE '%..%'
    AND cta_link NOT ILIKE '%!%2e%' ESCAPE '!'
    AND cta_link NOT ILIKE '%!%2f%' ESCAPE '!'
    AND cta_link NOT ILIKE '%!%5c%' ESCAPE '!'
    AND POSITION('\\\\' IN cta_link) = 0
    AND cta_link NOT LIKE '//%'
    AND POSITION(':' IN cta_link) = 0
    AND (
        cta_link ~ '^/(dashboard|profile)([?#].*)?$'
        OR cta_link ~ '^/exams(/[\\w\\-]+)*([?#].*)?$'
        OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
    )
)
"""

ORIGINAL_CONSTRAINT_SQL = """
(
    cta_link ~ '^/(dashboard|exams|profile)([/?#][^\\\\:]*)?$'
    OR cta_link = '/dashboard'
    OR cta_link = '/exams'
    OR cta_link = '/profile'
    OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
)
"""


def upgrade() -> None:
    # 1. Drop existing constraint if it exists
    op.execute(
        "ALTER TABLE promotional_banners DROP CONSTRAINT IF EXISTS ck_banners_exact_internal_route;"
    )
    # 2. Add hardened constraint
    op.execute(
        f"ALTER TABLE promotional_banners ADD CONSTRAINT ck_banners_exact_internal_route CHECK {HARDENED_CONSTRAINT_SQL};"
    )


def downgrade() -> None:
    # Revert back to the 20261116_0007 constraint definition
    op.execute(
        "ALTER TABLE promotional_banners DROP CONSTRAINT IF EXISTS ck_banners_exact_internal_route;"
    )
    op.execute(
        f"ALTER TABLE promotional_banners ADD CONSTRAINT ck_banners_exact_internal_route CHECK {ORIGINAL_CONSTRAINT_SQL};"
    )

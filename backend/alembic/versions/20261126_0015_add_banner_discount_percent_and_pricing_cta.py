"""add_banner_discount_percent_and_pricing_cta

Revision ID: 20261126_0015
Revises: 20261121_0014
Create Date: 2026-11-26 15:00:00.000000

Objective:
1. Add discount_percent column (0-90, default 0) to promotional_banners.
2. Allow /pricing internal CTA links in ck_banners_exact_internal_route while retaining traversal/scheme protections.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "20261126_0015"
down_revision: Union[str, None] = "20261121_0014"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

UPDATED_ROUTE_CONSTRAINT_SQL = """
(
    cta_link NOT LIKE '%..%'
    AND cta_link NOT ILIKE '%!%2e%' ESCAPE '!'
    AND cta_link NOT ILIKE '%!%2f%' ESCAPE '!'
    AND cta_link NOT ILIKE '%!%5c%' ESCAPE '!'
    AND POSITION('\\\\' IN cta_link) = 0
    AND cta_link NOT LIKE '//%'
    AND POSITION(':' IN cta_link) = 0
    AND (
        cta_link ~ '^/(dashboard|profile|pricing)([?#].*)?$'
        OR cta_link ~ '^/exams(/[\\w\\-]+)*([?#].*)?$'
        OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
    )
)
"""

PREVIOUS_ROUTE_CONSTRAINT_SQL = """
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


def upgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners ADD COLUMN IF NOT EXISTS discount_percent INTEGER NOT NULL DEFAULT 0;"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners DROP CONSTRAINT IF EXISTS ck_banners_discount_percent;"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners ADD CONSTRAINT ck_banners_discount_percent CHECK (discount_percent >= 0 AND discount_percent <= 90);"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners DROP CONSTRAINT IF EXISTS ck_banners_exact_internal_route;"
        )
    )
    conn.execute(
        sa.text(
            f"ALTER TABLE promotional_banners ADD CONSTRAINT ck_banners_exact_internal_route CHECK {UPDATED_ROUTE_CONSTRAINT_SQL};"
        )
    )


def downgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners DROP CONSTRAINT IF EXISTS ck_banners_exact_internal_route;"
        )
    )
    conn.execute(
        sa.text(
            f"ALTER TABLE promotional_banners ADD CONSTRAINT ck_banners_exact_internal_route CHECK {PREVIOUS_ROUTE_CONSTRAINT_SQL};"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners DROP CONSTRAINT IF EXISTS ck_banners_discount_percent;"
        )
    )
    conn.execute(
        sa.text(
            "ALTER TABLE promotional_banners DROP COLUMN IF EXISTS discount_percent;"
        )
    )

"""create_subscription_plans_table

Revision ID: 20261126_0016
Revises: 20261126_0015
Create Date: 2026-11-26 15:10:00.000000

Objective:
1. Create subscription_plans table for Admin-managed plan pricing.
2. Seed default FREE_STARTER (₹0), MONTHLY_PRO (₹50), and ANNUAL_PASS (₹400) rows idempotently.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa


revision: str = "20261126_0016"
down_revision: Union[str, None] = "20261126_0015"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    conn.execute(
        sa.text(
            """
            CREATE TABLE IF NOT EXISTS subscription_plans (
                plan_code VARCHAR(32) PRIMARY KEY,
                name_en VARCHAR(64) NOT NULL,
                name_bn VARCHAR(64),
                tagline_en VARCHAR(255) NOT NULL,
                tagline_bn VARCHAR(255),
                base_price_inr INTEGER NOT NULL,
                duration_days INTEGER,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT ck_subscription_plans_code CHECK (plan_code IN ('FREE_STARTER', 'MONTHLY_PRO', 'ANNUAL_PASS')),
                CONSTRAINT ck_subscription_plans_non_negative_price CHECK (base_price_inr >= 0),
                CONSTRAINT ck_subscription_plans_duration CHECK (duration_days IS NULL OR duration_days > 0)
            );
            """
        )
    )
    conn.execute(
        sa.text(
            """
            INSERT INTO subscription_plans (
                plan_code, name_en, name_bn, tagline_en, tagline_bn, base_price_inr, duration_days, is_active
            ) VALUES
                ('FREE_STARTER', 'Free Starter', 'ফ্রি স্টার্টার', '25 Free Mocks on Signup', 'সাইন আপ করলে ২৫টি ফ্রি মক টেস্ট', 0, NULL, TRUE),
                ('MONTHLY_PRO', 'Monthly Pro', 'মান্থলি প্রো', 'Most Flexible Monthly Pack', 'মাসিক আনলিমিটেড প্যাক', 50, 30, TRUE),
                ('ANNUAL_PASS', 'Annual Pass', 'অ্যানুয়াল পাস', '1-Year Complete Prep (Best Value)', '১ বছরের পুরো প্রস্তুতি', 400, 365, TRUE)
            ON CONFLICT (plan_code) DO NOTHING;
            """
        )
    )


def downgrade() -> None:
    conn = op.get_bind()
    conn.execute(sa.text("DROP TABLE IF EXISTS subscription_plans;"))

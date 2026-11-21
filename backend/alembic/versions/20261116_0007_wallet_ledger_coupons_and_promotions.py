"""wallet_ledger_coupons_and_promotions

Revision ID: 20261116_0007
Revises: 20261115_0006
Create Date: 2026-11-16 09:30:00.000000
"""
import os
from typing import Sequence, Union
from alembic import op, context
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '20261116_0007'
down_revision: Union[str, None] = '20261115_0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    conn = op.get_bind()
    try:
        insp = sa.inspect(conn)
        existing_tables = insp.get_table_names()
    except Exception:
        existing_tables = []

    # 1. Create wallet_transactions table if not exists
    if 'wallet_transactions' not in existing_tables:
        op.create_table(
            'wallet_transactions',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
            sa.Column('amount', sa.Integer(), nullable=False),
            sa.Column('balance_before', sa.Integer(), nullable=False),
            sa.Column('balance_after', sa.Integer(), nullable=False),
            sa.Column('transaction_type', sa.String(length=32), nullable=False),
            sa.Column('reference_id', sa.String(length=128), nullable=True),
            sa.Column('idempotency_key', sa.String(length=128), nullable=True),
            sa.Column('description', sa.Text(), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.CheckConstraint('balance_after = balance_before + amount', name='ck_wallet_balance_math'),
            sa.CheckConstraint('balance_after >= 0', name='ck_wallet_non_negative'),
            sa.CheckConstraint(
                "transaction_type IN ('OPENING_BALANCE', 'SIGNUP_PROMOTION', 'MOCK_ATTEMPT_DEDUCTION', 'PROMOTIONAL_REWARD', 'ADMIN_ADJUSTMENT', 'PURCHASE', 'REFUND')",
                name='ck_wallet_transaction_type'
            ),
        )
        op.create_index('ix_wallet_transactions_idempotency_key', 'wallet_transactions', ['idempotency_key'], unique=True)
        op.create_index('ix_wallet_user_created', 'wallet_transactions', ['user_id', 'created_at'])
        op.create_index(
            'uq_wallet_one_opening_balance_per_user',
            'wallet_transactions',
            ['user_id'],
            unique=True,
            postgresql_where=sa.text("transaction_type = 'OPENING_BALANCE'")
        )
        op.create_index(
            'uq_wallet_attempt_deduction',
            'wallet_transactions',
            ['reference_id'],
            unique=True,
            postgresql_where=sa.text("transaction_type = 'MOCK_ATTEMPT_DEDUCTION'")
        )

    # 2. Create coupons table if not exists
    if 'coupons' not in existing_tables:
        op.create_table(
            'coupons',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column('code', sa.String(length=32), nullable=False),
            sa.Column('description', sa.Text(), nullable=True),
            sa.Column('discount_type', sa.String(length=20), nullable=False),
            sa.Column('discount_value', sa.Numeric(precision=10, scale=2), server_default=sa.text('0.00'), nullable=False),
            sa.Column('credit_bonus', sa.Integer(), server_default=sa.text('0'), nullable=False),
            sa.Column('min_order_amount', sa.Numeric(precision=10, scale=2), server_default=sa.text('0.00'), nullable=False),
            sa.Column('max_discount_amount', sa.Numeric(precision=10, scale=2), nullable=True),
            sa.Column('usage_limit_total', sa.Integer(), nullable=True),
            sa.Column('usage_limit_per_user', sa.Integer(), server_default=sa.text('1'), nullable=False),
            sa.Column('times_used', sa.Integer(), server_default=sa.text('0'), nullable=False),
            sa.Column('valid_from', sa.DateTime(timezone=True), nullable=False),
            sa.Column('valid_until', sa.DateTime(timezone=True), nullable=False),
            sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
            sa.Column('created_by_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('updated_by_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('disabled_by_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('disabled_at', sa.DateTime(timezone=True), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.CheckConstraint("code ~ '^[A-Z0-9_-]{3,32}$'", name='ck_coupons_code_format'),
            sa.CheckConstraint("discount_type IN ('FREE_CREDITS', 'PERCENTAGE', 'FIXED_AMOUNT')", name='ck_coupons_discount_type'),
            sa.CheckConstraint('valid_until > valid_from', name='ck_coupons_valid_dates'),
            sa.CheckConstraint('(usage_limit_total IS NULL OR usage_limit_total > 0) AND usage_limit_per_user > 0', name='ck_coupons_limits'),
            sa.CheckConstraint('min_order_amount >= 0', name='ck_coupons_min_order'),
            sa.CheckConstraint(
                """
                (discount_type = 'FREE_CREDITS' AND credit_bonus > 0 AND discount_value = 0 AND max_discount_amount IS NULL)
                OR
                (discount_type = 'PERCENTAGE' AND discount_value > 0 AND discount_value <= 100 AND credit_bonus = 0)
                OR
                (discount_type = 'FIXED_AMOUNT' AND discount_value > 0 AND credit_bonus = 0)
                """,
                name='ck_coupons_type_specific_rules'
            ),
        )
        op.create_index('ix_coupons_code_upper', 'coupons', [sa.text('UPPER(code)')], unique=True)
        op.create_index('ix_coupons_active_dates', 'coupons', ['is_active', 'valid_from', 'valid_until'])

    # 3. Create coupon_redemptions table if not exists
    if 'coupon_redemptions' not in existing_tables:
        op.create_table(
            'coupon_redemptions',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column('coupon_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('coupons.id', ondelete='RESTRICT'), nullable=False),
            sa.Column('user_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='RESTRICT'), nullable=False),
            sa.Column('discount_applied', sa.Numeric(precision=10, scale=2), server_default=sa.text('0.00'), nullable=False),
            sa.Column('credits_granted', sa.Integer(), server_default=sa.text('0'), nullable=False),
            sa.Column('post_redemption_balance', sa.Integer(), nullable=False),
            sa.Column('idempotency_key', sa.String(length=128), nullable=False),
            sa.Column('metadata_json', postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.UniqueConstraint('user_id', 'idempotency_key', name='uq_coupon_redemptions_user_idempotency'),
        )
        op.create_index('ix_redemptions_coupon_user', 'coupon_redemptions', ['coupon_id', 'user_id'])

    # 4. Create promotional_banners table if not exists
    if 'promotional_banners' not in existing_tables:
        op.create_table(
            'promotional_banners',
            sa.Column('id', postgresql.UUID(as_uuid=True), primary_key=True),
            sa.Column('title', sa.String(length=128), nullable=False),
            sa.Column('message_en', sa.String(length=255), nullable=False),
            sa.Column('message_bn', sa.String(length=255), nullable=True),
            sa.Column('coupon_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('coupons.id', ondelete='SET NULL'), nullable=True),
            sa.Column('coupon_code', sa.String(length=32), nullable=True),
            sa.Column('banner_type', sa.String(length=32), server_default=sa.text("'FLASH_SALE'"), nullable=False),
            sa.Column('cta_text_en', sa.String(length=64), server_default=sa.text("'Get Offer'"), nullable=False),
            sa.Column('cta_text_bn', sa.String(length=64), nullable=True),
            sa.Column('cta_link', sa.String(length=255), server_default=sa.text("'/profile'"), nullable=False),
            sa.Column('page_target', sa.String(length=32), server_default=sa.text("'ALL'"), nullable=False),
            sa.Column('theme_style', sa.String(length=32), server_default=sa.text("'AMBER_FIRE'"), nullable=False),
            sa.Column('starts_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('ends_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('priority', sa.Integer(), server_default=sa.text('0'), nullable=False),
            sa.Column('is_active', sa.Boolean(), server_default=sa.text('true'), nullable=False),
            sa.Column('created_by_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('updated_by_id', postgresql.UUID(as_uuid=True), sa.ForeignKey('users.id', ondelete='SET NULL'), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
            sa.CheckConstraint("banner_type IN ('FLASH_SALE', 'DISCOUNT_OFFER', 'ANNOUNCEMENT', 'EXAM_ALERT')", name='ck_banners_type'),
            sa.CheckConstraint('ends_at > starts_at', name='ck_banners_valid_dates'),
            sa.CheckConstraint('priority >= 0', name='ck_banners_priority'),
            sa.CheckConstraint("page_target IN ('ALL', 'DASHBOARD', 'EXAM_CATALOG')", name='ck_banners_page_target'),
            sa.CheckConstraint(
                """
                cta_link ~ '^/(dashboard|exams|profile)([/?#][^\\\\:]*)?$'
                OR cta_link = '/dashboard'
                OR cta_link = '/exams'
                OR cta_link = '/profile'
                OR cta_link ~ '^/#redeem(-[a-z0-9]+)?$'
                """,
                name='ck_banners_exact_internal_route'
            ),
        )
        op.create_index('ix_banners_active_dates_priority', 'promotional_banners', ['is_active', 'starts_at', 'ends_at', 'priority'])

    # 5. Idempotent OPENING_BALANCE backfill for existing users with mock_credits > 0
    op.execute(
        """
        INSERT INTO wallet_transactions (
            id, user_id, amount, balance_before, balance_after,
            transaction_type, description, idempotency_key, created_at, updated_at
        )
        SELECT
            gen_random_uuid(), id, mock_credits, 0, mock_credits,
            'OPENING_BALANCE', 'Opening balance backfill during wallet ledger initialization',
            'opening_balance:' || id::text, NOW(), NOW()
        FROM users
        WHERE mock_credits > 0
        ON CONFLICT (user_id) WHERE transaction_type = 'OPENING_BALANCE' DO NOTHING;
        """
    )


def downgrade() -> None:
    """
    Downgrade migration to revision 20261115_0006.

    POLICY: FORWARD-ONLY CORRECTIVE MIGRATIONS.
    Once this migration is applied in any non-empty or active environment, schema rollback
    via downgrade() is strictly prohibited if financial or promotional activity has occurred.
    Destructive rollbacks that drop historical financial ledgers (wallet_transactions),
    audited redemptions (coupon_redemptions), coupons (used or unused), or promotional banners
    destroy auditable records and operational configuration.
    Any corrections must be applied as a forward-only migration.
    """
    conn = op.get_bind()

    # 1. Offline Mode Guard: Prevent accidental generation of destructive offline downgrade SQL
    if context.is_offline_mode():
        allow_offline_downgrade = os.environ.get("ALLOW_DESTRUCTIVE_DOWNGRADE", "").lower() in ("1", "true", "yes")
        if not allow_offline_downgrade:
            raise RuntimeError(
                "Refusing to generate destructive offline downgrade SQL for revision 20261116_0007.\n"
                "POLICY ENFORCEMENT: A forward-only corrective migration must be used.\n"
                "Generating DROP TABLE SQL for wallet ledgers and promotional records is prohibited by default.\n"
                "If generating SQL for a disposable test or staging environment, explicitly set "
                "environment variable ALLOW_DESTRUCTIVE_DOWNGRADE=true."
            )
        # Even when explicitly allowed offline, inject a runtime PL/pgSQL safety check into the generated SQL
        op.execute("""
            DO $$
            BEGIN
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'wallet_transactions') THEN
                    IF (SELECT COUNT(*) FROM wallet_transactions WHERE transaction_type != 'OPENING_BALANCE') > 0 THEN
                        RAISE EXCEPTION 'Refusing to drop wallet_transactions: live transactions exist. Apply a forward migration.';
                    END IF;
                END IF;
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coupon_redemptions') THEN
                    IF (SELECT COUNT(*) FROM coupon_redemptions) > 0 THEN
                        RAISE EXCEPTION 'Refusing to drop coupon_redemptions: historical redemptions exist. Apply a forward migration.';
                    END IF;
                END IF;
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'coupons') THEN
                    IF (SELECT COUNT(*) FROM coupons) > 0 THEN
                        RAISE EXCEPTION 'Refusing to drop coupons: coupon records exist. Apply a forward migration.';
                    END IF;
                END IF;
                IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'promotional_banners') THEN
                    IF (SELECT COUNT(*) FROM promotional_banners) > 0 THEN
                        RAISE EXCEPTION 'Refusing to drop promotional_banners: promotional banners exist. Apply a forward migration.';
                    END IF;
                END IF;
            END $$;
        """)

    # 2. Online Mode Guard: Inspect live tables
    try:
        insp = sa.inspect(conn)
        tables = insp.get_table_names()
    except Exception:
        tables = ['promotional_banners', 'coupon_redemptions', 'coupons', 'wallet_transactions']

    if not context.is_offline_mode():
        reasons = []

        # 1. Check wallet transactions (excluding opening balances)
        if 'wallet_transactions' in tables:
            wallet_count = conn.execute(
                sa.text("SELECT COUNT(*) FROM wallet_transactions WHERE transaction_type != 'OPENING_BALANCE'")
            ).scalar() or 0
            if wallet_count > 0:
                reasons.append(f"{wallet_count} live wallet transactions exist")

        # 2. Check coupon redemptions
        if 'coupon_redemptions' in tables:
            redemption_count = conn.execute(
                sa.text("SELECT COUNT(*) FROM coupon_redemptions")
            ).scalar() or 0
            if redemption_count > 0:
                reasons.append(f"{redemption_count} coupon redemptions exist")

        # 3. Check coupons (protecting all coupons, including unused records)
        if 'coupons' in tables:
            coupons_count = conn.execute(
                sa.text("SELECT COUNT(*) FROM coupons")
            ).scalar() or 0
            if coupons_count > 0:
                reasons.append(f"{coupons_count} coupons exist (including unused records)")

        # 4. Check promotional banners (protecting all banners)
        if 'promotional_banners' in tables:
            banners_count = conn.execute(
                sa.text("SELECT COUNT(*) FROM promotional_banners")
            ).scalar() or 0
            if banners_count > 0:
                reasons.append(f"{banners_count} promotional banners exist")

        if reasons:
            raise RuntimeError(
                f"Refusing to execute destructive downgrade: {', '.join(reasons)}. "
                "Schema rollback via downgrade() is strictly prohibited after promotional or wallet configuration. "
                "A forward-only corrective migration must be applied instead."
            )

    if 'promotional_banners' in tables:
        op.drop_table('promotional_banners')
    if 'coupon_redemptions' in tables:
        op.drop_table('coupon_redemptions')
    if 'coupons' in tables:
        op.drop_table('coupons')
    if 'wallet_transactions' in tables:
        op.drop_table('wallet_transactions')

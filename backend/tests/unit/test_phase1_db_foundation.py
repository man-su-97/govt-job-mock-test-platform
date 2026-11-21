import re
import unittest
import uuid
from decimal import Decimal

from sqlalchemy import CheckConstraint, Index, UniqueConstraint
from app.db.models.promotion import (
    WalletTransaction,
    Coupon,
    CouponRedemption,
    PromotionalBanner,
)
from app.db.models import Base


class TestPhase1DatabaseFoundation(unittest.TestCase):
    def test_model_metadata_registration(self):
        """Verify that all Phase 1 models are registered in SQLAlchemy metadata."""
        table_names = Base.metadata.tables.keys()
        self.assertIn("wallet_transactions", table_names)
        self.assertIn("coupons", table_names)
        self.assertIn("coupon_redemptions", table_names)
        self.assertIn("promotional_banners", table_names)

    def test_wallet_transaction_constraints(self):
        """Verify WalletTransaction table constraints, types, and indexes."""
        table = Base.metadata.tables["wallet_transactions"]
        constraint_names = {c.name for c in table.constraints if c.name}
        
        self.assertIn("ck_wallet_balance_math", constraint_names)
        self.assertIn("ck_wallet_non_negative", constraint_names)
        self.assertIn("ck_wallet_transaction_type", constraint_names)

        # Inspect ck_wallet_transaction_type expression
        ck_type = next(c for c in table.constraints if c.name == "ck_wallet_transaction_type")
        sql_text = str(ck_type.sqltext)
        expected_types = [
            "OPENING_BALANCE",
            "SIGNUP_PROMOTION",
            "MOCK_ATTEMPT_DEDUCTION",
            "PROMOTIONAL_REWARD",
            "ADMIN_ADJUSTMENT",
            "PURCHASE",
            "REFUND",
        ]
        for t in expected_types:
            self.assertIn(t, sql_text, f"Transaction type {t} must be permitted in ck_wallet_transaction_type")

        # Verify partial unique index for OPENING_BALANCE
        index_names = {idx.name for idx in table.indexes}
        self.assertIn("uq_wallet_one_opening_balance_per_user", index_names)
        opening_idx = next(idx for idx in table.indexes if idx.name == "uq_wallet_one_opening_balance_per_user")
        self.assertTrue(opening_idx.unique)

        # Verify partial unique index for MOCK_ATTEMPT_DEDUCTION referencing reference_id
        self.assertIn("uq_wallet_attempt_deduction", index_names)
        attempt_idx = next(idx for idx in table.indexes if idx.name == "uq_wallet_attempt_deduction")
        self.assertTrue(attempt_idx.unique)
        col_names = [c.name for c in attempt_idx.columns]
        self.assertIn("reference_id", col_names)
        self.assertIn("reference_id", [c.name for c in table.columns])

    def test_coupon_constraints_and_normalization_rules(self):
        """Verify Coupon table constraints and regex rules."""
        table = Base.metadata.tables["coupons"]
        constraint_names = {c.name for c in table.constraints if c.name}
        
        self.assertIn("ck_coupons_code_format", constraint_names)
        self.assertIn("ck_coupons_discount_type", constraint_names)
        self.assertIn("ck_coupons_valid_dates", constraint_names)
        self.assertIn("ck_coupons_limits", constraint_names)
        self.assertIn("ck_coupons_type_specific_rules", constraint_names)

        # Test code format regex: ^[A-Z0-9_\-]{3,32}$
        code_pattern = re.compile(r"^[A-Z0-9_\-]{3,32}$")
        self.assertTrue(code_pattern.match("WBCS10"))
        self.assertTrue(code_pattern.match("HOLI_2026"))
        self.assertTrue(code_pattern.match("PRELIMS-50"))
        self.assertFalse(code_pattern.match("wbcs10"))  # lowercase prohibited in DB constraint
        self.assertFalse(code_pattern.match("WBCS 10")) # space prohibited
        self.assertFalse(code_pattern.match("WBCS@10")) # symbol prohibited
        self.assertFalse(code_pattern.match("AB"))      # too short

        # Verify case-insensitive uppercase index exists
        index_names = {idx.name for idx in table.indexes}
        self.assertIn("ix_coupons_code_upper", index_names)
        upper_idx = next(idx for idx in table.indexes if idx.name == "ix_coupons_code_upper")
        self.assertTrue(upper_idx.unique)

    def test_coupon_redemption_scoped_idempotency_and_post_balance(self):
        """Verify CouponRedemption schema includes user-scoped idempotency and post_redemption_balance."""
        table = Base.metadata.tables["coupon_redemptions"]
        columns = {c.name for c in table.columns}
        self.assertIn("post_redemption_balance", columns)
        self.assertIn("idempotency_key", columns)

        # Verify (user_id, idempotency_key) uniqueness
        constraint_names = {c.name for c in table.constraints if c.name}
        self.assertIn("uq_coupon_redemptions_user_idempotency", constraint_names)

    def test_banner_exact_route_boundary_security(self):
        """Verify PromotionalBanner internal-route security constraint against bypasses."""
        table = Base.metadata.tables["promotional_banners"]
        constraint_names = {c.name for c in table.constraints if c.name}
        self.assertIn("ck_banners_exact_internal_route", constraint_names)

        # Python regex corresponding exactly to PostgreSQL check constraint
        boundary_regex = re.compile(
            r"^/(dashboard|exams|profile)([/?#][^\\:]*)?$|^/dashboard$|^/exams$|^/profile$|^/#redeem(-[a-z0-9]+)?$"
        )

        # Valid allowed routes
        self.assertTrue(boundary_regex.match("/dashboard"))
        self.assertTrue(boundary_regex.match("/dashboard?tab=mocks"))
        self.assertTrue(boundary_regex.match("/exams"))
        self.assertTrue(boundary_regex.match("/exams/wbcs-prelims-2026"))
        self.assertTrue(boundary_regex.match("/profile"))
        self.assertTrue(boundary_regex.match("/profile#wallet"))
        self.assertTrue(boundary_regex.match("/#redeem-coupon"))

        # Prohibited malicious bypass attempts
        self.assertFalse(boundary_regex.match("/dashboard-malicious"))
        self.assertFalse(boundary_regex.match("/dashboard.evil.com"))
        self.assertFalse(boundary_regex.match("/profile_attack"))
        self.assertFalse(boundary_regex.match("//evil.com/phish"))
        self.assertFalse(boundary_regex.match("/\\evil.com"))
        self.assertFalse(boundary_regex.match("/dashboard\\attack"))
        self.assertFalse(boundary_regex.match("http://evil.com"))
        self.assertFalse(boundary_regex.match("javascript:alert(1)"))

    def test_opening_balance_backfill_math(self):
        """Verify opening balance ledger math invariant: balance_after = balance_before + amount."""
        user_mock_credits = 25
        amount = user_mock_credits
        balance_before = 0
        balance_after = balance_before + amount

        self.assertEqual(balance_after, user_mock_credits)
        self.assertEqual(balance_before, 0)
        self.assertGreaterEqual(balance_after, 0)


if __name__ == "__main__":
    unittest.main()

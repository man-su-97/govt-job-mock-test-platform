import unittest
import uuid
from unittest.mock import AsyncMock, MagicMock

from fastapi import HTTPException
from sqlalchemy.exc import IntegrityError

from app.db.models.promotion import WalletTransaction
from app.db.models.user import User
from app.services.wallet_service import WalletService


class AsyncContextManagerMock:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        return None


class TestWalletServiceUnit(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user_id = uuid.uuid4()
        self.user = User(
            id=self.user_id,
            email="student@test.com",
            mock_credits=25,
        )

    def create_mock_db(self):
        db = AsyncMock()
        db.add = MagicMock()
        db.begin_nested = MagicMock(return_value=AsyncContextManagerMock())
        return db

    async def test_initialize_user_wallet_new_user(self):
        """Test initial wallet creation for a new user with 0 credits."""
        user = User(id=self.user_id, email="new@test.com", mock_credits=0)
        db = self.create_mock_db()

        # 1. Fast read returns None (no existing signup)
        # 2. Lock user returns user
        # 3. Read under lock returns None
        # 4. Count returns 0
        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # 1
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),  # 2
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # 3
            MagicMock(scalar=MagicMock(return_value=0)),                  # 4
        ]

        tx = await WalletService.initialize_user_wallet(db, user_id=self.user_id, initial_credits=25)
        
        self.assertIsNotNone(tx)
        self.assertEqual(user.mock_credits, 25)
        self.assertEqual(tx.amount, 25)
        self.assertEqual(tx.balance_before, 0)
        self.assertEqual(tx.balance_after, 25)
        self.assertEqual(tx.transaction_type, "SIGNUP_PROMOTION")
        self.assertEqual(tx.idempotency_key, f"signup_init:{self.user_id}")
        db.add.assert_called_once_with(tx)

    async def test_initialize_user_wallet_idempotent_existing_signup(self):
        """Test that calling initialize_user_wallet when signup already exists returns it without modifying balance."""
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=25,
            balance_before=0,
            balance_after=25,
            transaction_type="SIGNUP_PROMOTION",
            idempotency_key=f"signup_init:{self.user_id}",
            description="Welcome promotional grant",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_tx))

        tx = await WalletService.initialize_user_wallet(db, user_id=self.user_id, initial_credits=25)

        self.assertEqual(tx, existing_tx)
        db.add.assert_not_called()

    async def test_initialize_user_wallet_preserves_existing_user_balance(self):
        """Test that calling initialize_user_wallet on existing user with prior transactions returns None and preserves balance."""
        user = User(id=self.user_id, email="existing@test.com", mock_credits=24)
        db = self.create_mock_db()

        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # 1. no signup_promotion
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),  # 2. lock user
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # 3. no signup_promotion
            MagicMock(scalar=MagicMock(return_value=1)),                  # 4. existing transactions count = 1 (OPENING_BALANCE)
        ]

        tx = await WalletService.initialize_user_wallet(db, user_id=self.user_id, initial_credits=25)

        self.assertIsNone(tx)
        self.assertEqual(user.mock_credits, 24, "Existing user balance must remain 24 intact!")
        db.add.assert_not_called()

    async def test_consume_attempt_credit_success(self):
        """Test successful deduction of 1 credit for test attempt."""
        attempt_id = uuid.uuid4()
        user = User(id=self.user_id, email="student@test.com", mock_credits=25)
        db = self.create_mock_db()

        db.execute.side_effect = [
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),  # 1
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),                                # 2 lock
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),  # 3
        ]

        tx = await WalletService.consume_attempt_credit(db, user_id=self.user_id, attempt_id=attempt_id)

        self.assertEqual(user.mock_credits, 24)
        self.assertEqual(tx.amount, -1)
        self.assertEqual(tx.balance_before, 25)
        self.assertEqual(tx.balance_after, 24)
        self.assertEqual(tx.transaction_type, "MOCK_ATTEMPT_DEDUCTION")
        self.assertEqual(tx.reference_id, str(attempt_id))
        self.assertEqual(tx.idempotency_key, f"attempt_deduction:{attempt_id}")

    async def test_consume_attempt_credit_idempotent_duplicate_attempt(self):
        """Test that duplicate attempt consumption returns existing transaction with 0 extra deduction."""
        attempt_id = uuid.uuid4()
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=-1,
            balance_before=25,
            balance_after=24,
            transaction_type="MOCK_ATTEMPT_DEDUCTION",
            reference_id=str(attempt_id),
            idempotency_key=f"attempt_deduction:{attempt_id}",
            description="Consumed 1 credit",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=existing_tx))))

        tx = await WalletService.consume_attempt_credit(db, user_id=self.user_id, attempt_id=attempt_id)

        self.assertEqual(tx, existing_tx)
        db.add.assert_not_called()

    async def test_consume_attempt_credit_insufficient_balance(self):
        """Test that user with 0 mock_credits raises 402 PAYMENT_REQUIRED."""
        attempt_id = uuid.uuid4()
        user = User(id=self.user_id, email="broke@test.com", mock_credits=0)
        db = self.create_mock_db()

        db.execute.side_effect = [
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),  # 1
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),                                # 2 lock
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),  # 3
        ]

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.consume_attempt_credit(db, user_id=self.user_id, attempt_id=attempt_id)

        self.assertEqual(ctx.exception.status_code, 402)
        self.assertIn("You have used all 25 free mock credits", ctx.exception.detail)
        self.assertEqual(user.mock_credits, 0)
        db.add.assert_not_called()

    async def test_grant_promotional_credit_success(self):
        """Test promotional credit grant increases balance and logs transaction."""
        user = User(id=self.user_id, email="student@test.com", mock_credits=15)
        db = self.create_mock_db()

        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # fast read
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),  # lock
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # under lock
        ]

        tx = await WalletService.grant_promotional_credit(
            db,
            user_id=self.user_id,
            amount=10,
            description="Holi 2026 Promo",
            reference_id="coupon_123",
            idempotency_key="promo_idem_1",
        )

        self.assertEqual(user.mock_credits, 25)
        self.assertEqual(tx.amount, 10)
        self.assertEqual(tx.balance_before, 15)
        self.assertEqual(tx.balance_after, 25)
        self.assertEqual(tx.transaction_type, "PROMOTIONAL_REWARD")

    async def test_grant_promotional_credit_zero_or_negative_rejected(self):
        """Test that granting <= 0 credits raises 400 Bad Request."""
        db = self.create_mock_db()
        with self.assertRaises(HTTPException) as ctx:
            await WalletService.grant_promotional_credit(
                db, self.user_id, amount=0, description="Invalid", idempotency_key="key_1"
            )
        self.assertEqual(ctx.exception.status_code, 400)

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.grant_promotional_credit(
                db, self.user_id, amount=-5, description="Invalid", idempotency_key="key_2"
            )
        self.assertEqual(ctx.exception.status_code, 400)

    async def test_grant_promotional_credit_missing_or_blank_key_rejected(self):
        """Test that missing or whitespace-only idempotency_key raises 400 Bad Request."""
        db = self.create_mock_db()
        for invalid_key in [None, "", "   "]:
            with self.assertRaises(HTTPException) as ctx:
                await WalletService.grant_promotional_credit(
                    db, self.user_id, amount=10, description="Promo", idempotency_key=invalid_key
                )
            self.assertEqual(ctx.exception.status_code, 400)
            self.assertIn("mandatory", ctx.exception.detail)

    async def test_grant_promotional_credit_replay_success(self):
        """Test that replaying an identical request returns original transaction without duplicate grant."""
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=10,
            balance_before=15,
            balance_after=25,
            transaction_type="PROMOTIONAL_REWARD",
            reference_id="coupon_123",
            idempotency_key="promo_idem_1",
            description="Holi 2026 Promo",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_tx))

        tx = await WalletService.grant_promotional_credit(
            db,
            user_id=self.user_id,
            amount=10,
            description="Holi 2026 Promo",
            reference_id="coupon_123",
            idempotency_key="promo_idem_1",
        )
        self.assertEqual(tx.id, existing_tx.id)
        db.add.assert_not_called()

    async def test_grant_promotional_credit_different_user_rejected(self):
        """Test that same idempotency_key with a different user raises 400 collision."""
        different_user_id = uuid.uuid4()
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=different_user_id,  # Different user!
            amount=10,
            balance_before=0,
            balance_after=10,
            transaction_type="PROMOTIONAL_REWARD",
            reference_id="coupon_123",
            idempotency_key="promo_idem_1",
            description="Promo",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_tx))

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.grant_promotional_credit(
                db,
                user_id=self.user_id,
                amount=10,
                description="Promo",
                reference_id="coupon_123",
                idempotency_key="promo_idem_1",
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("collision", ctx.exception.detail.lower())

    async def test_grant_promotional_credit_different_amount_rejected(self):
        """Test that same idempotency_key with a different amount raises 400 collision."""
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=10,  # Original amount was 10
            balance_before=0,
            balance_after=10,
            transaction_type="PROMOTIONAL_REWARD",
            reference_id="coupon_123",
            idempotency_key="promo_idem_1",
            description="Promo",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_tx))

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.grant_promotional_credit(
                db,
                user_id=self.user_id,
                amount=20,  # Changed amount!
                description="Promo",
                reference_id="coupon_123",
                idempotency_key="promo_idem_1",
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("collision", ctx.exception.detail.lower())

    async def test_grant_promotional_credit_different_reference_rejected(self):
        """Test that same idempotency_key with a different reference_id raises 400 collision."""
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=10,
            balance_before=0,
            balance_after=10,
            transaction_type="PROMOTIONAL_REWARD",
            reference_id="coupon_ORIGINAL",
            idempotency_key="promo_idem_1",
            description="Promo",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_tx))

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.grant_promotional_credit(
                db,
                user_id=self.user_id,
                amount=10,
                description="Promo",
                reference_id="coupon_DIFFERENT",
                idempotency_key="promo_idem_1",
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("collision", ctx.exception.detail.lower())

    async def test_grant_promotional_credit_different_type_rejected(self):
        """Test that same idempotency_key with a different transaction_type raises 400 collision."""
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=10,
            balance_before=0,
            balance_after=10,
            transaction_type="ADMIN_ADJUSTMENT",  # Different type!
            reference_id="coupon_123",
            idempotency_key="promo_idem_1",
            description="Promo",
        )
        db = self.create_mock_db()
        db.execute.return_value = MagicMock(scalar_one_or_none=MagicMock(return_value=existing_tx))

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.grant_promotional_credit(
                db,
                user_id=self.user_id,
                amount=10,
                description="Promo",
                reference_id="coupon_123",
                idempotency_key="promo_idem_1",
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("collision", ctx.exception.detail.lower())

    async def test_adjust_user_credits_success_positive_and_negative(self):
        """Test admin credit adjustment (+/-) updates balance and creates audit ledger row."""
        admin_id = uuid.uuid4()
        user = User(id=self.user_id, email="student@test.com", mock_credits=10)
        db = self.create_mock_db()

        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # fast read
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),  # lock
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # under lock
        ]

        tx = await WalletService.adjust_user_credits(
            db,
            user_id=self.user_id,
            amount=5,
            description="Goodwill credit addition",
            admin_id=admin_id,
            idempotency_key="admin_adj_1",
        )

        self.assertEqual(user.mock_credits, 15)
        self.assertEqual(tx.amount, 5)
        self.assertEqual(tx.balance_after, 15)
        self.assertEqual(tx.transaction_type, "ADMIN_ADJUSTMENT")
        self.assertEqual(tx.reference_id, str(admin_id))

    async def test_adjust_user_credits_zero_rejected(self):
        """Test that admin adjusting 0 credits raises 400 Bad Request."""
        db = self.create_mock_db()
        with self.assertRaises(HTTPException) as ctx:
            await WalletService.adjust_user_credits(db, self.user_id, amount=0, description="Zero adj")
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("cannot be zero", ctx.exception.detail)

    async def test_adjust_user_credits_negative_balance_prevented(self):
        """Test that admin deduction exceeding user balance raises 400 Bad Request."""
        user = User(id=self.user_id, email="student@test.com", mock_credits=5)
        db = self.create_mock_db()

        db.execute.side_effect = [
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),  # lock user
        ]

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.adjust_user_credits(
                db,
                user_id=self.user_id,
                amount=-10,
                description="Excessive clawback",
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("negative credit balance", ctx.exception.detail)
        self.assertEqual(user.mock_credits, 5, "Balance must remain untouched on validation error")


if __name__ == "__main__":
    unittest.main()

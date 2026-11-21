from __future__ import annotations
import uuid
from typing import List, Optional

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models.promotion import WalletTransaction
from app.db.models.user import User


class WalletService:
    """
    Centralized, authoritative service for managing user mock credit wallet balances and transactions.

    Rules & Invariants:
    1. Zero Direct DB Column Mutations: All credit additions, deductions, and adjustments MUST route through this service.
    2. Atomic Balance Updates & Ledger Entries: The user's mock_credits column and the corresponding
       WalletTransaction row are written in the exact same database transaction.
    3. Mathematical Invariant: balance_after = balance_before + amount.
    4. Non-Negative Balances: balance_after >= 0 enforced both by CheckConstraint and in service logic.
    5. Concurrency & Idempotency: Uses pessimistic row-level locking (SELECT ... FOR UPDATE) and SAVEPOINT
       (db.begin_nested()) to ensure that concurrent retries, double-clicks, or duplicate attempt submissions
       resolve deterministically without failing the SQLAlchemy session.
    """

    @staticmethod
    async def initialize_user_wallet(
        db: AsyncSession,
        user_id: uuid.UUID,
        initial_credits: int = 25,
    ) -> Optional[WalletTransaction]:
        """
        Idempotently initializes a newly registered user's wallet with signup credits.

        Guarantees:
        1. Never blindly overwrites existing balances.
        2. Fast check: If a SIGNUP_PROMOTION transaction already exists for this user, returns it without modifying balance.
        3. Preservation: If any other wallet transactions exist (e.g. OPENING_BALANCE from migration), returns None
           and preserves the user's existing balance intact.
        4. Row locking: Acquires pessimistic write lock on the User row with FOR UPDATE.
        5. Concurrency safety: Uses SAVEPOINT (db.begin_nested()) around the insert to handle concurrent signup
           requests with identical idempotency key cleanly without failing the session.
        """
        idempotency_key = f"signup_init:{user_id}"

        # 1. Fast read check for existing signup grant
        existing_signup = (await db.execute(
            select(WalletTransaction).where(
                WalletTransaction.user_id == user_id,
                WalletTransaction.transaction_type == "SIGNUP_PROMOTION",
            )
        )).scalar_one_or_none()
        if existing_signup:
            return existing_signup

        # 2. Lock User row
        user_locked = (await db.execute(
            select(User).where(User.id == user_id).with_for_update()
        )).scalar_one_or_none()
        if not user_locked:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        # 3. Check again under row lock for existing signup grant
        existing_signup = (await db.execute(
            select(WalletTransaction).where(
                WalletTransaction.user_id == user_id,
                WalletTransaction.transaction_type == "SIGNUP_PROMOTION",
            )
        )).scalar_one_or_none()
        if existing_signup:
            return existing_signup

        # 4. Check if wallet already has transactions from another channel (e.g. OPENING_BALANCE or prior grant)
        existing_count = (await db.execute(
            select(func.count(WalletTransaction.id)).where(WalletTransaction.user_id == user_id)
        )).scalar() or 0
        if existing_count > 0:
            # User already has transaction history. Preserve existing balance!
            return None

        # 5. Genuinely uninitialized wallet: record transaction 0 -> initial_credits
        try:
            async with db.begin_nested():
                user_locked.mock_credits = initial_credits
                tx = WalletTransaction(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    amount=initial_credits,
                    balance_before=0,
                    balance_after=initial_credits,
                    transaction_type="SIGNUP_PROMOTION",
                    reference_id=str(user_id),
                    idempotency_key=idempotency_key,
                    description=f"Welcome promotional grant: {initial_credits} free mock credits",
                )
                db.add(tx)
                await db.flush()
                return tx
        except IntegrityError:
            # Concurrent race on idempotency_key: savepoint rolled back cleanly. Retrieve the winner.
            existing_tx = (await db.execute(
                select(WalletTransaction).where(WalletTransaction.idempotency_key == idempotency_key)
            )).scalar_one_or_none()
            if existing_tx:
                await db.refresh(user_locked, ["mock_credits"])
                return existing_tx
            raise

    @staticmethod
    async def consume_attempt_credit(
        db: AsyncSession,
        user_id: uuid.UUID,
        attempt_id: uuid.UUID,
    ) -> WalletTransaction:
        """
        Deducts 1 mock test credit for an exam attempt.

        Guarantees:
        1. Attempt Idempotency: Uses idempotency_key = f"attempt_deduction:{attempt_id}" and reference_id = str(attempt_id).
           If a deduction for this attempt already exists, returns the existing transaction without changing balance.
        2. Pessimistic Row Locking: SELECT ... FOR UPDATE on User row.
        3. Insufficient balance: Raises 402 PAYMENT_REQUIRED if user.mock_credits <= 0.
        4. SAVEPOINT & Concurrency: Executes inside db.begin_nested() so concurrent double-clicks or retries
           recovering from unique constraint on uq_wallet_attempt_deduction do not invalidate the SQLAlchemy session.
        5. Atomicity: Balance decrement and ledger insertion are bound to the current transaction.
        """
        idempotency_key = f"attempt_deduction:{attempt_id}"
        attempt_ref = str(attempt_id)

        # 1. Fast read check
        existing = (await db.execute(
            select(WalletTransaction).where(
                (WalletTransaction.idempotency_key == idempotency_key) |
                ((WalletTransaction.reference_id == attempt_ref) & (WalletTransaction.transaction_type == "MOCK_ATTEMPT_DEDUCTION"))
            )
        )).scalars().first()
        if existing:
            return existing

        # 2. Lock User row
        user = (await db.execute(
            select(User).where(User.id == user_id).with_for_update()
        )).scalar_one_or_none()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        # 3. Check again under lock
        existing = (await db.execute(
            select(WalletTransaction).where(
                (WalletTransaction.idempotency_key == idempotency_key) |
                ((WalletTransaction.reference_id == attempt_ref) & (WalletTransaction.transaction_type == "MOCK_ATTEMPT_DEDUCTION"))
            )
        )).scalars().first()
        if existing:
            return existing

        # 4. Check balance
        if user.mock_credits <= 0:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail="You have used all 25 free mock credits. Please upgrade or contact support for additional credits.",
            )

        # 5. Atomic balance update and ledger entry inside SAVEPOINT
        try:
            async with db.begin_nested():
                balance_before = user.mock_credits
                user.mock_credits -= 1
                tx = WalletTransaction(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    amount=-1,
                    balance_before=balance_before,
                    balance_after=user.mock_credits,
                    transaction_type="MOCK_ATTEMPT_DEDUCTION",
                    reference_id=attempt_ref,
                    idempotency_key=idempotency_key,
                    description=f"Consumed 1 credit for test attempt {attempt_id}",
                )
                db.add(tx)
                await db.flush()
                return tx
        except IntegrityError:
            # Savepoint rolled back cleanly. Retrieve the winning deduction
            existing_tx = (await db.execute(
                select(WalletTransaction).where(
                    (WalletTransaction.idempotency_key == idempotency_key) |
                    ((WalletTransaction.reference_id == attempt_ref) & (WalletTransaction.transaction_type == "MOCK_ATTEMPT_DEDUCTION"))
                )
            )).scalars().first()
            if existing_tx:
                await db.refresh(user, ["mock_credits"])
                return existing_tx
            raise

    @staticmethod
    async def grant_promotional_credit(
        db: AsyncSession,
        user_id: uuid.UUID,
        amount: int,
        description: str,
        idempotency_key: str,
        reference_id: Optional[str] = None,
    ) -> WalletTransaction:
        """
        Grants promotional or reward credits to a user wallet.

        Guarantees:
        1. Mandatory Idempotency Key: idempotency_key must be a non-empty, non-whitespace string.
        2. Positive amount: amount must be > 0.
        3. Strict Conflict Detection: If an existing transaction is found for the given idempotency_key,
           it strictly verifies that user_id, amount, reference_id, and transaction_type match.
           If any parameter differs, raises 400 Bad Request (idempotency key collision).
        4. Row locking: SELECT ... FOR UPDATE on User.
        5. SAVEPOINT & Concurrency: Uses db.begin_nested() to handle concurrent inserts with identical key.
           On conflict, the winning transaction is retrieved and validated against the same parameters.
        6. Atomicity: Balance increment and transaction ledger entry occur within the same database transaction.
        """
        # 1. Validate idempotency_key
        if not idempotency_key or not idempotency_key.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A valid, non-empty idempotency_key is mandatory for promotional credit grants.",
            )
        clean_key = idempotency_key.strip()
        clean_ref = reference_id.strip() if reference_id and reference_id.strip() else None

        # 2. Validate amount and description
        if amount <= 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Promotional credit grant amount must be greater than zero.",
            )

        if not description or not description.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A descriptive reason is required for promotional credit grants.",
            )
        clean_desc = description.strip()

        def _verify_matching_transaction(existing_tx: WalletTransaction) -> None:
            if (
                existing_tx.user_id != user_id
                or existing_tx.amount != amount
                or existing_tx.reference_id != clean_ref
                or existing_tx.transaction_type != "PROMOTIONAL_REWARD"
            ):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        "Idempotency key collision: the provided key has already been used with different parameters "
                        f"(existing: user={existing_tx.user_id}, amount={existing_tx.amount}, "
                        f"ref={existing_tx.reference_id}, type={existing_tx.transaction_type})."
                    ),
                )

        # 3. Fast pre-lock check for existing idempotency key
        existing = (await db.execute(
            select(WalletTransaction).where(WalletTransaction.idempotency_key == clean_key)
        )).scalar_one_or_none()
        if existing:
            _verify_matching_transaction(existing)
            return existing

        # 4. Lock User row
        user = (await db.execute(
            select(User).where(User.id == user_id).with_for_update()
        )).scalar_one_or_none()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        # 5. Check again under lock
        existing = (await db.execute(
            select(WalletTransaction).where(WalletTransaction.idempotency_key == clean_key)
        )).scalar_one_or_none()
        if existing:
            _verify_matching_transaction(existing)
            return existing

        # 6. Atomic balance update and ledger entry inside SAVEPOINT
        try:
            async with db.begin_nested():
                balance_before = user.mock_credits
                user.mock_credits += amount
                tx = WalletTransaction(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    amount=amount,
                    balance_before=balance_before,
                    balance_after=user.mock_credits,
                    transaction_type="PROMOTIONAL_REWARD",
                    reference_id=clean_ref,
                    idempotency_key=clean_key,
                    description=clean_desc,
                )
                db.add(tx)
                await db.flush()
                return tx
        except IntegrityError:
            winning_tx = (await db.execute(
                select(WalletTransaction).where(WalletTransaction.idempotency_key == clean_key)
            )).scalar_one_or_none()
            if winning_tx:
                _verify_matching_transaction(winning_tx)
                await db.refresh(user, ["mock_credits"])
                return winning_tx
            raise

    @staticmethod
    async def adjust_user_credits(
        db: AsyncSession,
        user_id: uuid.UUID,
        amount: int,
        description: str,
        admin_id: Optional[uuid.UUID] = None,
        idempotency_key: Optional[str] = None,
    ) -> WalletTransaction:
        """
        Performs an audited administrative balance adjustment (+/- amount).

        Guarantees:
        1. Rejects amount == 0 with 400 Bad Request.
        2. Non-negative invariant: Rejects deductions that would leave balance < 0.
        3. Row locking: SELECT ... FOR UPDATE on User.
        4. Idempotency & SAVEPOINT: Handles idempotency_key with clean savepoint recovery.
        5. Description required for audit trail.
        """
        if amount == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Credit adjustment amount cannot be zero.",
            )

        if not description or not description.strip():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A descriptive reason is required for administrative credit adjustments.",
            )

        if idempotency_key:
            existing = (await db.execute(
                select(WalletTransaction).where(WalletTransaction.idempotency_key == idempotency_key)
            )).scalar_one_or_none()
            if existing:
                return existing

        user = (await db.execute(
            select(User).where(User.id == user_id).with_for_update()
        )).scalar_one_or_none()
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )

        if idempotency_key:
            existing = (await db.execute(
                select(WalletTransaction).where(WalletTransaction.idempotency_key == idempotency_key)
            )).scalar_one_or_none()
            if existing:
                return existing

        new_balance = user.mock_credits + amount
        if new_balance < 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Adjustment of {amount} would result in negative credit balance ({new_balance}). Current balance is {user.mock_credits}.",
            )

        try:
            async with db.begin_nested():
                balance_before = user.mock_credits
                user.mock_credits = new_balance
                tx = WalletTransaction(
                    id=uuid.uuid4(),
                    user_id=user_id,
                    amount=amount,
                    balance_before=balance_before,
                    balance_after=new_balance,
                    transaction_type="ADMIN_ADJUSTMENT",
                    reference_id=str(admin_id) if admin_id else None,
                    idempotency_key=idempotency_key,
                    description=description.strip(),
                )
                db.add(tx)
                await db.flush()
                return tx
        except IntegrityError:
            if idempotency_key:
                existing_tx = (await db.execute(
                    select(WalletTransaction).where(WalletTransaction.idempotency_key == idempotency_key)
                )).scalar_one_or_none()
                if existing_tx:
                    await db.refresh(user, ["mock_credits"])
                    return existing_tx
            raise

    @staticmethod
    async def get_user_wallet_history(
        db: AsyncSession,
        user_id: uuid.UUID,
        limit: int = 50,
        offset: int = 0,
    ) -> List[WalletTransaction]:
        """
        Retrieves the immutable wallet ledger history for a user, ordered newest first.
        """
        result = await db.execute(
            select(WalletTransaction)
            .where(WalletTransaction.user_id == user_id)
            .order_by(WalletTransaction.created_at.desc())
            .limit(limit)
            .offset(offset)
        )
        return list(result.scalars().all())

    @staticmethod
    async def get_user_balance(
        db: AsyncSession,
        user_id: uuid.UUID,
    ) -> int:
        """
        Retrieves the current validated mock credit balance for a user.
        """
        result = await db.execute(
            select(User.mock_credits).where(User.id == user_id)
        )
        balance = result.scalar_one_or_none()
        if balance is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found",
            )
        return balance

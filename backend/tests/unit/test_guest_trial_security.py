import sys
import types
import unittest
import uuid
from unittest.mock import AsyncMock, MagicMock

# Environment-resilient shim for environments where fastapi/sqlalchemy aren't in host global sys.path
try:
    from fastapi import HTTPException, status
    from sqlalchemy.exc import IntegrityError
except ImportError:
    def make_attr(): return lambda *a, **k: None

    fastapi = types.ModuleType("fastapi")
    class HTTPException(Exception):
        def __init__(self, status_code, detail="", headers=None):
            self.status_code = status_code
            self.detail = detail
            self.headers = headers
            super().__init__(detail)

    class status:
        HTTP_400_BAD_REQUEST = 400
        HTTP_403_FORBIDDEN = 403
        HTTP_404_NOT_FOUND = 404
        HTTP_409_CONFLICT = 409
        HTTP_429_TOO_MANY_REQUESTS = 429

    class Request: pass
    class Response: pass
    fastapi.HTTPException = HTTPException
    fastapi.status = status
    fastapi.Request = Request
    fastapi.Response = Response
    sys.modules["fastapi"] = fastapi

    sqlalchemy = types.ModuleType("sqlalchemy")
    class SelectMock:
        def where(self, *args, **kwargs): return self
        def options(self, *args, **kwargs): return self
        def order_by(self, *args, **kwargs): return self
        def limit(self, *args, **kwargs): return self
        def offset(self, *args, **kwargs): return self
    sqlalchemy.select = lambda *args, **kwargs: SelectMock()
    class FuncMock:
        def __getattr__(self, name):
            return lambda *a, **k: None
    sqlalchemy.func = FuncMock()
    sqlalchemy.text = lambda s: s
    for t in [
        "DateTime", "ForeignKey", "String", "Integer", "Boolean", "Text",
        "Numeric", "Column", "Index", "CheckConstraint", "UniqueConstraint", "JSON", "Table"
    ]:
        setattr(sqlalchemy, t, make_attr())

    class ColumnMock:
        def __ge__(self, o): return self
        def __le__(self, o): return self
        def __gt__(self, o): return self
        def __lt__(self, o): return self
        def __eq__(self, o): return self
        def __ne__(self, o): return self
        def is_(self, o): return self
        def in_(self, o): return self

    class IntegrityError(Exception):
        def __init__(self, *args, **kwargs): pass
    exc = types.ModuleType("sqlalchemy.exc")
    exc.IntegrityError = IntegrityError
    sqlalchemy.exc = exc
    ext = types.ModuleType("sqlalchemy.ext")
    asyncio = types.ModuleType("sqlalchemy.ext.asyncio")
    class AsyncSession: pass
    asyncio.AsyncSession = AsyncSession
    ext.asyncio = asyncio
    sqlalchemy.ext = ext
    orm = types.ModuleType("sqlalchemy.orm")
    class DeclarativeBase:
        metadata = types.SimpleNamespace()
        def __init__(self, **kwargs):
            for k, v in kwargs.items():
                setattr(self, k, v)
    orm.DeclarativeBase = DeclarativeBase
    orm.Mapped = object
    orm.mapped_column = lambda *a, **k: ColumnMock()
    orm.relationship = lambda *a, **k: None
    orm.selectinload = lambda *a, **k: None
    sqlalchemy.orm = orm
    dialects = types.ModuleType("sqlalchemy.dialects")
    postgresql = types.ModuleType("sqlalchemy.dialects.postgresql")
    postgresql.UUID = lambda *a, **k: None
    postgresql.JSONB = lambda *a, **k: None
    dialects.postgresql = postgresql
    sqlalchemy.dialects = dialects
    sys.modules["sqlalchemy"] = sqlalchemy
    sys.modules["sqlalchemy.exc"] = exc
    sys.modules["sqlalchemy.ext"] = ext
    sys.modules["sqlalchemy.ext.asyncio"] = asyncio
    sys.modules["sqlalchemy.orm"] = orm
    sys.modules["sqlalchemy.dialects"] = dialects
    sys.modules["sqlalchemy.dialects.postgresql"] = postgresql

    pydantic = types.ModuleType("pydantic")
    class BaseModel: pass
    pydantic.BaseModel = BaseModel
    pydantic.field_validator = lambda *args, **kwargs: lambda f: f
    pydantic.AnyHttpUrl = str
    sys.modules["pydantic"] = pydantic
    pydantic_settings = types.ModuleType("pydantic_settings")
    class BaseSettings: pass
    class SettingsConfigDict:
        def __init__(self, **kwargs): pass
    pydantic_settings.BaseSettings = BaseSettings
    pydantic_settings.SettingsConfigDict = SettingsConfigDict
    sys.modules["pydantic_settings"] = pydantic_settings

sys.path.insert(0, "backend")
from app.services.guest_service import GuestTrialService, GUEST_COOKIE_NAME
from app.db.models.guest import GuestTrial


class AsyncContextManagerMock:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        return None


class TestGuestTrialSecurityUnit(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.exam_id = uuid.uuid4()
        self.exam_id_2 = uuid.uuid4()
        self.user_id = uuid.uuid4()
        self.user_id_2 = uuid.uuid4()
        GuestTrialService._ip_identity_history.clear()

    # 1. Cryptographic HMAC-SHA256 Token Signing & Tampering
    def test_token_signing_and_verification(self):
        """Test cryptographic HMAC-SHA256 signing and constant-time verification."""
        token = "test_token_abc_123_xyz"
        signed = GuestTrialService.sign_token(token)

        self.assertIn(".", signed)
        verified = GuestTrialService.verify_signed_token(signed)
        self.assertEqual(verified, token)

    def test_tampered_token_rejected(self):
        """Test that any tampering with token payload or signature is strictly rejected."""
        token = "valid_guest_token_12345"
        signed = GuestTrialService.sign_token(token)
        parts = signed.split(".", 1)

        # Tampered payload
        tampered_token = f"tampered_{parts[0]}.{parts[1]}"
        self.assertIsNone(GuestTrialService.verify_signed_token(tampered_token))

        # Tampered signature
        tampered_sig = f"{parts[0]}.{'0' * 64}"
        self.assertIsNone(GuestTrialService.verify_signed_token(tampered_sig))

        # Missing dot / malformed
        self.assertIsNone(GuestTrialService.verify_signed_token("no_signature_token"))
        self.assertIsNone(GuestTrialService.verify_signed_token(""))
        self.assertIsNone(GuestTrialService.verify_signed_token(None))

    def test_token_hash_properties(self):
        """Test SHA-256 token hashing is 64 hex characters and deterministic."""
        token = "sample_guest_token"
        h1 = GuestTrialService.hash_token(token)
        h2 = GuestTrialService.hash_token(token)

        self.assertEqual(len(h1), 64)
        self.assertEqual(h1, h2)
        self.assertNotEqual(h1, token)

    # 2. First Attempt Lifecycle
    async def test_first_attempt_succeeds(self):
        """Test first guest attempt successfully creates an IN_PROGRESS GuestTrial."""
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=None), scalar=MagicMock(return_value=0)))
        mock_db.begin_nested = MagicMock(return_value=AsyncContextManagerMock())
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        token_hash = "a" * 64
        trial, is_resumed = await GuestTrialService.start_or_resume_guest_trial(
            mock_db,
            token_hash=token_hash,
            exam_id=self.exam_id,
            client_ip="127.0.0.1",
            user_agent="UnitTester",
        )

        self.assertFalse(is_resumed)
        self.assertEqual(trial.token_hash, token_hash)
        self.assertEqual(trial.exam_id, self.exam_id)
        self.assertEqual(trial.status, "IN_PROGRESS")
        self.assertEqual(trial.ip_address, "127.0.0.1")
        mock_db.add.assert_called_once()

    # 3. Active Attempt Resume on Refresh
    async def test_active_exam_resume_succeeds_without_consuming_trial(self):
        """Test that refreshing an active IN_PROGRESS exam for the same exam resumes cleanly."""
        existing_trial = GuestTrial()
        existing_trial.id = uuid.uuid4()
        existing_trial.token_hash = "a" * 64
        existing_trial.exam_id = self.exam_id
        existing_trial.status = "IN_PROGRESS"
        existing_trial.ip_address = "127.0.0.1"

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=existing_trial)))
        mock_db.add = MagicMock()

        # Check eligibility with target exam ID
        eligible, trial, is_resuming = await GuestTrialService.check_guest_eligibility(
            mock_db, token_hash="a" * 64, target_exam_id=self.exam_id
        )
        self.assertTrue(eligible)
        self.assertTrue(is_resuming)
        self.assertEqual(trial.id, existing_trial.id)

        # start_or_resume_guest_trial should return existing without adding a new row
        resumed_trial, is_resumed = await GuestTrialService.start_or_resume_guest_trial(
            mock_db,
            token_hash="a" * 64,
            exam_id=self.exam_id,
            client_ip="127.0.0.1",
        )
        self.assertTrue(is_resumed)
        self.assertEqual(resumed_trial.id, existing_trial.id)
        mock_db.add.assert_not_called()

    # 4. Cross-Exam & Completed Trial Blocking
    async def test_different_exam_blocked_while_active_on_another(self):
        """Test that an active trial on Exam 1 blocks starting Exam 2."""
        existing_trial = GuestTrial()
        existing_trial.id = uuid.uuid4()
        existing_trial.token_hash = "a" * 64
        existing_trial.exam_id = self.exam_id
        existing_trial.status = "IN_PROGRESS"

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=existing_trial)))

        eligible, trial, is_resuming = await GuestTrialService.check_guest_eligibility(
            mock_db, token_hash="a" * 64, target_exam_id=self.exam_id_2
        )
        self.assertFalse(eligible)
        self.assertFalse(is_resuming)

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.start_or_resume_guest_trial(
                mock_db,
                token_hash="a" * 64,
                exam_id=self.exam_id_2,
            )
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertEqual(ctx.exception.detail, "GUEST_LIMIT_REACHED")

    async def test_completed_exam_blocked(self):
        """Test that once a trial is COMPLETED, any attempt to start or resume is rejected with 403."""
        completed_trial = GuestTrial()
        completed_trial.id = uuid.uuid4()
        completed_trial.token_hash = "a" * 64
        completed_trial.exam_id = self.exam_id
        completed_trial.status = "COMPLETED"

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=completed_trial)))

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.start_or_resume_guest_trial(
                mock_db,
                token_hash="a" * 64,
                exam_id=self.exam_id,
            )
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertEqual(ctx.exception.detail, "GUEST_LIMIT_REACHED")

    # 5. Concurrency Race Condition Safety
    async def test_concurrent_request_caught_by_savepoint(self):
        """Test race condition: concurrent request raises IntegrityError, caught and mapped to 403."""
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=None), scalar=MagicMock(return_value=0)))
        mock_db.begin_nested = MagicMock(return_value=AsyncContextManagerMock())
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock(side_effect=IntegrityError("unique constraint", params=None, orig=Exception("duplicate")))

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.start_or_resume_guest_trial(
                mock_db,
                token_hash="a" * 64,
                exam_id=self.exam_id,
                client_ip="127.0.0.1",
            )
        self.assertEqual(ctx.exception.status_code, 403)
        self.assertEqual(ctx.exception.detail, "GUEST_LIMIT_REACHED")

    # 6. Submission & Claiming Hardening
    async def test_complete_guest_trial(self):
        """Test that submitting an exam completes the guest trial with a submitted_at timestamp."""
        trial = GuestTrial()
        trial.id = uuid.uuid4()
        trial.token_hash = "b" * 64
        trial.exam_id = self.exam_id
        trial.status = "IN_PROGRESS"

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=trial)))
        mock_db.flush = AsyncMock()

        res = await GuestTrialService.complete_guest_trial(mock_db, "b" * 64)
        self.assertEqual(res.status, "COMPLETED")
        self.assertIsNotNone(res.submitted_at)

    async def test_claim_guest_trial_valid(self):
        """Test linking guest trial to an authenticated user upon first claim."""
        trial = GuestTrial()
        trial.id = uuid.uuid4()
        trial.token_hash = "c" * 64
        trial.exam_id = self.exam_id
        trial.status = "COMPLETED"
        trial.claimed_by_user_id = None

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=trial)))
        mock_db.flush = AsyncMock()

        res = await GuestTrialService.claim_guest_trial(
            mock_db, "c" * 64, self.user_id, expected_exam_id=self.exam_id
        )
        self.assertEqual(res.claimed_by_user_id, self.user_id)

    async def test_claim_guest_trial_exam_mismatch_rejected(self):
        """Test that claiming a trial with a mismatched exam ID raises HTTP 400 EXAM_ID_MISMATCH."""
        trial = GuestTrial()
        trial.id = uuid.uuid4()
        trial.token_hash = "c" * 64
        trial.exam_id = self.exam_id
        trial.status = "COMPLETED"
        trial.claimed_by_user_id = None

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=trial)))

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.claim_guest_trial(
                mock_db, "c" * 64, self.user_id, expected_exam_id=self.exam_id_2
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(ctx.exception.detail, "EXAM_ID_MISMATCH")

    async def test_claim_guest_trial_already_claimed_rejected(self):
        """Test that claiming a trial already claimed by another user raises HTTP 409 TRIAL_ALREADY_CLAIMED."""
        trial = GuestTrial()
        trial.id = uuid.uuid4()
        trial.token_hash = "c" * 64
        trial.exam_id = self.exam_id
        trial.status = "COMPLETED"
        trial.claimed_by_user_id = self.user_id_2  # Already claimed by user 2

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=trial)))

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.claim_guest_trial(
                mock_db, "c" * 64, self.user_id, expected_exam_id=self.exam_id
            )
        self.assertEqual(ctx.exception.status_code, 409)
        self.assertEqual(ctx.exception.detail, "TRIAL_ALREADY_CLAIMED")

    async def test_claim_guest_trial_idempotent_replay(self):
        """Test that re-claiming by the exact same user succeeds idempotently without error."""
        trial = GuestTrial()
        trial.id = uuid.uuid4()
        trial.token_hash = "c" * 64
        trial.exam_id = self.exam_id
        trial.status = "COMPLETED"
        trial.claimed_by_user_id = self.user_id  # Already claimed by this same user

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=trial)))

        res = await GuestTrialService.claim_guest_trial(
            mock_db, "c" * 64, self.user_id, expected_exam_id=self.exam_id
        )
        self.assertEqual(res.claimed_by_user_id, self.user_id)

    # 7. Rate Limiting Tests
    def test_ip_identity_rate_limit_burst(self):
        """Test that rapid burst of new guest identity requests from one IP triggers HTTP 429."""
        ip = "192.168.1.100"
        for _ in range(20):
            GuestTrialService.check_ip_identity_rate_limit(ip)

        # 21st request in the same minute should be rejected
        with self.assertRaises(HTTPException) as ctx:
            GuestTrialService.check_ip_identity_rate_limit(ip)
        self.assertEqual(ctx.exception.status_code, 429)
        self.assertEqual(ctx.exception.detail, "TOO_MANY_GUEST_REQUESTS")

    async def test_ip_trial_rate_limit_hourly(self):
        """Test that exceeding hourly trials from the same IP triggers HTTP 429."""
        mock_db = AsyncMock()
        # Mock 15 existing trials from this IP in past hour
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar=MagicMock(return_value=15)))

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.check_ip_trial_rate_limit(mock_db, "10.0.0.50")
        self.assertEqual(ctx.exception.status_code, 429)
        self.assertEqual(ctx.exception.detail, "IP_HOURLY_GUEST_LIMIT_REACHED")

    async def test_shared_ip_legitimate_users_allowed(self):
        """Test that multiple legitimate users on a shared IP (below limit) can take trials."""
        mock_db = AsyncMock()
        # Mock 3 existing trials on shared library / hostel Wi-Fi (well below 15 limit)
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar=MagicMock(return_value=3)))

        # Should complete smoothly without raising any exception
        await GuestTrialService.check_ip_trial_rate_limit(mock_db, "10.0.0.50")


if __name__ == "__main__":
    unittest.main()

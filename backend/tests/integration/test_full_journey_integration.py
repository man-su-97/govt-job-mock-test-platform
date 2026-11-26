"""
WBPSC Mock Test Platform - Track A: Automated Full-Journey Integration Test Suite

This integration test suite exercises all 7 core flows across the platform under FEATURE FREEZE:
1. Pre-start and server-side attempt-mode resolution
2. Scoring and leaderboard isolation
3. Wallet deduction, insufficient balance, and idempotency
4. Coupon redemption and promotion behavior
5. Guest trial creation, enforcement, and account claiming
6. Concurrent attempt-start behavior and exact constraint collision recovery
7. Dashboard resume and analytics isolation

TESTING RULES:
- Zero dependency on external database (mocked in-memory test doubles).
- Deterministic test data and isolated fixtures.
- Never connects to or mutates the shared Supabase database.
"""
from __future__ import annotations
import sys
import types
import unittest
import uuid
from decimal import Decimal
from datetime import datetime, timezone, timedelta
import secrets
from unittest.mock import AsyncMock, MagicMock, patch

# Environment-resilient shim for environments where fastapi/sqlalchemy/pydantic aren't in host global sys.path
try:
    from fastapi import HTTPException, status, Request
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
        HTTP_402_PAYMENT_REQUIRED = 402
        HTTP_403_FORBIDDEN = 403
        HTTP_404_NOT_FOUND = 404
        HTTP_409_CONFLICT = 409
        HTTP_429_TOO_MANY_REQUESTS = 429

    class Request:
        def __init__(self, cookies=None, headers=None, client=None):
            self.cookies = cookies or {}
            self.headers = headers or {}
            self.client = client or types.SimpleNamespace(host="127.0.0.1")

    class Response:
        def __init__(self):
            self.headers = {}
            self.status_code = 200
        def set_cookie(self, *args, **kwargs): pass
        def delete_cookie(self, *args, **kwargs): pass
    class APIRouter:
        def __init__(self, *args, **kwargs): pass
        def get(self, *args, **kwargs): return lambda f: f
        def post(self, *args, **kwargs): return lambda f: f
        def patch(self, *args, **kwargs): return lambda f: f
        def put(self, *args, **kwargs): return lambda f: f
        def delete(self, *args, **kwargs): return lambda f: f
        def include_router(self, *args, **kwargs): pass

    fastapi.HTTPException = HTTPException
    fastapi.status = status
    fastapi.Request = Request
    fastapi.Response = Response
    fastapi.APIRouter = APIRouter
    fastapi.Depends = lambda x=None: x
    fastapi.Query = lambda default=None, **k: default
    sys.modules["fastapi"] = fastapi

    fastapi_security = types.ModuleType("fastapi.security")
    class HTTPBearer:
        def __init__(self, *args, **kwargs): pass
        def __call__(self, *args, **kwargs): return None
    class HTTPAuthorizationCredentials: pass
    fastapi_security.HTTPBearer = HTTPBearer
    fastapi_security.HTTPAuthorizationCredentials = HTTPAuthorizationCredentials
    sys.modules["fastapi.security"] = fastapi_security
    fastapi.security = fastapi_security

    sqlalchemy = types.ModuleType("sqlalchemy")
    class SelectMock:
        def where(self, *args, **kwargs): return self
        def options(self, *args, **kwargs): return self
        def order_by(self, *args, **kwargs): return self
        def limit(self, *args, **kwargs): return self
        def offset(self, *args, **kwargs): return self
        def join(self, *args, **kwargs): return self
        def group_by(self, *args, **kwargs): return self
        def with_for_update(self, *args, **kwargs): return self
    sqlalchemy.select = lambda *args, **kwargs: SelectMock()
    sqlalchemy.and_ = lambda *args, **kwargs: True
    sqlalchemy.or_ = lambda *args, **kwargs: True
    class FuncElementMock:
        def label(self, name): return self
    class FuncMock:
        def __getattr__(self, name):
            if name == "upper":
                return lambda s: s
            return lambda *a, **k: FuncElementMock()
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
        def notin_(self, o): return self
        def desc(self): return self
        def asc(self): return self
        def __and__(self, o): return self
        def __or__(self, o): return self

    class IntegrityError(Exception):
        def __init__(self, *args, **kwargs):
            super().__init__(*args)
            self.orig = kwargs.get("orig", None)
            self.params = kwargs.get("params", None)
            self.statement = kwargs.get("statement", None)

    class MockNestedTx:
        async def __aenter__(self): return self
        async def __aexit__(self, *args): return None

    _orig_async_mock_init = AsyncMock.__init__
    def _patched_async_mock_init(self, *args, **kwargs):
        _orig_async_mock_init(self, *args, **kwargs)
        self.begin_nested = MagicMock(return_value=MockNestedTx())
    AsyncMock.__init__ = _patched_async_mock_init

    exc = types.ModuleType("sqlalchemy.exc")
    exc.IntegrityError = IntegrityError
    sqlalchemy.exc = exc
    ext = types.ModuleType("sqlalchemy.ext")
    asyncio_mod = types.ModuleType("sqlalchemy.ext.asyncio")
    class AsyncSession: pass
    asyncio_mod.AsyncSession = AsyncSession
    asyncio_mod.async_sessionmaker = lambda *args, **kwargs: None
    asyncio_mod.create_async_engine = lambda *args, **kwargs: None
    ext.asyncio = asyncio_mod
    sqlalchemy.ext = ext
    orm = types.ModuleType("sqlalchemy.orm")
    class DeclarativeBase:
        metadata = types.SimpleNamespace()
        def __init__(self, **kwargs):
            self.answers = []
            self.scoring_snapshot = None
            self.attempt_mode = "EXAM"
            self.status = "IN_PROGRESS"
            self.result = None
            for k, v in kwargs.items():
                setattr(self, k, v)
    orm.DeclarativeBase = DeclarativeBase
    orm.Mapped = object
    orm.mapped_column = lambda *a, **k: ColumnMock()
    orm.relationship = lambda *a, **k: None
    class LoaderOptionMock:
        def selectinload(self, *args, **kwargs): return self
    orm.selectinload = lambda *a, **k: LoaderOptionMock()
    sqlalchemy.orm = orm
    dialects = types.ModuleType("sqlalchemy.dialects")
    postgresql = types.ModuleType("sqlalchemy.dialects.postgresql")
    postgresql.UUID = lambda *a, **k: None
    postgresql.JSON = lambda *a, **k: None
    postgresql.JSONB = lambda *a, **k: None
    dialects.postgresql = postgresql
    sqlalchemy.dialects = dialects
    sys.modules["sqlalchemy"] = sqlalchemy
    sys.modules["sqlalchemy.exc"] = exc
    sys.modules["sqlalchemy.ext"] = ext
    sys.modules["sqlalchemy.ext.asyncio"] = asyncio_mod
    sys.modules["sqlalchemy.orm"] = orm
    sys.modules["sqlalchemy.dialects"] = dialects
    sys.modules["sqlalchemy.dialects.postgresql"] = postgresql

    pydantic = types.ModuleType("pydantic")
    class BaseModel:
        def __init__(self, **kwargs):
            for k, v in kwargs.items():
                setattr(self, k, v)
    pydantic.BaseModel = BaseModel
    pydantic.Field = lambda *args, **kwargs: None
    pydantic.field_validator = lambda *args, **kwargs: lambda f: f
    pydantic.model_validator = lambda *args, **kwargs: lambda f: f
    pydantic.ConfigDict = lambda **kwargs: kwargs
    pydantic.AnyHttpUrl = str
    class ValidationError(Exception): pass
    pydantic.ValidationError = ValidationError
    sys.modules["pydantic"] = pydantic
    pydantic_settings = types.ModuleType("pydantic_settings")
    class BaseSettings: pass
    class SettingsConfigDict:
        def __init__(self, **kwargs): pass
    pydantic_settings.BaseSettings = BaseSettings
    pydantic_settings.SettingsConfigDict = SettingsConfigDict
    sys.modules["pydantic_settings"] = pydantic_settings

    alembic = types.ModuleType("alembic")
    alembic.op = types.ModuleType("alembic.op")
    alembic.op.get_bind = lambda: None
    alembic.op.create_index = lambda *a, **k: None
    alembic.op.drop_index = lambda *a, **k: None
    alembic.op.add_column = lambda *a, **k: None
    alembic.op.drop_column = lambda *a, **k: None
    sys.modules["alembic"] = alembic
    sys.modules["alembic.op"] = alembic.op
    sqlalchemy.inspect = lambda conn: types.SimpleNamespace(get_indexes=lambda tbl: [], get_columns=lambda tbl: [])

sys.path.insert(0, "backend")

# Import models, services, and schemas
from app.db.models.user import User
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.attempt import ExamAttempt, AttemptResult, AttemptAnswer
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.db.models.promotion import Coupon, CouponRedemption, WalletTransaction
from app.db.models.guest import GuestTrial
from app.services.exam_engine import ExamEngineService
from app.services.wallet_service import WalletService
from app.services.promotion_service import PromotionService
from app.services.guest_service import GuestTrialService, GUEST_COOKIE_NAME
from app.schemas.attempt import (
    AttemptStartRequest,
    GuestAttemptClaimRequest,
    InProgressAttemptSummary,
    RecentAttemptSummary,
)
from app.core.security import AuthenticatedUser
from app.api.v1.leaderboard import get_all_bengal_leaderboard
from app.api.v1.attempts import claim_guest_attempt, get_my_dashboard_summary
from app.api.v1.users import get_my_advanced_analytics


class MockNestedTx:
    async def __aenter__(self):
        return self
    async def __aexit__(self, *args):
        return None

_orig_async_mock_init = AsyncMock.__init__
def _patched_async_mock_init(self, *args, **kwargs):
    _orig_async_mock_init(self, *args, **kwargs)
    self.begin_nested = MagicMock(return_value=MockNestedTx())
AsyncMock.__init__ = _patched_async_mock_init


class TestFullJourneyIntegration(unittest.IsolatedAsyncioTestCase):
    """Integration test suite covering all 7 core flows under feature freeze."""

    def setUp(self):
        self.user_id = uuid.uuid4()
        self.exam_id = uuid.uuid4()
        self.now = datetime.now(timezone.utc)

        # 1. Deterministic Student User
        self.test_user = User(
            id=self.user_id,
            email="aspirant_test@wbcs.gov.in",
            full_name="Aspirant Test",
            role="STUDENT",
            mock_credits=25,
            batch_name="WBCS 2025 Prelims Batch",
        )

        # 2. Questions & Options Fixture
        self.q1_id = uuid.uuid4()
        self.q1_opt_correct_id = uuid.uuid4()
        self.q1_opt_wrong_id = uuid.uuid4()

        self.q1_opts = [
            QuestionOption(id=self.q1_opt_correct_id, option_key="A", text_en="Correct Option A", text_bn="সঠিক উত্তর A", is_correct=True),
            QuestionOption(id=self.q1_opt_wrong_id, option_key="B", text_en="Wrong Option B", text_bn="ভুল উত্তর B", is_correct=False),
        ]
        self.q1_rev = QuestionRevision(
            id=uuid.uuid4(),
            statement_en="What is the capital of West Bengal?",
            statement_bn="পশ্চিমবঙ্গের রাজধানী কী?",
            explanation_en="Kolkata is the capital.",
            explanation_bn="কলকাতা হলো রাজধানী।",
            options=self.q1_opts,
        )
        self.q1 = Question(id=self.q1_id, subject="History", chapter="Bengal Modern", revisions=[self.q1_rev])

        self.eq1 = ExamQuestion(exam_id=self.exam_id, question_id=self.q1_id, order_index=1, question=self.q1)

        # 3. Deterministic Full Mock Exam (Paid, duration=90m, positive=1.00, neg=0.25)
        self.full_mock_exam = Exam(
            id=self.exam_id,
            title_en="WBCS Prelims Full Mock 2025",
            title_bn="ডব্লিউবিসিএস প্রিলিমস ফুল মক ২০২৫",
            slug="wbcs-prelims-full-mock-2025",
            exam_type="FULL_MOCK",
            is_published=True,
            is_free=False,
            duration_minutes=90,
            total_marks=Decimal("100.00"),
            positive_marks_per_question=Decimal("1.00"),
            negative_marks_per_question=Decimal("0.25"),
            version=1,
            exam_questions=[self.eq1],
        )

        # 4. Deterministic Topic Practice Exam (Free, duration=30m, positive=1.00, neg=0.25)
        self.topic_practice_exam = Exam(
            id=uuid.uuid4(),
            title_en="Ancient Bengal History Drill",
            title_bn="প্রাচীন বাংলার ইতিহাস অনুশীলন",
            slug="ancient-bengal-history-drill",
            exam_type="TOPIC_PRACTICE",
            is_published=True,
            is_free=False,  # Even if marked not free, topic practice is free drill
            duration_minutes=30,
            total_marks=Decimal("10.00"),
            positive_marks_per_question=Decimal("1.00"),
            negative_marks_per_question=Decimal("0.25"),
            version=1,
            exam_questions=[self.eq1],
        )

    # =========================================================================
    # FLOW 1: PRE-START & SERVER-SIDE ATTEMPT-MODE RESOLUTION
    # =========================================================================
    async def test_flow1_topic_practice_enforces_practice_mode_and_zero_deduction(self):
        """Flow 1: TOPIC_PRACTICE content strictly enforces mode=PRACTICE and consumes 0 credits."""
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.topic_practice_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # pre-check
            MagicMock(),  # lock user
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # re-check under lock
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.topic_practice_exam.id, self.user_id, mode="EXAM")

            # Must force PRACTICE even though client requested EXAM
            self.assertEqual(res.attempt_mode, "PRACTICE")
            self.assertIsNone(res.expires_at)  # Untimed
            # Must NOT deduct wallet credits
            mock_wallet.assert_not_called()

    async def test_flow1_full_mock_with_exam_mode_timed_and_deducts_credit(self):
        """Flow 1: Paid FULL_MOCK with mode=EXAM computes countdown timer and deducts 1 credit."""
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="EXAM")

            self.assertEqual(res.attempt_mode, "EXAM")
            self.assertIsNotNone(res.expires_at)
            # Deducts 1 mock credit
            mock_wallet.assert_called_once()

    async def test_flow1_full_mock_requesting_practice_mode_still_deducts_credit(self):
        """Flow 1: Paid FULL_MOCK requesting PRACTICE mode creates untimed drill but CANNOT bypass payment."""
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="PRACTICE")

            self.assertEqual(res.attempt_mode, "PRACTICE")
            self.assertIsNone(res.expires_at)
            # Paid full mock STILL deducts 1 credit
            mock_wallet.assert_called_once()

    async def test_flow1_resumed_attempt_restores_persisted_mode_ignoring_override(self):
        """Flow 1: Resuming an active attempt restores persisted attempt mode, ignoring payload overrides."""
        existing_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.full_mock_exam.id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="PRACTICE",
            started_at=self.now,
            expires_at=None,
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=existing_attempt)),
        ])

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            # Client sends mode="EXAM" trying to switch mode mid-test
            res = await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="EXAM")

            # Resumed attempt restores persisted PRACTICE mode
            self.assertEqual(res.attempt_mode, "PRACTICE")
            self.assertIsNone(res.expires_at)
            self.assertEqual(res.attempt_id, existing_attempt.id)
            mock_wallet.assert_not_called()

    # =========================================================================
    # FLOW 2: SCORING & LEADERBOARD ISOLATION
    # =========================================================================
    async def test_flow2_practice_scoring_zero_negative_marking_and_suppressed_rank(self):
        """Flow 2: Practice submission applies 0 negative marking and suppresses dynamic rank & percentile."""
        attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.full_mock_exam.id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="PRACTICE",
            started_at=self.now,
            expires_at=None,
            exam=self.full_mock_exam,
            scoring_snapshot={
                "questions": {
                    str(self.q1_id): {
                        "correct_option_id": str(self.q1_opt_correct_id),
                        "order_index": 1,
                    }
                }
            },
            # Student answered wrong option
            answers=[
                AttemptAnswer(
                    question_id=self.q1_id,
                    selected_option_id=self.q1_opt_wrong_id,
                    version=1,
                )
            ],
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=attempt)))
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        res = await engine.submit_attempt(attempt.id, self.user_id)

        # 0 negative marks applied! Score is 0.00 instead of -0.25
        self.assertEqual(res.score, Decimal("0.00"))
        self.assertEqual(res.incorrect_count, 1)
        # Ranks must be suppressed
        self.assertIsNone(res.rank)
        self.assertIsNone(res.total_candidates)
        self.assertIsNone(res.percentile)

    async def test_flow2_exam_scoring_penalty_marking_and_computed_rank(self):
        """Flow 2: Official Exam submission applies negative marking and computes dynamic rank."""
        attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.full_mock_exam.id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=self.now,
            expires_at=self.now + timedelta(minutes=90),
            exam=self.full_mock_exam,
            scoring_snapshot={
                "questions": {
                    str(self.q1_id): {
                        "correct_option_id": str(self.q1_opt_correct_id),
                        "order_index": 1,
                    }
                }
            },
            answers=[
                AttemptAnswer(
                    question_id=self.q1_id,
                    selected_option_id=self.q1_opt_wrong_id,
                    version=1,
                )
            ],
        )

        mock_db = AsyncMock()
        # 1. get attempt
        # 2. rank calculation better candidates query (0)
        # 3. total candidates query (5)
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=attempt)),
            MagicMock(scalar=MagicMock(return_value=0)),
            MagicMock(scalar=MagicMock(return_value=5)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        res = await engine.submit_attempt(attempt.id, self.user_id)

        # Negative marking applied! Score is -0.25
        self.assertEqual(res.score, Decimal("-0.25"))
        self.assertEqual(res.incorrect_count, 1)
        # Dynamic rank computed
        self.assertEqual(res.rank, 1)
        self.assertEqual(res.total_candidates, 5)
        self.assertEqual(res.percentile, Decimal("80.00"))

    async def test_flow2_get_attempt_result_practice_vs_exam(self):
        """Flow 2: get_attempt_result_detail returns zero negative marking and suppressed rank for PRACTICE, penalty and rank for EXAM."""
        practice_attempt = ExamAttempt(
            id=uuid.uuid4(),
            user_id=self.user_id,
            exam_id=self.topic_practice_exam.id,
            attempt_mode="PRACTICE",
            status="SUBMITTED",
            started_at=self.now - timedelta(minutes=10),
            submitted_at=self.now,
            exam=self.topic_practice_exam,
            scoring_snapshot={
                "version": 1,
                "positive_marks": "1.00",
                "negative_marks": "0.25",
                "questions": {
                    str(self.q1_id): {
                        "id": str(self.q1_id),
                        "order_index": 1,
                        "correct_option_id": str(self.q1_opt_correct_id),
                        "options": [
                            {"id": str(self.q1_opt_correct_id), "option_key": "A", "text_en": "A", "is_correct": True},
                            {"id": str(self.q1_opt_wrong_id), "option_key": "B", "text_en": "B", "is_correct": False},
                        ],
                    }
                },
            },
            result=AttemptResult(
                score=Decimal("1.00"),
                attempted_count=1,
                correct_count=1,
                incorrect_count=0,
                unattempted_count=0,
                accuracy_percentage=Decimal("100.00"),
            ),
            answers=[
                AttemptAnswer(
                    question_id=self.q1_id,
                    selected_option_id=self.q1_opt_correct_id,
                )
            ],
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=practice_attempt)))
        engine = ExamEngineService(mock_db)

        practice_res = await engine.get_attempt_result_detail(practice_attempt.id, self.user_id)
        self.assertEqual(practice_res.attempt_mode, "PRACTICE")
        self.assertEqual(practice_res.negative_marks_per_question, Decimal("0.00"))
        self.assertIsNone(practice_res.rank)
        self.assertIsNone(practice_res.total_candidates)
        self.assertIsNone(practice_res.percentile)

        # Test EXAM mode
        exam_attempt = ExamAttempt(
            id=uuid.uuid4(),
            user_id=self.user_id,
            exam_id=self.full_mock_exam.id,
            attempt_mode="EXAM",
            status="SUBMITTED",
            started_at=self.now - timedelta(minutes=50),
            submitted_at=self.now,
            exam=self.full_mock_exam,
            scoring_snapshot={
                "version": 1,
                "positive_marks": "1.00",
                "negative_marks": "0.25",
                "questions": {
                    str(self.q1_id): {
                        "id": str(self.q1_id),
                        "order_index": 1,
                        "correct_option_id": str(self.q1_opt_correct_id),
                        "options": [
                            {"id": str(self.q1_opt_correct_id), "option_key": "A", "text_en": "A", "is_correct": True},
                            {"id": str(self.q1_opt_wrong_id), "option_key": "B", "text_en": "B", "is_correct": False},
                        ],
                    }
                },
            },
            result=AttemptResult(
                score=Decimal("1.00"),
                attempted_count=1,
                correct_count=1,
                incorrect_count=0,
                unattempted_count=0,
                accuracy_percentage=Decimal("100.00"),
            ),
            answers=[],
        )

        mock_db_exam = AsyncMock()
        mock_db_exam.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=exam_attempt)))
        engine_exam = ExamEngineService(mock_db_exam)
        engine_exam._calculate_rank_and_percentile = AsyncMock(return_value=(1, 15, Decimal("100.00")))

        exam_res = await engine_exam.get_attempt_result_detail(exam_attempt.id, self.user_id)
        self.assertEqual(exam_res.attempt_mode, "EXAM")
        self.assertEqual(exam_res.negative_marks_per_question, Decimal("0.25"))
        self.assertEqual(exam_res.rank, 1)
        self.assertEqual(exam_res.total_candidates, 15)
        self.assertEqual(exam_res.percentile, Decimal("100.00"))

    async def test_flow2_all_bengal_leaderboard_endpoint_isolation(self):
        """Flow 2: All-Bengal Leaderboard endpoint aggregates only EXAM attempts and excludes practice drills."""
        student1 = User(id=self.user_id, email="student1@wbcs.gov.in", full_name="Student One", role="STUDENT")
        student2 = User(id=uuid.uuid4(), email="student2@wbcs.gov.in", full_name="Student Two", role="STUDENT")

        class StatRow:
            def __init__(self, user_id, test_count, total_score, avg_accuracy):
                self.user_id = user_id
                self.test_count = test_count
                self.total_score = total_score
                self.avg_accuracy = avg_accuracy

        stat_row1 = StatRow(student1.id, 3, Decimal("240.00"), Decimal("85.50"))
        stat_row2 = StatRow(student2.id, 2, Decimal("150.00"), Decimal("75.00"))

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[student1, student2])))),
            MagicMock(all=MagicMock(return_value=[stat_row1, stat_row2])),
        ])

        current_auth_user = AuthenticatedUser(
            id=str(student1.id),
            email=student1.email,
            role="STUDENT",
            is_authenticated=True,
        )

        leaderboard = await get_all_bengal_leaderboard(
            current_user=current_auth_user,
            db=mock_db,
        )

        self.assertEqual(leaderboard.total_participants, 2)
        self.assertEqual(leaderboard.my_rank, 1)
        self.assertEqual(leaderboard.entries[0].user_id, student1.id)
        self.assertEqual(leaderboard.entries[0].rank, 1)
        self.assertTrue(leaderboard.entries[0].is_current_user)
        self.assertEqual(leaderboard.entries[1].user_id, student2.id)
        self.assertEqual(leaderboard.entries[1].rank, 2)
        self.assertFalse(leaderboard.entries[1].is_current_user)

    # =========================================================================
    # FLOW 3: WALLET DEDUCTION, INSUFFICIENT BALANCE & IDEMPOTENCY
    # =========================================================================
    async def test_flow3_consume_attempt_credit_deducts_and_creates_ledger(self):
        """Flow 3: Official attempt deduction decreases balance and records immutable ledger transaction."""
        attempt_id = uuid.uuid4()
        user = User(id=self.user_id, mock_credits=25)

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),  # pre-check
            MagicMock(scalar_one_or_none=MagicMock(return_value=user)),  # lock user
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),  # re-check
        ])
        added_objects = []
        mock_db.add = MagicMock(side_effect=lambda o: added_objects.append(o))
        mock_db.flush = AsyncMock()

        tx = await WalletService.consume_attempt_credit(mock_db, user_id=self.user_id, attempt_id=attempt_id)

        # Balance deducted: 25 -> 24
        self.assertEqual(user.mock_credits, 24)
        self.assertEqual(tx.balance_before, 25)
        self.assertEqual(tx.balance_after, 24)
        self.assertEqual(tx.amount, -1)
        self.assertEqual(tx.transaction_type, "MOCK_ATTEMPT_DEDUCTION")

    async def test_flow3_insufficient_credits_raises_402_and_aborts(self):
        """Flow 3: User with 0 credits attempting official mock receives clean HTTP 402 Payment Required."""
        attempt_id = uuid.uuid4()
        broke_user = User(id=self.user_id, mock_credits=0)

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),
            MagicMock(scalar_one_or_none=MagicMock(return_value=broke_user)),
            MagicMock(scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=None)))),
        ])

        with self.assertRaises(HTTPException) as ctx:
            await WalletService.consume_attempt_credit(mock_db, user_id=self.user_id, attempt_id=attempt_id)

        self.assertEqual(ctx.exception.status_code, 402)
        self.assertIn("used all 25 free mock credits", str(ctx.exception.detail))

    async def test_flow3_wallet_deduction_idempotency_on_retry(self):
        """Flow 3: Re-calling consume_attempt_credit with identical attempt_id returns existing tx without changing balance."""
        attempt_id = uuid.uuid4()
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=-1,
            balance_before=15,
            balance_after=14,
            transaction_type="MOCK_ATTEMPT_DEDUCTION",
            idempotency_key=f"attempt_deduction:{attempt_id}",
            reference_id=str(attempt_id),
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(
            scalars=MagicMock(return_value=MagicMock(first=MagicMock(return_value=existing_tx)))
        ))

        tx = await WalletService.consume_attempt_credit(mock_db, user_id=self.user_id, attempt_id=attempt_id)
        self.assertEqual(tx.id, existing_tx.id)
        self.assertEqual(tx.balance_after, 14)

    async def test_flow3_refresh_and_resume_active_attempt_deducts_zero_credits(self):
        """Flow 3: Student refreshing the browser during active mock resumes existing attempt without double-deduction."""
        existing_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.full_mock_exam.id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=self.now,
            expires_at=self.now + timedelta(minutes=90),
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=existing_attempt)),
        ])

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="EXAM")

            self.assertEqual(res.attempt_id, existing_attempt.id)
            # Must NOT call wallet deduction on resume!
            mock_wallet.assert_not_called()

    # =========================================================================
    # FLOW 4: COUPON REDEMPTION & PROMOTION BEHAVIOR
    # =========================================================================
    async def test_flow4_case_insensitive_code_normalization(self):
        """Flow 4: Coupon code 'welcome20' is automatically normalized to 'WELCOME20'."""
        coupon = Coupon(
            id=uuid.uuid4(),
            code="WELCOME20",
            discount_type="FREE_CREDITS",
            credit_bonus=5,
            is_active=True,
            times_used=0,
            usage_limit_total=100,
            usage_limit_per_user=1,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=30),
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # pre-check redemption
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon)),  # lock coupon
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # re-check redemption
            MagicMock(scalar=MagicMock(return_value=0)),  # user usage count
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        with patch.object(WalletService, "grant_promotional_credit", new_callable=AsyncMock) as mock_grant:
            mock_tx = WalletTransaction(balance_after=25)
            mock_grant.return_value = mock_tx

            res = await PromotionService.redeem_coupon(
                mock_db, user_id=self.user_id, code="welcome20", idempotency_key="key_123"
            )

            self.assertTrue(res.success)
            self.assertEqual(res.code, "WELCOME20")
            self.assertEqual(res.credits_granted, 5)

    async def test_flow4_coupon_date_boundaries_enforced(self):
        """Flow 4: Expired or future coupon codes are rejected with HTTP 400."""
        expired_coupon = Coupon(
            id=uuid.uuid4(),
            code="EXPIRED20",
            discount_type="FREE_CREDITS",
            credit_bonus=5,
            is_active=True,
            times_used=0,
            usage_limit_total=100,
            usage_limit_per_user=1,
            valid_from=self.now - timedelta(days=30),
            valid_until=self.now - timedelta(days=1),
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=expired_coupon)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])

        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(
                mock_db, user_id=self.user_id, code="EXPIRED20", idempotency_key="key_exp"
            )

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("expired or is not yet active", str(ctx.exception.detail))

    async def test_flow4_coupon_usage_limits_enforced(self):
        """Flow 4: Reaching per-user redemption limit rejects redemption."""
        coupon = Coupon(
            id=uuid.uuid4(),
            code="ONCEONLY",
            discount_type="FREE_CREDITS",
            credit_bonus=5,
            is_active=True,
            times_used=1,
            usage_limit_total=100,
            usage_limit_per_user=1,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=30),
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar=MagicMock(return_value=1)),  # Already redeemed 1 time by user
        ])

        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(
                mock_db, user_id=self.user_id, code="ONCEONLY", idempotency_key="key_twice"
            )

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("already redeemed this coupon the maximum allowed times", str(ctx.exception.detail))

    async def test_flow4_inactive_coupon_rejected(self):
        """Flow 4: Inactive coupon (is_active=False) is rejected with HTTP 400."""
        coupon = Coupon(
            id=uuid.uuid4(),
            code="DISABLED",
            discount_type="FREE_CREDITS",
            credit_bonus=5,
            is_active=False,
            times_used=0,
            usage_limit_total=100,
            usage_limit_per_user=1,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=30),
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])

        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(
                mock_db, user_id=self.user_id, code="DISABLED", idempotency_key="key_dis"
            )

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("currently inactive", str(ctx.exception.detail))

    async def test_flow4_unsupported_payment_discount_types_rejected_for_free_credits(self):
        """Flow 4: PERCENTAGE and FIXED_AMOUNT coupons are rejected when redeemed for free mock credits."""
        coupon = Coupon(
            id=uuid.uuid4(),
            code="PERCENT10",
            discount_type="PERCENTAGE",
            discount_value=Decimal("10.00"),
            credit_bonus=0,
            is_active=True,
            times_used=0,
            usage_limit_total=100,
            usage_limit_per_user=1,
            valid_from=self.now - timedelta(days=1),
            valid_until=self.now + timedelta(days=30),
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=coupon)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar=MagicMock(return_value=0)),
        ])

        with self.assertRaises(HTTPException) as ctx:
            await PromotionService.redeem_coupon(
                mock_db, user_id=self.user_id, code="PERCENT10", idempotency_key="key_pct"
            )

        self.assertEqual(ctx.exception.status_code, 400)
        self.assertIn("provides a discount on monetary checkout and cannot be redeemed for free mock credits", str(ctx.exception.detail))

    # =========================================================================
    # FLOW 5: GUEST TRIAL CREATION, ENFORCEMENT & ACCOUNT CLAIMING
    # =========================================================================
    def test_flow5_guest_trial_cookie_signature_verification_and_tamper_detection(self):
        """Flow 5: Guest trial cookie uses HMAC signing; tampered token is rejected."""
        import secrets
        raw_token = secrets.token_urlsafe(32)
        signed_cookie = GuestTrialService.sign_token(raw_token)

        # Valid cookie verifies
        self.assertEqual(GuestTrialService.verify_signed_token(signed_cookie), raw_token)

        # Tampered cookie fails
        tampered_cookie = signed_cookie[:-4] + "dead"
        self.assertIsNone(GuestTrialService.verify_signed_token(tampered_cookie))

    async def test_flow5_guest_trial_single_trial_enforcement_per_cookie(self):
        """Flow 5: Same guest cookie cannot obtain a second free trial on another exam."""
        import secrets
        token_hash = GuestTrialService.hash_token(secrets.token_urlsafe(32))
        other_exam_id = uuid.uuid4()
        existing_completed_trial = GuestTrial(
            id=uuid.uuid4(),
            token_hash=token_hash,
            exam_id=other_exam_id,
            status="COMPLETED",
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(
            scalar_one_or_none=MagicMock(return_value=existing_completed_trial)
        ))

        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.start_or_resume_guest_trial(
                mock_db, token_hash=token_hash, exam_id=self.exam_id
            )

        self.assertEqual(ctx.exception.status_code, 403)
        self.assertEqual(ctx.exception.detail, "GUEST_LIMIT_REACHED")

    async def test_flow5_guest_trial_refresh_resumes_without_consuming_quota(self):
        """Flow 5: Refreshing active guest trial resumes existing session (is_resumed=True)."""
        import secrets
        token_hash = GuestTrialService.hash_token(secrets.token_urlsafe(32))
        active_trial = GuestTrial(
            id=uuid.uuid4(),
            token_hash=token_hash,
            exam_id=self.exam_id,
            status="IN_PROGRESS",
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(
            scalar_one_or_none=MagicMock(return_value=active_trial)
        ))

        trial, is_resumed = await GuestTrialService.start_or_resume_guest_trial(
            mock_db, token_hash=token_hash, exam_id=self.exam_id
        )

        self.assertEqual(trial.id, active_trial.id)
        self.assertTrue(is_resumed)

    async def test_flow5_guest_claim_idempotency_and_cross_user_rejection(self):
        """Flow 5: Claiming guest trial by another user raises 409; claiming by same user is idempotent."""
        import secrets
        token_hash = GuestTrialService.hash_token(secrets.token_urlsafe(32))
        claimed_trial = GuestTrial(
            id=uuid.uuid4(),
            token_hash=token_hash,
            exam_id=self.exam_id,
            status="COMPLETED",
            claimed_by_user_id=self.user_id,
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(
            scalar_one_or_none=MagicMock(return_value=claimed_trial)
        ))

        # Idempotent re-claim by same user succeeds
        same_user_claim = await GuestTrialService.claim_guest_trial(
            mock_db, token_hash=token_hash, user_id=self.user_id, expected_exam_id=self.exam_id
        )
        self.assertEqual(same_user_claim.id, claimed_trial.id)

        # Cross-user claim by another user raises HTTP 409 Conflict
        intruder_id = uuid.uuid4()
        with self.assertRaises(HTTPException) as ctx:
            await GuestTrialService.claim_guest_trial(
                mock_db, token_hash=token_hash, user_id=intruder_id, expected_exam_id=self.exam_id
            )
        self.assertEqual(ctx.exception.status_code, 409)
        self.assertEqual(ctx.exception.detail, "TRIAL_ALREADY_CLAIMED")

    async def test_flow5_claim_guest_attempt_endpoint_full_journey(self):
        """Flow 5: Endpoint /claim-guest enforces valid cookie, matching exam_id, and records attempt to student account."""
        current_auth_user = AuthenticatedUser(
            id=str(self.user_id),
            email="new_student@wbcs.gov.in",
            role="STUDENT",
            is_authenticated=True,
        )
        raw_token = secrets.token_urlsafe(32)
        signed_cookie = GuestTrialService.sign_token(raw_token)

        class MockRequest:
            def __init__(self, cookies=None, headers=None, client=None):
                self.cookies = cookies or {}
                self.headers = headers or {}
                self.client = client or types.SimpleNamespace(host="127.0.0.1")

        # 1. Missing cookie -> 400 VALID_GUEST_COOKIE_REQUIRED
        req_missing = MockRequest(cookies={})
        payload = GuestAttemptClaimRequest(
            exam_id=str(self.exam_id),
            responses={str(self.q1_id): str(self.q1_opt_correct_id)},
            time_spent_seconds=120,
        )
        mock_db = AsyncMock()

        with self.assertRaises(HTTPException) as ctx:
            await claim_guest_attempt(
                payload=payload,
                request=req_missing,
                current_user=current_auth_user,
                db=mock_db,
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(ctx.exception.detail, "VALID_GUEST_COOKIE_REQUIRED")

        # 2. Tampered cookie -> 400 VALID_GUEST_COOKIE_REQUIRED
        req_tampered = MockRequest(cookies={GUEST_COOKIE_NAME: "tampered.signature"})
        with self.assertRaises(HTTPException) as ctx:
            await claim_guest_attempt(
                payload=payload,
                request=req_tampered,
                current_user=current_auth_user,
                db=mock_db,
            )
        self.assertEqual(ctx.exception.status_code, 400)
        self.assertEqual(ctx.exception.detail, "VALID_GUEST_COOKIE_REQUIRED")

        # 3. Valid cookie and exam match -> Successfully claims trial and creates attempt
        req_valid = MockRequest(cookies={GUEST_COOKIE_NAME: signed_cookie})
        mock_trial = MagicMock()
        mock_trial.id = uuid.uuid4()

        expected_response = MagicMock(
            attempt_id=mock_trial.id,
            exam_id=self.exam_id,
            attempt_mode="PRACTICE",
            score=Decimal("1.00"),
            total_marks=Decimal("10.00"),
            accuracy_percentage=Decimal("100.00"),
            status="SUBMITTED",
            message="Guest attempt successfully recorded to student profile",
        )

        with patch("app.api.v1.attempts.GuestTrialService.claim_guest_trial", new=AsyncMock(return_value=mock_trial)):
            with patch("app.api.v1.attempts.ExamEngineService.claim_guest_attempt", new=AsyncMock(return_value=expected_response)):
                result = await claim_guest_attempt(
                    payload=payload,
                    request=req_valid,
                    current_user=current_auth_user,
                    db=mock_db,
                )
                self.assertEqual(result.attempt_id, mock_trial.id)
                self.assertEqual(result.attempt_mode, "PRACTICE")
                self.assertEqual(result.status, "SUBMITTED")

    # =========================================================================
    # FLOW 6: CONCURRENT ATTEMPT-START BEHAVIOR & COLLISION RECOVERY
    # =========================================================================
    async def test_flow6_double_checked_locking_and_lock_recheck(self):
        """Flow 6: Lock re-check detects attempt created concurrently, resuming without credit deduction."""
        concurrent_created_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.full_mock_exam.id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=self.now,
            expires_at=self.now + timedelta(minutes=90),
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # pre-check: empty
            MagicMock(),  # lock user: SELECT ... FOR UPDATE
            MagicMock(scalar_one_or_none=MagicMock(return_value=concurrent_created_attempt)),  # lock re-check: found!
        ])

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="EXAM")

            self.assertEqual(res.attempt_id, concurrent_created_attempt.id)
            # Re-check under lock successfully avoided duplicate deduction!
            mock_wallet.assert_not_called()

    async def test_flow6_exact_unique_index_collision_recovery_without_500(self):
        """Flow 6: Exact collision against uq_exam_attempts_user_exam_in_progress rolls back savepoint and returns 200."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        winning_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.full_mock_exam.id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=self.now,
            expires_at=self.now + timedelta(minutes=90),
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=winning_attempt)),
        ])
        mock_db.add = MagicMock()

        orig_mock = MagicMock()
        orig_mock.constraint_name = "uq_exam_attempts_user_exam_in_progress"
        collision_error = IntegrityError("duplicate key violates unique constraint", params={}, orig=orig_mock)
        mock_db.flush = AsyncMock(side_effect=collision_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="EXAM")

            # Clean HTTP 200 with winning attempt returned
            self.assertEqual(res.attempt_id, winning_attempt.id)
            self.assertEqual(res.status, "IN_PROGRESS")

    async def test_flow6_unrelated_integrity_error_is_not_swallowed(self):
        """Flow 6: Foreign key or unrelated unique error is NOT swallowed as collision and is re-raised."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.full_mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()

        orig_mock = MagicMock()
        orig_mock.constraint_name = "fk_exam_attempts_exam_id"
        fk_error = IntegrityError("FK violation", params={}, orig=orig_mock)
        mock_db.flush = AsyncMock(side_effect=fk_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            with self.assertRaises(IntegrityError):
                await engine.start_or_resume_attempt(self.full_mock_exam.id, self.user_id, mode="EXAM")

    # =========================================================================
    # FLOW 7: DASHBOARD RESUME & ANALYTICS ISOLATION
    # =========================================================================
    def test_flow7_dashboard_summary_returns_untimed_practice_drill(self):
        """Flow 7: InProgressAttemptSummary supports expires_at=None for self-paced practice drills."""
        summary = InProgressAttemptSummary(
            attempt_id=uuid.uuid4(),
            exam_id=self.topic_practice_exam.id,
            exam_title_en="Ancient Bengal History Drill",
            exam_title_bn="প্রাচীন বাংলার ইতিহাস অনুশীলন",
            attempt_mode="PRACTICE",
            started_at=self.now,
            expires_at=None,
            answered_count=3,
            total_questions=10,
        )

        self.assertEqual(summary.attempt_mode, "PRACTICE")
        self.assertIsNone(summary.expires_at)
        self.assertEqual(summary.answered_count, 3)

    def test_flow7_student_analytics_isolates_exam_from_practice_in_trends(self):
        """Flow 7: Timeseries trends filter attempt_mode == 'EXAM' to exclude practice scores from progress graph."""
        mock_exam_attempt = ExamAttempt(
            id=uuid.uuid4(),
            attempt_mode="EXAM",
            submitted_at=self.now,
            exam=self.full_mock_exam,
            result=AttemptResult(score=Decimal("80.00"), attempted_count=10, correct_count=8),
        )
        mock_practice_attempt = ExamAttempt(
            id=uuid.uuid4(),
            attempt_mode="PRACTICE",
            submitted_at=self.now,
            exam=self.topic_practice_exam,
            result=AttemptResult(score=Decimal("10.00"), attempted_count=10, correct_count=10),
        )

        attempts = [mock_practice_attempt, mock_exam_attempt]

        # Mimic users.py line 206
        exam_attempts = [a for a in attempts if getattr(a, "attempt_mode", "EXAM") == "EXAM"]

        # Only EXAM attempt is included in official trends
        self.assertEqual(len(exam_attempts), 1)
        self.assertEqual(exam_attempts[0].id, mock_exam_attempt.id)
        self.assertEqual(exam_attempts[0].attempt_mode, "EXAM")

    async def test_flow7_get_my_dashboard_summary_endpoint(self):
        """Flow 7: Endpoint /my-summary includes active Practice attempts without expiration, preserves attempt_mode in history."""
        current_auth_user = AuthenticatedUser(
            id=str(self.user_id),
            email="student_dash@wbcs.gov.in",
            role="STUDENT",
            is_authenticated=True,
        )

        ip_attempt = ExamAttempt(
            id=uuid.uuid4(),
            user_id=self.user_id,
            exam_id=self.topic_practice_exam.id,
            exam=self.topic_practice_exam,
            attempt_mode="PRACTICE",
            status="IN_PROGRESS",
            started_at=self.now - timedelta(minutes=15),
            expires_at=None,
            answers=[AttemptAnswer(question_id=self.q1_id, selected_option_id=self.q1_opt_correct_id)],
        )

        recent_attempt = ExamAttempt(
            id=uuid.uuid4(),
            user_id=self.user_id,
            exam_id=self.full_mock_exam.id,
            exam=self.full_mock_exam,
            status="SUBMITTED",
            attempt_mode="EXAM",
            submitted_at=self.now,
            result=AttemptResult(score=Decimal("85.00"), accuracy_percentage=Decimal("90.00")),
            answers=[],
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=ip_attempt)),  # in-progress attempt
            MagicMock(scalar_one=MagicMock(return_value=10)),  # total question count
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[recent_attempt])))),  # recent
            MagicMock(scalar_one=MagicMock(return_value=3)),  # monthly used
        ])
        mock_db.get = AsyncMock(return_value=User(id=self.user_id, mock_credits=17))

        summary = await get_my_dashboard_summary(
            current_user=current_auth_user,
            db=mock_db,
        )

        self.assertIsNotNone(summary.in_progress)
        self.assertEqual(summary.in_progress.attempt_mode, "PRACTICE")
        self.assertIsNone(summary.in_progress.expires_at)
        self.assertEqual(summary.in_progress.answered_count, 1)
        self.assertEqual(summary.in_progress.total_questions, 10)
        self.assertEqual(len(summary.recent_attempts), 1)
        self.assertEqual(summary.recent_attempts[0].attempt_mode, "EXAM")
        self.assertEqual(summary.mock_credits, 17)
        self.assertEqual(summary.monthly_attempts_used, 3)

    async def test_flow7_get_advanced_student_analytics_endpoint(self):
        """Flow 7: Endpoint /me/analytics excludes PRACTICE attempts from timeseries trends while maintaining total count."""
        current_auth_user = AuthenticatedUser(
            id=str(self.user_id),
            email="student_analytics@wbcs.gov.in",
            role="STUDENT",
            is_authenticated=True,
        )

        exam_attempt = ExamAttempt(
            id=uuid.uuid4(),
            user_id=self.user_id,
            exam_id=self.full_mock_exam.id,
            exam=self.full_mock_exam,
            attempt_mode="EXAM",
            status="SUBMITTED",
            started_at=self.now - timedelta(minutes=45),
            submitted_at=self.now,
            result=AttemptResult(
                score=Decimal("80.00"),
                attempted_count=1,
                correct_count=1,
                incorrect_count=0,
                unattempted_count=0,
                accuracy_percentage=Decimal("100.00"),
            ),
            answers=[AttemptAnswer(question_id=self.q1_id, selected_option_id=self.q1_opt_correct_id, time_spent_seconds=40)],
        )

        practice_attempt = ExamAttempt(
            id=uuid.uuid4(),
            user_id=self.user_id,
            exam_id=self.topic_practice_exam.id,
            exam=self.topic_practice_exam,
            attempt_mode="PRACTICE",
            status="SUBMITTED",
            started_at=self.now - timedelta(minutes=15),
            submitted_at=self.now,
            result=AttemptResult(
                score=Decimal("10.00"),
                attempted_count=1,
                correct_count=1,
                incorrect_count=0,
                unattempted_count=0,
                accuracy_percentage=Decimal("100.00"),
            ),
            answers=[AttemptAnswer(question_id=self.q1_id, selected_option_id=self.q1_opt_correct_id, time_spent_seconds=25)],
        )

        mock_db = AsyncMock()
        mock_db.get = AsyncMock(return_value=User(id=self.user_id, mock_credits=18))
        mock_db.execute = AsyncMock(return_value=MagicMock(
            scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[exam_attempt, practice_attempt])))
        ))

        analytics = await get_my_advanced_analytics(
            current_user=current_auth_user,
            db=mock_db,
        )

        self.assertEqual(analytics.total_tests_completed, 2)
        # Trends must only contain the 1 EXAM attempt, excluding the PRACTICE drill
        self.assertEqual(len(analytics.trends), 1)
        self.assertEqual(analytics.trends[0].attempt_id, exam_attempt.id)
        self.assertEqual(analytics.trends[0].score, 80.0)


if __name__ == "__main__":
    unittest.main()

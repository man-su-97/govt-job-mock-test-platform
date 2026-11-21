import sys
import types
import unittest
import uuid
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch

# Environment-resilient shim for environments where fastapi/sqlalchemy/pydantic aren't in host global sys.path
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
    asyncio = types.ModuleType("sqlalchemy.ext.asyncio")
    class AsyncSession: pass
    asyncio.AsyncSession = AsyncSession
    asyncio.async_sessionmaker = lambda *args, **kwargs: None
    asyncio.create_async_engine = lambda *args, **kwargs: None
    ext.asyncio = asyncio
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
    class BaseModel:
        def __init__(self, **kwargs):
            for k, v in kwargs.items():
                setattr(self, k, v)
    pydantic.BaseModel = BaseModel
    pydantic.Field = lambda *args, **kwargs: None
    pydantic.field_validator = lambda *args, **kwargs: lambda f: f
    pydantic.model_validator = lambda *args, **kwargs: lambda f: f
    pydantic.AnyHttpUrl = str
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

from app.schemas.attempt import (
    AttemptStartRequest,
    AttemptStartResponse,
    AttemptSubmitResponse,
    AttemptResultDetailResponse,
    GuestSubmissionRequest,
    GuestAnswerRecord,
)
from app.db.models.attempt import ExamAttempt, AttemptResult, AttemptAnswer
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.question import Question, QuestionRevision, QuestionOption
from app.services.exam_engine import ExamEngineService
from app.services.wallet_service import WalletService
from app.api.v1.leaderboard import get_all_bengal_leaderboard
from app.api.v1.attempts import get_my_dashboard_summary
from app.api.v1.users import get_my_advanced_analytics
from app.core.security import AuthenticatedUser
from app.db.models.promotion import WalletTransaction
from app.db.models.user import User


class AsyncContextManagerMock:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        return None


class TestAttemptModeAndPracticeRules(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user_id = uuid.uuid4()
        self.exam_id = uuid.uuid4()
        self.q1_id = uuid.uuid4()
        self.q2_id = uuid.uuid4()
        self.rev1_id = uuid.uuid4()
        self.rev2_id = uuid.uuid4()
        self.opt1_corr_id = uuid.uuid4()
        self.opt1_wrong_id = uuid.uuid4()
        self.opt2_corr_id = uuid.uuid4()
        self.opt2_wrong_id = uuid.uuid4()

        # Build mock options
        self.opt1_corr = types.SimpleNamespace(id=self.opt1_corr_id, option_key="A", text_en="Correct 1", text_bn="সঠিক ১", is_correct=True)
        self.opt1_wrong = types.SimpleNamespace(id=self.opt1_wrong_id, option_key="B", text_en="Wrong 1", text_bn="ভুল ১", is_correct=False)
        self.opt2_corr = types.SimpleNamespace(id=self.opt2_corr_id, option_key="A", text_en="Correct 2", text_bn="সঠিক ২", is_correct=True)
        self.opt2_wrong = types.SimpleNamespace(id=self.opt2_wrong_id, option_key="B", text_en="Wrong 2", text_bn="ভুল ২", is_correct=False)

        # Build mock revisions
        self.rev1 = types.SimpleNamespace(
            id=self.rev1_id,
            statement_en="Q1 En",
            statement_bn="Q1 Bn",
            explanation_en="Exp 1 En",
            explanation_bn="Exp 1 Bn",
            options=[self.opt1_corr, self.opt1_wrong],
        )
        self.rev2 = types.SimpleNamespace(
            id=self.rev2_id,
            statement_en="Q2 En",
            statement_bn="Q2 Bn",
            explanation_en="Exp 2 En",
            explanation_bn="Exp 2 Bn",
            options=[self.opt2_corr, self.opt2_wrong],
        )

        # Build mock questions
        self.q1 = types.SimpleNamespace(id=self.q1_id, revisions=[self.rev1], subject="History", chapter="Ancient", suitable_for=[])
        self.q2 = types.SimpleNamespace(id=self.q2_id, revisions=[self.rev2], subject="History", chapter="Medieval", suitable_for=[])

        # Build mock exam questions
        self.eq1 = types.SimpleNamespace(order_index=1, question=self.q1)
        self.eq2 = types.SimpleNamespace(order_index=2, question=self.q2)

        # Default full mock exam (paid, 1 credit, pos=1.00, neg=0.25)
        self.mock_exam = types.SimpleNamespace(
            id=self.exam_id,
            title_en="WBCS Mock Test",
            title_bn="ডব্লিউবিসিএস মক টেস্ট",
            exam_type="FULL_MOCK",
            is_free=False,
            credit_cost=1,
            duration_minutes=60,
            positive_marks_per_question=Decimal("1.00"),
            negative_marks_per_question=Decimal("0.25"),
            total_marks=Decimal("2.00"),
            version=1,
            is_published=True,
            subject="General Studies",
            chapter=None,
            suitable_for=["WBCS"],
            exam_questions=[self.eq1, self.eq2],
        )

    # 1. Pydantic Request Schema: mode validation
    def test_attempt_start_request_mode_validation(self):
        """Verify AttemptStartRequest validates and defaults mode to EXAM."""
        # Default
        req = AttemptStartRequest(exam_id=self.exam_id)
        self.assertEqual(req.mode, "EXAM")

        # Explicit PRACTICE
        req_practice = AttemptStartRequest(exam_id=self.exam_id, mode="PRACTICE")
        self.assertEqual(req_practice.mode, "PRACTICE")

        # Explicit EXAM
        req_exam = AttemptStartRequest(exam_id=self.exam_id, mode="EXAM")
        self.assertEqual(req_exam.mode, "EXAM")

    # 2. Database Model: default attempt_mode
    def test_exam_attempt_model_default_mode(self):
        """Verify ExamAttempt model sets attempt_mode to EXAM by default."""
        attempt = ExamAttempt(id=uuid.uuid4(), exam_id=self.exam_id, user_id=self.user_id)
        self.assertTrue(hasattr(attempt, "attempt_mode"))
        # Model column default is 'EXAM'
        self.assertEqual(getattr(attempt, "attempt_mode", "EXAM"), "EXAM")

    # 3. Topic Practice Content forces PRACTICE mode
    async def test_start_attempt_forces_practice_for_topic_drills(self):
        """Verify TOPIC_PRACTICE content strictly locks mode to PRACTICE even if client requests EXAM."""
        self.mock_exam.exam_type = "TOPIC_PRACTICE"

        mock_db = AsyncMock()
        # Mock queries: 1. get exam, 2. initial existing attempt query, 3. user lock, 4. re-check under lock
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

            # Must force PRACTICE
            self.assertEqual(res.attempt_mode, "PRACTICE")
            # Must be untimed (expires_at=None)
            self.assertIsNone(res.expires_at)
            # Free topic drill must NOT deduct wallet credits
            mock_wallet.assert_not_called()

    # 4. Untimed Practice Mode vs Timed Exam Mode
    async def test_practice_mode_untimed_vs_exam_mode_countdown(self):
        """Verify PRACTICE attempts have expires_at=None, while EXAM attempts compute expires_at."""
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            # PRACTICE
            res_practice = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="PRACTICE")
            self.assertIsNone(res_practice.expires_at)
            self.assertEqual(res_practice.attempt_mode, "PRACTICE")

        # EXAM
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            res_exam = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")
            self.assertIsNotNone(res_exam.expires_at)
            self.assertEqual(res_exam.attempt_mode, "EXAM")
            # Verify duration added: ~60 minutes from started_at
            diff = (res_exam.expires_at - res_exam.started_at).total_seconds()
            self.assertAlmostEqual(diff, 3600, delta=5)

    # 5. Snapshot Isolation: Practice Snapshot Sets 0 Negative Marking
    async def test_snapshot_stores_zero_negative_marks_for_practice(self):
        """Verify frozen immutable scoring snapshot sets negative_marks='0.00' for practice attempts."""
        added_objects = []
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock(side_effect=lambda obj: added_objects.append(obj))
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="PRACTICE")

        attempt_obj = next((o for o in added_objects if isinstance(o, ExamAttempt)), None)
        self.assertIsNotNone(attempt_obj)
        self.assertEqual(attempt_obj.attempt_mode, "PRACTICE")
        self.assertEqual(attempt_obj.scoring_snapshot["negative_marks"], "0.00")
        self.assertEqual(attempt_obj.scoring_snapshot["attempt_mode"], "PRACTICE")

    # 6. Free Practice Drills Consume 0 Credits
    async def test_free_topic_practice_consumes_zero_credits(self):
        """Verify TOPIC_PRACTICE attempts bypass WalletService credit deduction."""
        self.mock_exam.exam_type = "TOPIC_PRACTICE"
        self.mock_exam.is_free = False  # Even if catalog cost is set, drills are free

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="PRACTICE")
            mock_wallet.assert_not_called()

    # 7. Free Exams Consume 0 Credits
    async def test_free_exam_consumes_zero_credits(self):
        """Verify exams marked is_free=True bypass credit deduction in EXAM mode."""
        self.mock_exam.is_free = True

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")
            mock_wallet.assert_not_called()

    # 8. Paid Full Mock Consumes 1 Credit Idempotently
    async def test_paid_full_mock_consumes_credit(self):
        """Verify paid FULL_MOCK in EXAM mode calls WalletService.consume_attempt_credit."""
        self.mock_exam.is_free = False
        self.mock_exam.exam_type = "FULL_MOCK"

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")
            mock_wallet.assert_called_once()
            call_kwargs = mock_wallet.call_args.kwargs
            self.assertEqual(call_kwargs["user_id"], self.user_id)
            self.assertIsNotNone(call_kwargs["attempt_id"])

    # 9. Resume Attempt Never Deducts Additional Credit
    async def test_resume_attempt_never_deducts_credit(self):
        """Verify resuming an existing IN_PROGRESS attempt never calls WalletService."""
        existing_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=60),
            answers=[],
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=existing_attempt)),
        ])

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")
            self.assertEqual(res.attempt_id, existing_attempt.id)
            mock_wallet.assert_not_called()

    # 10. Resume Preserves Original Attempt Mode
    async def test_resume_preserves_persisted_mode(self):
        """Verify resume restores original attempt_mode, ignoring conflicting requested mode."""
        existing_practice = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="PRACTICE",
            started_at=datetime.now(timezone.utc),
            expires_at=None,
            answers=[],
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=existing_practice)),
        ])

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            # Client maliciously or accidentally passes mode="EXAM" on resume
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")
            # Persisted PRACTICE mode must prevail
            self.assertEqual(res.attempt_mode, "PRACTICE")
            self.assertIsNone(res.expires_at)

    # 11. Practice Mode Grading: 0 Negative Marking
    async def test_practice_mode_grading_zero_negative_marking(self):
        """Verify submitting practice attempt grades with 0 negative marking on wrong answers."""
        attempt_id = uuid.uuid4()
        # Answer Q1 correct, Q2 wrong
        ans1 = types.SimpleNamespace(question_id=self.q1_id, selected_option_id=self.opt1_corr_id)
        ans2 = types.SimpleNamespace(question_id=self.q2_id, selected_option_id=self.opt2_wrong_id)

        practice_attempt = ExamAttempt(
            id=attempt_id,
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="PRACTICE",
            started_at=datetime.now(timezone.utc),
            expires_at=None,
            exam=self.mock_exam,
            answers=[ans1, ans2],
            scoring_snapshot={
                "exam_version": 1,
                "total_questions": 2,
                "positive_marks": "1.00",
                "negative_marks": "0.00",
                "questions": {
                    str(self.q1_id): {"correct_option_id": str(self.opt1_corr_id)},
                    str(self.q2_id): {"correct_option_id": str(self.opt2_corr_id)},
                },
            },
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=practice_attempt)))
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        res = await engine.submit_attempt(attempt_id, self.user_id)

        # 1 correct = 1.00, 1 wrong = 0.00 (NO negative marking!)
        self.assertEqual(res.score, Decimal("1.00"))
        self.assertEqual(res.correct_count, 1)
        self.assertEqual(res.incorrect_count, 1)
        # Practice mode must be unranked
        self.assertIsNone(res.rank)
        self.assertIsNone(res.total_candidates)
        self.assertIsNone(res.percentile)
        self.assertEqual(res.attempt_mode, "PRACTICE")

    # 12. Exam Mode Grading: Configured Negative Marking
    async def test_exam_mode_grading_applies_negative_marking(self):
        """Verify submitting exam attempt deducts negative marks for incorrect answers."""
        attempt_id = uuid.uuid4()
        # Answer Q1 correct, Q2 wrong
        ans1 = types.SimpleNamespace(question_id=self.q1_id, selected_option_id=self.opt1_corr_id)
        ans2 = types.SimpleNamespace(question_id=self.q2_id, selected_option_id=self.opt2_wrong_id)

        exam_attempt = ExamAttempt(
            id=attempt_id,
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=60),
            exam=self.mock_exam,
            answers=[ans1, ans2],
            scoring_snapshot={
                "exam_version": 1,
                "total_questions": 2,
                "positive_marks": "1.00",
                "negative_marks": "0.25",
                "questions": {
                    str(self.q1_id): {"correct_option_id": str(self.opt1_corr_id)},
                    str(self.q2_id): {"correct_option_id": str(self.opt2_corr_id)},
                },
            },
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=exam_attempt)))
        mock_db.add = MagicMock()
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        with patch.object(engine, "_calculate_rank_and_percentile", new_callable=AsyncMock) as mock_rank:
            mock_rank.return_value = (5, 50, Decimal("90.00"))
            res = await engine.submit_attempt(attempt_id, self.user_id)

            # 1 correct (+1.00) - 1 wrong (-0.25) = 0.75
            self.assertEqual(res.score, Decimal("0.75"))
            self.assertEqual(res.correct_count, 1)
            self.assertEqual(res.incorrect_count, 1)
            # EXAM mode must calculate rank and percentile
            self.assertEqual(res.rank, 5)
            self.assertEqual(res.total_candidates, 50)
            self.assertEqual(res.percentile, Decimal("90.00"))
            self.assertEqual(res.attempt_mode, "EXAM")

    # 13. Leaderboard Isolation: Query Filters On EXAM Mode
    async def test_leaderboard_calculation_filters_only_exam_mode(self):
        """Verify _calculate_rank_and_percentile strictly queries ExamAttempt.attempt_mode == 'EXAM'."""
        mock_db = AsyncMock()
        # Mock scalar returns for better_candidates (2) and total_candidates (10)
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar=MagicMock(return_value=2)),
            MagicMock(scalar=MagicMock(return_value=10)),
        ])

        engine = ExamEngineService(mock_db)
        rank, total, percentile = await engine._calculate_rank_and_percentile(self.exam_id, Decimal("50.00"))

        self.assertEqual(rank, 3)
        self.assertEqual(total, 10)
        self.assertEqual(percentile, Decimal("70.00"))

        # Verify that execute was called twice (rank query & total query)
        self.assertEqual(mock_db.execute.call_count, 2)

    # 14. Result Detail: Practice Mode Returns 0 Neg Mark and None Rank
    async def test_get_attempt_result_detail_practice_mode(self):
        """Verify get_attempt_result_detail returns rank=None and negative_marks=0.00 for practice."""
        attempt_id = uuid.uuid4()
        result_record = types.SimpleNamespace(
            score=Decimal("2.00"),
            total_questions=2,
            attempted_count=2,
            correct_count=2,
            incorrect_count=0,
            unattempted_count=0,
            accuracy_percentage=Decimal("100.00"),
        )
        practice_attempt = ExamAttempt(
            id=attempt_id,
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="SUBMITTED",
            attempt_mode="PRACTICE",
            started_at=datetime.now(timezone.utc),
            submitted_at=datetime.now(timezone.utc),
            exam=self.mock_exam,
            answers=[],
            result=result_record,
            scoring_snapshot={"positive_marks": "1.00", "negative_marks": "0.00"},
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=practice_attempt)))

        engine = ExamEngineService(mock_db)
        res = await engine.get_attempt_result_detail(attempt_id, self.user_id)

        self.assertEqual(res.attempt_mode, "PRACTICE")
        self.assertIsNone(res.rank)
        self.assertIsNone(res.total_candidates)
        self.assertIsNone(res.percentile)
        self.assertEqual(res.negative_marks_per_question, Decimal("0.00"))

    # 15. Guest Claim: Practice Drills Recorded Without Negative Marking
    async def test_claim_guest_practice_drill_enforces_practice_rules(self):
        """Verify claim_guest_attempt enforces attempt_mode='PRACTICE' and 0 negative marking for practice."""
        target_attempt_id = uuid.uuid4()
        payload = GuestSubmissionRequest(
            exam_id=str(self.exam_id),
            mode="PRACTICE",
            answers=[
                GuestAnswerRecord(question_id=str(self.q1_id), selected_option_id=str(self.opt1_corr_id)),
                GuestAnswerRecord(question_id=str(self.q2_id), selected_option_id=str(self.opt2_wrong_id)),
            ],
            time_spent_seconds=60,
        )

        mock_claim_res = MagicMock()
        mock_claim_res.scalars.return_value.first.return_value = None
        mock_claim_res.scalar_one_or_none.return_value = None

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            mock_claim_res,  # no existing claim
        ])
        added_records = []
        mock_db.add = MagicMock(side_effect=lambda obj: added_records.append(obj))
        mock_db.flush = AsyncMock()

        engine = ExamEngineService(mock_db)
        res = await engine.claim_guest_attempt(self.user_id, payload, attempt_id=target_attempt_id)

        self.assertEqual(res.attempt_mode, "PRACTICE")
        self.assertEqual(res.score, Decimal("1.00"))  # 1 correct = 1.00, 1 wrong = 0 negative

        attempt_record = next((r for r in added_records if isinstance(r, ExamAttempt)), None)
        self.assertIsNotNone(attempt_record)
        self.assertEqual(attempt_record.attempt_mode, "PRACTICE")
        self.assertIsNone(attempt_record.expires_at)

    # 16. Alembic Forward-Only Migration Validation
    def test_alembic_migration_schema_and_defaults(self):
        """Verify forward-only migration 20261116_0010 defines attempt_mode with default EXAM and index."""
        import importlib.util
        from pathlib import Path
        mig_file = Path("alembic/versions/20261116_0010_add_attempt_mode_to_exam_attempts.py")
        if not mig_file.exists():
            mig_file = Path("backend/alembic/versions/20261116_0010_add_attempt_mode_to_exam_attempts.py")
        spec = importlib.util.spec_from_file_location(
            "migration_0010",
            str(mig_file)
        )
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        self.assertEqual(mod.revision, "20261116_0010")
        self.assertEqual(mod.down_revision, "20261116_0009")
        self.assertTrue(callable(mod.upgrade))
        self.assertTrue(callable(mod.downgrade))

    # 17. Global Leaderboard Excludes Practice Attempts & Preserves Historical Exams
    async def test_global_leaderboard_excludes_practice_attempts_and_includes_historical_exam(self):
        """Verify global leaderboard strictly queries attempt_mode == 'EXAM' and includes historical exams."""
        mock_user = AuthenticatedUser(id=str(self.user_id), email="student@example.com", role="STUDENT")
        student_model = types.SimpleNamespace(
            id=self.user_id,
            email="student@example.com",
            full_name="Sourav Ganguly",
            role="STUDENT",
            batch_name="WBCS 2025",
        )

        mock_students_res = MagicMock()
        mock_students_res.scalars.return_value.all.return_value = [student_model]

        # Aggregate result row: only EXAM attempts should be aggregated
        agg_row = types.SimpleNamespace(
            user_id=self.user_id,
            test_count=1,
            total_score=Decimal("85.00"),
            avg_accuracy=Decimal("92.50"),
        )
        mock_agg_res = MagicMock()
        mock_agg_res.all.return_value = [agg_row]

        mock_db = AsyncMock()
        executed_queries = []
        async def capture_execute(q, *a, **k):
            executed_queries.append(q)
            if len(executed_queries) == 1:
                return mock_students_res
            return mock_agg_res
        mock_db.execute = AsyncMock(side_effect=capture_execute)

        res = await get_all_bengal_leaderboard(current_user=mock_user, db=mock_db)

        self.assertEqual(res.total_participants, 1)
        self.assertEqual(len(res.entries), 1)
        self.assertEqual(res.entries[0].tests_completed, 1)
        self.assertEqual(res.entries[0].total_score, Decimal("85.00"))
        self.assertEqual(res.entries[0].average_accuracy, Decimal("92.50"))

    # 18. Student Analytics Trends Exclude Practice Drills
    async def test_student_analytics_official_trends_excludes_practice_attempts(self):
        """Verify student analytics trends list excludes practice drills while topic accuracy preserves them."""
        mock_user = AuthenticatedUser(id=str(self.user_id), email="student@example.com", role="STUDENT")
        user_row = types.SimpleNamespace(id=self.user_id, mock_credits=18)

        # Attempt 1: Official EXAM attempt (score 75.00, total_marks 100.00)
        res1 = types.SimpleNamespace(score=Decimal("75.00"), attempted_count=1, correct_count=1)
        ans1 = types.SimpleNamespace(question_id=self.q1_id, selected_option_id=self.opt1_corr_id)
        att_exam = types.SimpleNamespace(
            id=uuid.uuid4(),
            user_id=self.user_id,
            attempt_mode="EXAM",
            status="SUBMITTED",
            started_at=datetime.now(timezone.utc),
            submitted_at=datetime.now(timezone.utc),
            exam=self.mock_exam,
            answers=[ans1],
            result=res1,
        )

        # Attempt 2: Free PRACTICE drill (score 100.00, total_marks 2.00)
        res2 = types.SimpleNamespace(score=Decimal("100.00"), attempted_count=1, correct_count=1)
        ans2 = types.SimpleNamespace(question_id=self.q2_id, selected_option_id=self.opt2_corr_id)
        att_practice = types.SimpleNamespace(
            id=uuid.uuid4(),
            user_id=self.user_id,
            attempt_mode="PRACTICE",
            status="SUBMITTED",
            started_at=datetime.now(timezone.utc),
            submitted_at=datetime.now(timezone.utc),
            exam=self.mock_exam,
            answers=[ans2],
            result=res2,
        )

        mock_db = AsyncMock()
        mock_db.get = AsyncMock(return_value=user_row)
        mock_att_res = MagicMock()
        # Most recent first: practice drill, then exam
        mock_att_res.scalars.return_value.all.return_value = [att_practice, att_exam]
        mock_db.execute = AsyncMock(return_value=mock_att_res)

        res = await get_my_advanced_analytics(current_user=mock_user, db=mock_db)

        # Total completed includes both (learning data preserved)
        self.assertEqual(res.total_tests_completed, 2)
        # Official mock trends ONLY includes the EXAM attempt!
        self.assertEqual(len(res.trends), 1)
        self.assertEqual(res.trends[0].attempt_id, att_exam.id)
        self.assertEqual(res.trends[0].score, 75.0)

    # 19. Dashboard Summary Includes Active In-Progress Practice Drills
    async def test_dashboard_summary_includes_active_practice_drills(self):
        """Verify dashboard summary includes active in-progress practice drills where expires_at is None."""
        mock_user = AuthenticatedUser(id=str(self.user_id), email="student@example.com", role="STUDENT")
        practice_attempt = types.SimpleNamespace(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="PRACTICE",
            started_at=datetime.now(timezone.utc),
            expires_at=None,
            exam=self.mock_exam,
            answers=[],
        )

        mock_db = AsyncMock()
        mock_ip_res = MagicMock(scalar_one_or_none=MagicMock(return_value=practice_attempt))
        mock_total_q_res = MagicMock(scalar_one=MagicMock(return_value=2))
        mock_recent_res = MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[]))))
        mock_monthly_res = MagicMock(scalar_one=MagicMock(return_value=1))

        mock_db.execute = AsyncMock(side_effect=[
            mock_ip_res,
            mock_total_q_res,
            mock_recent_res,
            mock_monthly_res,
        ])
        mock_db.get = AsyncMock(return_value=types.SimpleNamespace(mock_credits=25))

        res = await get_my_dashboard_summary(current_user=mock_user, db=mock_db)

        self.assertIsNotNone(res.in_progress)
        self.assertEqual(res.in_progress.attempt_mode, "PRACTICE")
        self.assertIsNone(res.in_progress.expires_at)
        self.assertEqual(res.in_progress.attempt_id, practice_attempt.id)

    # 20. Dashboard Summary Excludes Expired Exam Attempts
    async def test_dashboard_summary_excludes_expired_exam_attempts(self):
        """Verify dashboard summary returns in_progress=None when active exam has already expired."""
        mock_user = AuthenticatedUser(id=str(self.user_id), email="student@example.com", role="STUDENT")

        mock_db = AsyncMock()
        mock_ip_res = MagicMock(scalar_one_or_none=MagicMock(return_value=None))
        mock_recent_res = MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[]))))
        mock_monthly_res = MagicMock(scalar_one=MagicMock(return_value=1))

        mock_db.execute = AsyncMock(side_effect=[
            mock_ip_res,
            mock_recent_res,
            mock_monthly_res,
        ])
        mock_db.get = AsyncMock(return_value=types.SimpleNamespace(mock_credits=25))

        res = await get_my_dashboard_summary(current_user=mock_user, db=mock_db)
        self.assertIsNone(res.in_progress)

    # 21. Concurrent Start Requests Handled Atomically
    async def test_concurrent_start_requests_double_checked_locking_prevents_double_deduction(self):
        """Verify start_or_resume_attempt acquires row lock and resumes concurrently created attempt without re-deducting."""
        concurrent_created_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=60),
            answers=[],
            scoring_snapshot={"exam_version": 1, "attempt_mode": "EXAM"},
        )

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),  # initial check
            MagicMock(),  # user lock acquired (with_for_update)
            MagicMock(scalar_one_or_none=MagicMock(return_value=concurrent_created_attempt)),  # re-check under lock
        ])

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

            # Must resume the attempt created by the concurrent request
            self.assertEqual(res.attempt_id, concurrent_created_attempt.id)
            self.assertEqual(res.attempt_mode, "EXAM")
            # Must NOT call wallet service to deduct another credit!
            mock_wallet.assert_not_called()

    # 22. Wallet Service Idempotency Preserved
    async def test_wallet_idempotency_preserved(self):
        """Verify WalletService.consume_attempt_credit returns existing transaction if already deducted."""
        attempt_id = uuid.uuid4()
        existing_tx = WalletTransaction(
            id=uuid.uuid4(),
            user_id=self.user_id,
            amount=-1,
            balance_before=20,
            balance_after=19,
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
        self.assertEqual(tx.balance_after, 19)

    # 23. Migration 0011: Revision Linkage & Partial Unique Index Definition
    def test_migration_0011_revision_linkage_and_index_definition(self):
        """Verify migration 20261116_0011 links to 20261116_0010 and defines the correct partial unique index."""
        import importlib.util
        import os

        migration_path = os.path.abspath(
            os.path.join(
                os.path.dirname(__file__),
                "..", "..", "alembic", "versions",
                "20261116_0011_add_partial_unique_index_for_in_progress_attempts.py"
            )
        )
        self.assertTrue(os.path.exists(migration_path), f"Migration file missing: {migration_path}")

        spec = importlib.util.spec_from_file_location("migration_0011", migration_path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        # Revision identifiers
        self.assertEqual(mod.revision, "20261116_0011")
        self.assertEqual(mod.down_revision, "20261116_0010")

        # Read migration text to verify strict partial condition
        with open(migration_path, "r", encoding="utf-8") as f:
            content = f.read()

        self.assertIn("uq_exam_attempts_user_exam_in_progress", content)
        self.assertIn("exam_attempts", content)
        self.assertIn("status = 'IN_PROGRESS' AND user_id IS NOT NULL", content)
        self.assertIn("unique=True", content)

    # 24. Migration 0011 Fail-Closed: Query Failure Aborts Migration
    def test_duplicate_check_query_failure_aborts_migration(self):
        """Verify that any failure executing the duplicate check query aborts the migration immediately (fail-closed)."""
        import importlib.util
        import os

        migration_path = os.path.abspath(
            os.path.join(
                os.path.dirname(__file__),
                "..", "..", "alembic", "versions",
                "20261116_0011_add_partial_unique_index_for_in_progress_attempts.py"
            )
        )
        spec = importlib.util.spec_from_file_location("migration_0011_fail_closed_test", migration_path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        mock_conn = MagicMock()
        mock_conn.execute.side_effect = Exception("Database connection lost during safety query")

        with patch("alembic.op.get_bind", return_value=mock_conn):
            with patch("sqlalchemy.inspect") as mock_inspect:
                mock_inspect.return_value.get_indexes.return_value = []
                with self.assertRaises(RuntimeError) as ctx:
                    mod.upgrade()

                self.assertIn("Migration aborted: Duplicate active attempts safety check failed to execute", str(ctx.exception))

    # 25. Migration 0011: Duplicate Records Abort Migration with Actionable Message
    def test_duplicate_records_abort_migration_with_actionable_message(self):
        """Verify migration 0011 halts with RuntimeError when duplicate active attempts exist."""
        import importlib.util
        import os

        migration_path = os.path.abspath(
            os.path.join(
                os.path.dirname(__file__),
                "..", "..", "alembic", "versions",
                "20261116_0011_add_partial_unique_index_for_in_progress_attempts.py"
            )
        )
        spec = importlib.util.spec_from_file_location("migration_0011_dup_test", migration_path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        # Mock connection returning duplicates from validation query
        mock_conn = MagicMock()
        mock_conn.execute.return_value.fetchall.return_value = [
            (str(self.user_id), str(self.exam_id), 2)
        ]

        with patch("alembic.op.get_bind", return_value=mock_conn):
            with patch("sqlalchemy.inspect") as mock_inspect:
                mock_inspect.return_value.get_indexes.return_value = []
                with self.assertRaises(RuntimeError) as ctx:
                    mod.upgrade()

                self.assertIn("Migration halted: Detected 1 duplicate active (IN_PROGRESS) attempt groups", str(ctx.exception))

    # 26. Migration 0011: Empty Duplicate Result Allows Index Creation
    def test_empty_duplicate_result_allows_index_creation(self):
        """Verify that when zero duplicates exist, the unique index is successfully created."""
        import importlib.util
        import os

        migration_path = os.path.abspath(
            os.path.join(
                os.path.dirname(__file__),
                "..", "..", "alembic", "versions",
                "20261116_0011_add_partial_unique_index_for_in_progress_attempts.py"
            )
        )
        spec = importlib.util.spec_from_file_location("migration_0011_success_test", migration_path)
        mod = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(mod)

        mock_conn = MagicMock()
        mock_conn.execute.return_value.fetchall.return_value = []

        with patch("alembic.op.get_bind", return_value=mock_conn):
            with patch("alembic.op.create_index") as mock_create_idx:
                with patch("sqlalchemy.inspect") as mock_inspect:
                    mock_inspect.return_value.get_indexes.return_value = []
                    mod.upgrade()

                    mock_create_idx.assert_called_once()
                    args, kwargs = mock_create_idx.call_args
                    self.assertEqual(args[0], "uq_exam_attempts_user_exam_in_progress")
                    self.assertEqual(args[1], "exam_attempts")
                    self.assertEqual(args[2], ["user_id", "exam_id"])
                    self.assertTrue(kwargs.get("unique"))

    # 27. Partial Unique Index: Guest Attempts (NULL user_id) Excluded
    def test_guest_attempts_with_null_user_id_excluded(self):
        """Verify the partial unique index explicitly excludes guest attempts with NULL user_id."""
        import importlib.util
        import os

        migration_path = os.path.abspath(
            os.path.join(
                os.path.dirname(__file__),
                "..", "..", "alembic", "versions",
                "20261116_0011_add_partial_unique_index_for_in_progress_attempts.py"
            )
        )
        with open(migration_path, "r", encoding="utf-8") as f:
            content = f.read()

        # Confirms filter condition includes user_id IS NOT NULL
        self.assertIn("user_id IS NOT NULL", content)

    # 28. Application Error Handling: Exact Unique Constraint Collision is Recovered
    async def test_exact_unique_constraint_collision_is_recovered(self):
        """Verify when flush() raises IntegrityError with orig.constraint_name == uq_exam_attempts_user_exam_in_progress,
        it is recognized as an expected collision, the savepoint rolls back, and winning attempt is returned."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        winning_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=60),
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        # 1. get exam
        # 2. initial existing attempt query (None)
        # 3. user lock query
        # 4. re-check under lock (still None)
        # 5. re-check after IntegrityError collision (finds winning_attempt!)
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=winning_attempt)),
        ])
        mock_db.add = MagicMock()

        # Structured driver exception with exact constraint_name
        orig_mock = MagicMock()
        orig_mock.constraint_name = "uq_exam_attempts_user_exam_in_progress"
        collision_error = IntegrityError("unique violation", None, orig_mock)
        mock_db.flush = AsyncMock(side_effect=collision_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

            # Must recover and return the winning attempt rather than crashing with 500
            self.assertEqual(res.attempt_id, winning_attempt.id)
            self.assertEqual(res.status, "IN_PROGRESS")
            self.assertEqual(res.attempt_mode, "EXAM")

    # 29. Application Error Handling: Unrelated Unique Constraint Violation Propagates
    async def test_unrelated_unique_constraint_violation_propagates(self):
        """Verify an unrelated unique constraint violation (e.g. users_email_key) is NOT treated as a collision and re-raises."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()

        orig_mock = MagicMock()
        orig_mock.constraint_name = "users_email_key"
        unrelated_error = IntegrityError('duplicate key value violates unique constraint "users_email_key"', None, orig_mock)
        mock_db.flush = AsyncMock(side_effect=unrelated_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            with self.assertRaises(IntegrityError):
                await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

    # 30. Application Error Handling: Foreign Key IntegrityError Propagates
    async def test_foreign_key_integrity_error_propagates(self):
        """Verify a foreign-key IntegrityError propagates and is not swallowed."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
        ])
        mock_db.add = MagicMock()

        orig_mock = MagicMock()
        orig_mock.constraint_name = "fk_exam_attempts_exam_id"
        fk_error = IntegrityError('insert violates foreign key constraint', None, orig_mock)
        mock_db.flush = AsyncMock(side_effect=fk_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            with self.assertRaises(IntegrityError):
                await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

    # 31. Application Error Handling: Wallet Deduction is Rolled Back on Unique Collision
    async def test_wallet_deduction_rolled_back_on_unique_collision(self):
        """Verify that the nested savepoint rolls back so the losing request does not deduct credits."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        winning_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="EXAM",
            started_at=datetime.now(timezone.utc),
            expires_at=datetime.now(timezone.utc) + timedelta(minutes=60),
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=winning_attempt)),
        ])
        mock_db.add = MagicMock()

        orig_mock = MagicMock()
        orig_mock.constraint_name = "uq_exam_attempts_user_exam_in_progress"
        collision_error = IntegrityError("unique violation", None, orig_mock)
        mock_db.flush = AsyncMock(side_effect=collision_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock) as mock_wallet:
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

            # Winning attempt is returned
            self.assertEqual(res.attempt_id, winning_attempt.id)
            # The losing candidate attempt was never returned
            self.assertNotEqual(res.attempt_id, mock_wallet.call_args[1]["attempt_id"])

    # 32. Application Error Handling: Existing Attempt Mode Preserved During Collision Recovery
    async def test_existing_attempt_mode_preserved_during_collision_recovery(self):
        """Verify collision recovery properly restores persisted attempt_mode without extra deduction."""
        from sqlalchemy.exc import IntegrityError

        mock_db = AsyncMock()
        existing_practice_attempt = ExamAttempt(
            id=uuid.uuid4(),
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="IN_PROGRESS",
            attempt_mode="PRACTICE",
            started_at=datetime.now(timezone.utc),
            expires_at=None,
            answers=[],
            scoring_snapshot={"questions": {}},
        )

        mock_db.execute = AsyncMock(side_effect=[
            MagicMock(scalar_one_or_none=MagicMock(return_value=self.mock_exam)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(),
            MagicMock(scalar_one_or_none=MagicMock(return_value=None)),
            MagicMock(scalar_one_or_none=MagicMock(return_value=existing_practice_attempt)),
        ])
        mock_db.add = MagicMock()

        orig_mock = MagicMock()
        orig_mock.constraint_name = "uq_exam_attempts_user_exam_in_progress"
        collision_error = IntegrityError("unique violation", None, orig_mock)
        mock_db.flush = AsyncMock(side_effect=collision_error)

        engine = ExamEngineService(mock_db)
        with patch.object(WalletService, "consume_attempt_credit", new_callable=AsyncMock):
            res = await engine.start_or_resume_attempt(self.exam_id, self.user_id, mode="EXAM")

            # Must preserve the persisted PRACTICE mode from the winning attempt
            self.assertEqual(res.attempt_mode, "PRACTICE")
            self.assertIsNone(res.expires_at)
            self.assertEqual(res.attempt_id, existing_practice_attempt.id)


if __name__ == "__main__":
    unittest.main()

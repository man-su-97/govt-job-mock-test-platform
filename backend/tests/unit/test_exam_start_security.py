import uuid
from datetime import datetime, timezone
from decimal import Decimal
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.security import AuthenticatedUser, create_access_token
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.question import Question, QuestionOption, QuestionRevision
from app.db.session import get_db
from app.main import app


def _build_sample_exam(exam_type: str = "FULL_MOCK") -> Exam:
    exam_id = uuid.uuid4()
    q_id = uuid.uuid4()
    rev_id = uuid.uuid4()
    opt_a = QuestionOption(
        id=uuid.uuid4(),
        revision_id=rev_id,
        option_key="A",
        text_en="Kolkata",
        text_bn="কলকাতা",
        is_correct=True,
    )
    opt_b = QuestionOption(
        id=uuid.uuid4(),
        revision_id=rev_id,
        option_key="B",
        text_en="Howrah",
        text_bn="হাওড়া",
        is_correct=False,
    )
    rev = QuestionRevision(
        id=rev_id,
        question_id=q_id,
        revision_number=1,
        statement_en="Capital of West Bengal?",
        statement_bn="পশ্চিমবঙ্গের রাজধানী কোনটি?",
        explanation_en="Kolkata is the capital.",
        explanation_bn="কলকাতা রাজধানী।",
        options=[opt_a, opt_b],
    )
    question = Question(
        id=q_id,
        topic_id=uuid.uuid4(),
        difficulty="EASY",
        status="PUBLISHED",
        current_revision_id=rev_id,
        revisions=[rev],
    )
    eq = ExamQuestion(
        id=uuid.uuid4(),
        exam_id=exam_id,
        question_id=q_id,
        order_index=1,
    )
    eq.question = question

    return Exam(
        id=exam_id,
        slug=f"test-exam-{exam_id.hex[:6]}",
        title_en="WBCS Prelims Security Test",
        title_bn="ডাব্লিউবিসিএস প্রিলিমস",
        exam_type=exam_type,
        duration_minutes=60,
        total_marks=Decimal("100.00"),
        positive_marks_per_question=Decimal("1.00"),
        negative_marks_per_question=Decimal("0.33"),
        pass_percentage=Decimal("40.00"),
        is_published=True,
        is_free=True,
        version=1,
        exam_questions=[eq],
    )


class _NestedTx:
    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc, tb):
        return False


def _make_attempt_start_db(exam: Exam):
    exam_res = MagicMock()
    exam_res.scalar_one_or_none.return_value = exam

    no_attempt_res = MagicMock()
    no_attempt_res.scalar_one_or_none.return_value = None

    user_lock_res = MagicMock()

    no_attempt_under_lock_res = MagicMock()
    no_attempt_under_lock_res.scalar_one_or_none.return_value = None

    db = AsyncMock()
    db.add = MagicMock()
    db.begin_nested = MagicMock(return_value=_NestedTx())
    db.execute = AsyncMock(
        side_effect=[
            exam_res,
            no_attempt_res,
            user_lock_res,
            no_attempt_under_lock_res,
        ]
    )

    async def _refresh(obj, attrs=None):
        if hasattr(obj, "answers") and not obj.answers:
            obj.answers = []

    db.refresh = AsyncMock(side_effect=_refresh)

    async def _override_get_db():
        yield db

    return _override_get_db


@pytest.mark.asyncio
async def test_attempts_start_exam_mode_strips_is_correct():
    exam = _build_sample_exam(exam_type="FULL_MOCK")
    user_id = str(uuid.uuid4())
    token = create_access_token(user_id, "student@example.com", "STUDENT")
    app.dependency_overrides[get_db] = _make_attempt_start_db(exam)

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            res = await client.post(
                "/api/v1/attempts/start",
                json={"exam_id": str(exam.id), "mode": "EXAM"},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert res.status_code == 200
            data = res.json()
            assert data["attempt_mode"] == "EXAM"
            assert len(data["questions"]) == 1
            for opt in data["questions"][0]["options"]:
                assert opt["is_correct"] is None
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_attempts_start_practice_mode_includes_is_correct():
    exam = _build_sample_exam(exam_type="FULL_MOCK")
    user_id = str(uuid.uuid4())
    token = create_access_token(user_id, "student@example.com", "STUDENT")
    app.dependency_overrides[get_db] = _make_attempt_start_db(exam)

    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            res = await client.post(
                "/api/v1/attempts/start",
                json={"exam_id": str(exam.id), "mode": "PRACTICE"},
                headers={"Authorization": f"Bearer {token}"},
            )
            assert res.status_code == 200
            data = res.json()
            assert data["attempt_mode"] == "PRACTICE"
            options = data["questions"][0]["options"]
            assert [opt["is_correct"] for opt in options] == [True, False]
    finally:
        app.dependency_overrides.clear()

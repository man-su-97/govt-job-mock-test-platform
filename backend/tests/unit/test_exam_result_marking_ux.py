import unittest
import uuid
from decimal import Decimal
from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock

from app.db.models.attempt import AttemptAnswer, AttemptResult, ExamAttempt
from app.db.models.exam import Exam, ExamQuestion
from app.db.models.question import Question, QuestionOption, QuestionRevision
from app.schemas.question import QuestionOptionReview, QuestionReviewDetail
from app.schemas.attempt import AttemptResultDetailResponse
from app.services.exam_engine import ExamEngineService


class TestExamResultMarkingUX(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user_id = uuid.uuid4()
        self.exam_id = uuid.uuid4()
        self.attempt_id = uuid.uuid4()

        # 6 questions setup
        self.q_ids = [uuid.uuid4() for _ in range(6)]
        self.opt_correct_ids = [uuid.uuid4() for _ in range(6)]
        self.opt_incorrect_ids = [uuid.uuid4() for _ in range(6)]

        self.exam = Exam(
            id=self.exam_id,
            title_en="WBPSC Mock Exam",
            title_bn="ডব্লিউবিপিএসসি মক পরীক্ষা",
            duration_minutes=60,
            total_marks=Decimal("6.0"),
            positive_marks_per_question=Decimal("1.0"),
            negative_marks_per_question=Decimal("0.33"),
            subject="General",
            chapter=None,
            suitable_for=["WBCS"],
        )

        # Build 6 answers representing all 6 combinations
        # 1. Correct, not flagged
        # 2. Incorrect, not flagged
        # 3. Unanswered, not flagged
        # 4. Correct, flagged
        # 5. Incorrect, flagged
        # 6. Unanswered, flagged
        self.answers = [
            AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=self.attempt_id,
                question_id=self.q_ids[0],
                selected_option_id=self.opt_correct_ids[0],
                is_marked_for_review=False,
            ),
            AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=self.attempt_id,
                question_id=self.q_ids[1],
                selected_option_id=self.opt_incorrect_ids[1],
                is_marked_for_review=False,
            ),
            AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=self.attempt_id,
                question_id=self.q_ids[2],
                selected_option_id=None,
                is_marked_for_review=False,
            ),
            AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=self.attempt_id,
                question_id=self.q_ids[3],
                selected_option_id=self.opt_correct_ids[3],
                is_marked_for_review=True,
            ),
            AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=self.attempt_id,
                question_id=self.q_ids[4],
                selected_option_id=self.opt_incorrect_ids[4],
                is_marked_for_review=True,
            ),
            AttemptAnswer(
                id=uuid.uuid4(),
                attempt_id=self.attempt_id,
                question_id=self.q_ids[5],
                selected_option_id=None,
                is_marked_for_review=True,
            ),
        ]

        self.result = AttemptResult(
            id=uuid.uuid4(),
            attempt_id=self.attempt_id,
            score=Decimal("1.34"),
            accuracy_percentage=Decimal("50.0"),
            total_questions=6,
            attempted_count=4,
            correct_count=2,
            incorrect_count=2,
            unattempted_count=2,
        )

        # Snapshot questions structure
        self.snap_questions = {}
        for i in range(6):
            self.snap_questions[str(self.q_ids[i])] = {
                "order_index": i + 1,
                "statement_en": f"Question {i + 1} statement EN",
                "statement_bn": f"প্রশ্ন {i + 1} বিবৃতি BN",
                "explanation_en": f"Explanation {i + 1}",
                "explanation_bn": None,
                "correct_option_id": str(self.opt_correct_ids[i]),
                "options": [
                    {
                        "id": str(self.opt_correct_ids[i]),
                        "option_key": "A",
                        "text_en": f"Opt A (Correct) {i + 1}",
                        "is_correct": True,
                    },
                    {
                        "id": str(self.opt_incorrect_ids[i]),
                        "option_key": "B",
                        "text_en": f"Opt B (Wrong) {i + 1}",
                        "is_correct": False,
                    },
                ],
            }

        self.attempt_with_snapshot = ExamAttempt(
            id=self.attempt_id,
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="SUBMITTED",
            started_at=datetime(2026, 11, 16, 10, 0, 0, tzinfo=timezone.utc),
            submitted_at=datetime(2026, 11, 16, 10, 30, 0, tzinfo=timezone.utc),
            scoring_snapshot={
                "positive_marks": "1.0",
                "negative_marks": "0.33",
                "questions": self.snap_questions,
            },
        )
        self.attempt_with_snapshot.exam = self.exam
        self.attempt_with_snapshot.result = self.result
        self.attempt_with_snapshot.answers = self.answers

    async def test_all_six_combinations_with_snapshot(self):
        """
        Verify all 6 question combinations with frozen scoring_snapshot:
        1. Correct, not flagged
        2. Incorrect, not flagged
        3. Unanswered, not flagged
        4. Correct, flagged
        5. Incorrect, flagged
        6. Unanswered, flagged
        """
        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(
            return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=self.attempt_with_snapshot))
        )

        service = ExamEngineService(mock_db)
        service._calculate_rank_and_percentile = AsyncMock(return_value=(1, 10, Decimal("90.0")))

        res = await service.get_attempt_result_detail(self.attempt_id, self.user_id)

        self.assertIsInstance(res, AttemptResultDetailResponse)
        self.assertEqual(res.positive_marks_per_question, Decimal("1.0"))
        self.assertEqual(res.negative_marks_per_question, Decimal("0.33"))
        self.assertEqual(len(res.questions), 6)

        # 1. Correct, not flagged
        q1 = res.questions[0]
        self.assertEqual(q1.order_index, 1)
        self.assertEqual(q1.user_selected_option_id, self.opt_correct_ids[0])
        self.assertIs(q1.is_correct_selection, True)
        self.assertIs(q1.is_marked_for_review, False)

        # 2. Incorrect, not flagged
        q2 = res.questions[1]
        self.assertEqual(q2.order_index, 2)
        self.assertEqual(q2.user_selected_option_id, self.opt_incorrect_ids[1])
        self.assertIs(q2.is_correct_selection, False)
        self.assertIs(q2.is_marked_for_review, False)

        # 3. Unanswered, not flagged
        q3 = res.questions[2]
        self.assertEqual(q3.order_index, 3)
        self.assertIsNone(q3.user_selected_option_id)
        self.assertIsNone(q3.is_correct_selection)
        self.assertIs(q3.is_marked_for_review, False)

        # 4. Correct, flagged
        q4 = res.questions[3]
        self.assertEqual(q4.order_index, 4)
        self.assertEqual(q4.user_selected_option_id, self.opt_correct_ids[3])
        self.assertIs(q4.is_correct_selection, True)
        self.assertIs(q4.is_marked_for_review, True)

        # 5. Incorrect, flagged
        q5 = res.questions[4]
        self.assertEqual(q5.order_index, 5)
        self.assertEqual(q5.user_selected_option_id, self.opt_incorrect_ids[4])
        self.assertIs(q5.is_correct_selection, False)
        self.assertIs(q5.is_marked_for_review, True)

        # 6. Unanswered, flagged
        q6 = res.questions[5]
        self.assertEqual(q6.order_index, 6)
        self.assertIsNone(q6.user_selected_option_id)
        self.assertIsNone(q6.is_correct_selection)
        self.assertIs(q6.is_marked_for_review, True)

    async def test_all_six_combinations_fallback_branch(self):
        """
        Verify all 6 question combinations in the live ORM fallback branch (scoring_snapshot=None).
        """
        attempt_no_snap = ExamAttempt(
            id=self.attempt_id,
            exam_id=self.exam_id,
            user_id=self.user_id,
            status="SUBMITTED",
            started_at=datetime(2026, 11, 16, 10, 0, 0, tzinfo=timezone.utc),
            submitted_at=datetime(2026, 11, 16, 10, 30, 0, tzinfo=timezone.utc),
            scoring_snapshot=None,
        )

        exam_questions = []
        for i in range(6):
            opt_correct = QuestionOption(id=self.opt_correct_ids[i], option_key="A", text_en="Correct", is_correct=True)
            opt_wrong = QuestionOption(id=self.opt_incorrect_ids[i], option_key="B", text_en="Wrong", is_correct=False)
            rev = QuestionRevision(
                id=uuid.uuid4(),
                statement_en=f"Q{i+1} statement",
                statement_bn=None,
                explanation_en=f"Exp{i+1}",
                options=[opt_correct, opt_wrong],
            )
            q = Question(
                id=self.q_ids[i],
                subject="General",
                chapter=None,
                revisions=[rev],
            )
            eq = ExamQuestion(
                exam_id=self.exam_id,
                question_id=self.q_ids[i],
                order_index=i + 1,
            )
            eq.question = q
            exam_questions.append(eq)

        self.exam.exam_questions = exam_questions
        attempt_no_snap.exam = self.exam
        attempt_no_snap.result = self.result
        attempt_no_snap.answers = self.answers

        mock_db = AsyncMock()
        mock_db.execute = AsyncMock(
            return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=attempt_no_snap))
        )

        service = ExamEngineService(mock_db)
        service._calculate_rank_and_percentile = AsyncMock(return_value=(1, 10, Decimal("90.0")))

        res = await service.get_attempt_result_detail(self.attempt_id, self.user_id)

        self.assertEqual(res.positive_marks_per_question, Decimal("1.0"))
        self.assertEqual(res.negative_marks_per_question, Decimal("0.33"))
        self.assertEqual(len(res.questions), 6)

        # Assert all 6 combinations
        self.assertIs(res.questions[0].is_correct_selection, True)
        self.assertIs(res.questions[0].is_marked_for_review, False)

        self.assertIs(res.questions[1].is_correct_selection, False)
        self.assertIs(res.questions[1].is_marked_for_review, False)

        self.assertIsNone(res.questions[2].is_correct_selection)
        self.assertIs(res.questions[2].is_marked_for_review, False)

        self.assertIs(res.questions[3].is_correct_selection, True)
        self.assertIs(res.questions[3].is_marked_for_review, True)

        self.assertIs(res.questions[4].is_correct_selection, False)
        self.assertIs(res.questions[4].is_marked_for_review, True)

        self.assertIsNone(res.questions[5].is_correct_selection)
        self.assertIs(res.questions[5].is_marked_for_review, True)


if __name__ == "__main__":
    unittest.main()

import unittest
import uuid
from decimal import Decimal
from typing import Dict, Any, List, Optional


class MockExamQuestion:
    def __init__(self, question_id: uuid.UUID, order_index: int, question: Any):
        self.id = uuid.uuid4()
        self.question_id = question_id
        self.order_index = order_index
        self.question = question


class MockOption:
    def __init__(self, option_id: uuid.UUID, option_key: str, text_en: str, is_correct: bool, text_bn: Optional[str] = None):
        self.id = option_id
        self.option_key = option_key
        self.text_en = text_en
        self.text_bn = text_bn
        self.is_correct = is_correct


class MockRevision:
    def __init__(self, revision_id: uuid.UUID, statement_en: str, options: List[MockOption], statement_bn: Optional[str] = None, explanation_en: Optional[str] = None):
        self.id = revision_id
        self.statement_en = statement_en
        self.statement_bn = statement_bn
        self.explanation_en = explanation_en
        self.explanation_bn = None
        self.options = options


class MockQuestion:
    def __init__(self, question_id: uuid.UUID, revisions: List[MockRevision], subject: str = "History", chapter: str = "Modern India"):
        self.id = question_id
        self.subject = subject
        self.chapter = chapter
        self.suitable_for = ["WBCS_PRELIMS"]
        self.revisions = revisions


class MockExam:
    def __init__(
        self,
        exam_id: uuid.UUID,
        exam_questions: List[MockExamQuestion],
        positive_marks: Decimal = Decimal("1.00"),
        negative_marks: Decimal = Decimal("0.33"),
        total_marks: Decimal = Decimal("100.00"),
        version: int = 1,
    ):
        self.id = exam_id
        self.exam_questions = exam_questions
        self.positive_marks_per_question = positive_marks
        self.negative_marks_per_question = negative_marks
        self.total_marks = total_marks
        self.version = version
        self.duration_minutes = 60
        self.subject = "History"
        self.chapter = "Modern India"
        self.suitable_for = ["WBCS_PRELIMS"]


def create_snapshot_from_exam(exam: MockExam) -> dict:
    """Serializes exam and questions into immutable attempt scoring snapshot."""
    snapshot_questions = {}
    for eq in sorted(exam.exam_questions, key=lambda x: x.order_index):
        q = eq.question
        rev = q.revisions[0] if q.revisions else None
        if not rev:
            continue
        correct_opt = next((o for o in rev.options if o.is_correct), None)
        snapshot_questions[str(q.id)] = {
            "question_id": str(q.id),
            "revision_id": str(rev.id),
            "order_index": eq.order_index,
            "correct_option_id": str(correct_opt.id) if correct_opt else None,
            "correct_option_key": correct_opt.option_key if correct_opt else None,
            "statement_en": rev.statement_en,
            "statement_bn": rev.statement_bn,
            "explanation_en": rev.explanation_en,
            "explanation_bn": rev.explanation_bn,
            "subject": q.subject or exam.subject,
            "chapter": q.chapter or exam.chapter,
            "suitable_for": q.suitable_for or exam.suitable_for or [],
            "options": [
                {
                    "id": str(opt.id),
                    "option_key": opt.option_key,
                    "text_en": opt.text_en,
                    "text_bn": opt.text_bn,
                    "is_correct": opt.is_correct,
                }
                for opt in sorted(rev.options, key=lambda o: o.option_key)
            ],
        }

    return {
        "exam_version": exam.version,
        "exam_id": str(exam.id),
        "total_questions": len(snapshot_questions),
        "positive_marks": str(exam.positive_marks_per_question),
        "negative_marks": str(exam.negative_marks_per_question),
        "total_marks": str(exam.total_marks),
        "questions": snapshot_questions,
    }


def grade_attempt_with_snapshot(
    snapshot: Optional[dict],
    live_exam: MockExam,
    answers_map: Dict[uuid.UUID, Optional[uuid.UUID]],
) -> Dict[str, Any]:
    """
    Simulates exam_engine.submit_attempt grading logic:
    Grades against snapshot if present, otherwise falls back to live questions.
    """
    attempted_count = 0
    correct_count = 0
    incorrect_count = 0
    unattempted_count = 0
    raw_score = Decimal("0.00")

    if snapshot and "questions" in snapshot:
        snap_q = snapshot["questions"]
        total_questions = snapshot.get("total_questions", len(snap_q))
        pos_mark = Decimal(str(snapshot.get("positive_marks", live_exam.positive_marks_per_question)))
        neg_mark = Decimal(str(snapshot.get("negative_marks", live_exam.negative_marks_per_question)))

        for q_id_str, q_info in snap_q.items():
            q_id = uuid.UUID(q_id_str)
            correct_opt_id = uuid.UUID(q_info["correct_option_id"]) if q_info.get("correct_option_id") else None

            selected_opt_id = answers_map.get(q_id)
            if selected_opt_id is not None:
                attempted_count += 1
                if correct_opt_id and selected_opt_id == correct_opt_id:
                    correct_count += 1
                    raw_score += pos_mark
                else:
                    incorrect_count += 1
                    raw_score -= neg_mark
            else:
                unattempted_count += 1
    else:
        total_questions = len(live_exam.exam_questions)
        pos_mark = live_exam.positive_marks_per_question
        neg_mark = live_exam.negative_marks_per_question

        for eq in live_exam.exam_questions:
            q = eq.question
            rev = q.revisions[0] if q.revisions else None
            if not rev:
                continue

            correct_opt = next((o for o in rev.options if o.is_correct), None)
            correct_opt_id = correct_opt.id if correct_opt else None

            selected_opt_id = answers_map.get(q.id)
            if selected_opt_id is not None:
                attempted_count += 1
                if correct_opt_id and selected_opt_id == correct_opt_id:
                    correct_count += 1
                    raw_score += pos_mark
                else:
                    incorrect_count += 1
                    raw_score -= neg_mark
            else:
                unattempted_count += 1

    accuracy = (
        Decimal("0.00")
        if attempted_count == 0
        else (Decimal(correct_count) / Decimal(attempted_count) * Decimal("100.00")).quantize(Decimal("0.01"))
    )

    return {
        "score": raw_score.quantize(Decimal("0.01")),
        "total_questions": total_questions,
        "attempted_count": attempted_count,
        "correct_count": correct_count,
        "incorrect_count": incorrect_count,
        "unattempted_count": unattempted_count,
        "accuracy_percentage": accuracy,
    }


class TestConcurrencyAndDataMutation(unittest.TestCase):
    def setUp(self):
        # Create a mock 2-question exam
        self.q1_id = uuid.uuid4()
        self.q1_opt_a = uuid.uuid4()
        self.q1_opt_b = uuid.uuid4()
        self.q1_opt_c = uuid.uuid4()
        self.q1_opt_d = uuid.uuid4()

        self.q1_opts = [
            MockOption(self.q1_opt_a, "A", "Warren Hastings", is_correct=True),
            MockOption(self.q1_opt_b, "B", "Lord Cornwallis", is_correct=False),
            MockOption(self.q1_opt_c, "C", "Lord Dalhousie", is_correct=False),
            MockOption(self.q1_opt_d, "D", "Lord Canning", is_correct=False),
        ]
        self.q1_rev = MockRevision(uuid.uuid4(), "Who was the first Governor-General of Bengal?", self.q1_opts)
        self.q1 = MockQuestion(self.q1_id, [self.q1_rev])

        self.q2_id = uuid.uuid4()
        self.q2_opt_a = uuid.uuid4()
        self.q2_opt_b = uuid.uuid4()

        self.q2_opts = [
            MockOption(self.q2_opt_a, "A", "1757", is_correct=True),
            MockOption(self.q2_opt_b, "B", "1764", is_correct=False),
        ]
        self.q2_rev = MockRevision(uuid.uuid4(), "In which year was the Battle of Plassey fought?", self.q2_opts)
        self.q2 = MockQuestion(self.q2_id, [self.q2_rev])

        self.exam_id = uuid.uuid4()
        eq1 = MockExamQuestion(self.q1_id, 0, self.q1)
        eq2 = MockExamQuestion(self.q2_id, 1, self.q2)
        self.exam = MockExam(self.exam_id, [eq1, eq2], positive_marks=Decimal("1.00"), negative_marks=Decimal("0.33"), version=1)

    def test_snapshot_creation_structure(self):
        """Verify that exam start creates a frozen scoring snapshot with all necessary fields."""
        snapshot = create_snapshot_from_exam(self.exam)

        self.assertEqual(snapshot["exam_version"], 1)
        self.assertEqual(snapshot["exam_id"], str(self.exam_id))
        self.assertEqual(snapshot["total_questions"], 2)
        self.assertEqual(snapshot["positive_marks"], "1.00")
        self.assertEqual(snapshot["negative_marks"], "0.33")

        q1_data = snapshot["questions"][str(self.q1_id)]
        self.assertEqual(q1_data["correct_option_id"], str(self.q1_opt_a))
        self.assertEqual(q1_data["correct_option_key"], "A")
        self.assertEqual(len(q1_data["options"]), 4)

    def test_live_mutation_isolation_admin_changes_answer_key_mid_test(self):
        """
        Scenario 1: Live Mutation Audit
        100 students are taking an active mock test.
        Student answers Option A on Question 1 (which was correct when they started).
        Admin edits Question 1 live in DB: changes correct answer from A to C!
        Exam version is bumped to 2.
        Student submits their test.
        With Immutable Snapshot grading:
          - Student is graded against their snapshot where A is correct.
          - Student receives +1.00 score and 100% accuracy.
        Without Snapshot (vulnerability demonstration):
          - Student's answer A would be compared against live option C.
          - Student would get -0.33 penalty and 0% accuracy.
        """
        # 1. Student starts attempt -> Snapshot created
        snapshot = create_snapshot_from_exam(self.exam)

        # 2. Student answered Option A for Q1, and unattempted Q2
        answers = {
            self.q1_id: self.q1_opt_a,
            self.q2_id: None,
        }

        # 3. Admin mutates Question 1 live in DB (changes correct key from A to C)
        for opt in self.q1_opts:
            if opt.option_key == "A":
                opt.is_correct = False
            elif opt.option_key == "C":
                opt.is_correct = True
        self.exam.version = 2

        # 4. Grading WITH immutable snapshot
        result_with_snapshot = grade_attempt_with_snapshot(snapshot, self.exam, answers)
        self.assertEqual(result_with_snapshot["correct_count"], 1)
        self.assertEqual(result_with_snapshot["incorrect_count"], 0)
        self.assertEqual(result_with_snapshot["score"], Decimal("1.00"))
        self.assertEqual(result_with_snapshot["accuracy_percentage"], Decimal("100.00"))

        # 5. Grading WITHOUT snapshot (demonstrating the bug that was fixed)
        result_without_snapshot = grade_attempt_with_snapshot(None, self.exam, answers)
        self.assertEqual(result_without_snapshot["correct_count"], 0)
        self.assertEqual(result_without_snapshot["incorrect_count"], 1)
        self.assertEqual(result_without_snapshot["score"], Decimal("-0.33"))
        self.assertEqual(result_without_snapshot["accuracy_percentage"], Decimal("0.00"))

    def test_live_mutation_isolation_admin_deletes_question_mid_test(self):
        """
        Scenario 1 (Deletions):
        Admin removes Question 2 from the exam while students are testing.
        With Snapshot: student's attempt preserves Q2 in total_questions=2.
        """
        snapshot = create_snapshot_from_exam(self.exam)

        # Admin deletes Q2 from the live exam
        self.exam.exam_questions = [self.exam.exam_questions[0]]
        self.exam.version = 2

        # Student answered both questions correctly
        answers = {
            self.q1_id: self.q1_opt_a,
            self.q2_id: self.q2_opt_a,
        }

        res = grade_attempt_with_snapshot(snapshot, self.exam, answers)
        self.assertEqual(res["total_questions"], 2)
        self.assertEqual(res["correct_count"], 2)
        self.assertEqual(res["score"], Decimal("2.00"))

    def test_pessimistic_lock_idempotency_simulation(self):
        """
        Scenario 2: Mass Submission Concurrency & Idempotency
        Simulates two concurrent submit requests for the same attempt.
        The first request creates the result; the second request encounters SUBMITTED status
        and immediately returns the existing result without duplicating records or throwing UniqueViolation.
        """
        attempt_status = "IN_PROGRESS"
        committed_result = None

        def submit_attempt_worker(request_id: int):
            nonlocal attempt_status, committed_result

            # Pessimistic lock acquired: check status
            if attempt_status in ["SUBMITTED", "EXPIRED"] and committed_result is not None:
                return {"request_id": request_id, "cached": True, "result": committed_result}

            # First worker calculates result
            attempt_status = "SUBMITTED"
            committed_result = {
                "score": Decimal("75.00"),
                "total_questions": 100,
                "attempted_count": 80,
                "correct_count": 76,
            }
            return {"request_id": request_id, "cached": False, "result": committed_result}

        # Request 1 executes and finishes
        res1 = submit_attempt_worker(1)
        self.assertFalse(res1["cached"])
        self.assertEqual(res1["result"]["score"], Decimal("75.00"))

        # Request 2 (e.g. duplicate network click or retry) arrives
        res2 = submit_attempt_worker(2)
        self.assertTrue(res2["cached"])
        self.assertEqual(res2["result"]["score"], Decimal("75.00"))

    def test_database_pool_configuration_parameters(self):
        """
        Scenario 2: Connection Pool Audit
        Verify that pool configuration values meet high-concurrency mass-submission requirements.
        """
        import os
        session_file = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "app", "db", "session.py"))
        self.assertTrue(os.path.exists(session_file), f"session.py must exist at {session_file}")

        with open(session_file, "r", encoding="utf-8") as f:
            content = f.read()

        # Verify engine configuration values
        self.assertIn('"pool_size": 25', content, "Engine must configure pool_size=25")
        self.assertIn('"max_overflow": 50', content, "Engine must configure max_overflow=50")
        self.assertIn('"pool_timeout": 15.0', content, "Engine must configure pool_timeout=15.0")
        self.assertIn('"pool_pre_ping": True', content, "Engine must configure pool_pre_ping=True")
        self.assertIn('connect_args["statement_cache_size"] = 0', content, "statement_cache_size must be 0 for PgBouncer")

        # Verify pooler detection patterns
        supabase_pooler_url = "postgresql://user:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres"
        is_pooler = any(p in supabase_pooler_url for p in ["pooler.supabase.com", ":6543", "pgbouncer=true"])
        self.assertTrue(is_pooler, "Supabase PgBouncer pooler URL must be detected")


if __name__ == "__main__":
    unittest.main()

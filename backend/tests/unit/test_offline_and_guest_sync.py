import unittest
from decimal import Decimal


def process_offline_queue(existing_answers: dict, queued_items: list[dict]):
    """
    Simulates the backend exam_engine.batch_autosave_answers logic:
    Accepts queued answers only if incoming version is strictly greater than existing version.
    Returns count of updated answers and duplicate/stale drops.
    """
    updated_count = 0
    dropped_count = 0

    for item in queued_items:
        qid = item["question_id"]
        incoming_ver = item["version"]

        if qid in existing_answers:
            current_ver = existing_answers[qid]["version"]
            if incoming_ver > current_ver:
                existing_answers[qid] = {
                    "selected_option_id": item["selected_option_id"],
                    "version": incoming_ver,
                    "is_marked_for_review": item.get("is_marked_for_review", False),
                }
                updated_count += 1
            else:
                dropped_count += 1
        else:
            existing_answers[qid] = {
                "selected_option_id": item["selected_option_id"],
                "version": incoming_ver,
                "is_marked_for_review": item.get("is_marked_for_review", False),
            }
            updated_count += 1

    return updated_count, dropped_count


def grade_guest_drill(
    guest_answers: list[dict],
    questions_meta: dict[str, dict],
    positive_marks: Decimal,
    negative_marks: Decimal,
):
    """
    Simulates backend claim_guest_attempt grading engine.
    """
    correct_count = 0
    incorrect_count = 0
    unattempted_count = 0

    for qid, qmeta in questions_meta.items():
        user_answer = next(
            (a for a in guest_answers if a["question_id"] == qid), None
        )
        selected_opt = user_answer.get("selected_option_id") if user_answer else None

        if not selected_opt:
            unattempted_count += 1
        elif selected_opt == qmeta["correct_option_id"]:
            correct_count += 1
        else:
            incorrect_count += 1

    score = (Decimal(correct_count) * positive_marks) - (
        Decimal(incorrect_count) * negative_marks
    )
    score = score.quantize(Decimal("0.01"))

    attempted_count = correct_count + incorrect_count
    accuracy = (
        ((Decimal(correct_count) / Decimal(attempted_count)) * Decimal("100.00")).quantize(
            Decimal("0.01")
        )
        if attempted_count > 0
        else Decimal("0.00")
    )

    return {
        "correct_count": correct_count,
        "incorrect_count": incorrect_count,
        "unattempted_count": unattempted_count,
        "score": score,
        "accuracy_percentage": accuracy,
    }


class TestOfflineAndGuestSync(unittest.TestCase):
    def test_batch_autosave_concurrency_ordering(self):
        existing_answers = {
            "q1": {"selected_option_id": "opt-A", "version": 2},
            "q2": {"selected_option_id": "opt-B", "version": 1},
        }

        incoming_batch = [
            # Stale packet for q1 (version 1 <= 2) -> dropped
            {"question_id": "q1", "selected_option_id": "opt-C", "version": 1},
            # Duplicate packet for q1 (version 2 <= 2) -> dropped
            {"question_id": "q1", "selected_option_id": "opt-D", "version": 2},
            # Newer packet for q1 (version 3 > 2) -> accepted
            {"question_id": "q1", "selected_option_id": "opt-B", "version": 3},
            # Newer packet for q2 (version 2 > 1) -> accepted
            {"question_id": "q2", "selected_option_id": "opt-A", "version": 2},
            # Brand new question q3 -> accepted
            {"question_id": "q3", "selected_option_id": "opt-D", "version": 1},
        ]

        updated, dropped = process_offline_queue(existing_answers, incoming_batch)
        self.assertEqual(updated, 3)
        self.assertEqual(dropped, 2)
        self.assertEqual(existing_answers["q1"]["selected_option_id"], "opt-B")
        self.assertEqual(existing_answers["q1"]["version"], 3)
        self.assertEqual(existing_answers["q2"]["selected_option_id"], "opt-A")
        self.assertEqual(existing_answers["q3"]["selected_option_id"], "opt-D")

    def test_grade_guest_attempt_drill(self):
        questions_meta = {
            f"q{i}": {"correct_option_id": f"opt-{i}-A"} for i in range(1, 11)
        }

        # Candidate answered 8 questions: 6 correct, 2 incorrect, 2 unattempted
        guest_answers = [
            {"question_id": "q1", "selected_option_id": "opt-1-A"},  # Correct
            {"question_id": "q2", "selected_option_id": "opt-2-A"},  # Correct
            {"question_id": "q3", "selected_option_id": "opt-3-A"},  # Correct
            {"question_id": "q4", "selected_option_id": "opt-4-A"},  # Correct
            {"question_id": "q5", "selected_option_id": "opt-5-A"},  # Correct
            {"question_id": "q6", "selected_option_id": "opt-6-A"},  # Correct
            {"question_id": "q7", "selected_option_id": "opt-7-B"},  # Incorrect
            {"question_id": "q8", "selected_option_id": "opt-8-B"},  # Incorrect
            # q9, q10 unattempted
        ]

        pos = Decimal("2.00")
        neg = Decimal("0.66")

        result = grade_guest_drill(guest_answers, questions_meta, pos, neg)

        self.assertEqual(result["correct_count"], 6)
        self.assertEqual(result["incorrect_count"], 2)
        self.assertEqual(result["unattempted_count"], 2)
        # Expected score: (6 * 2.00) - (2 * 0.66) = 12.00 - 1.32 = 10.68
        self.assertEqual(result["score"], Decimal("10.68"))
        # Expected accuracy: (6 / 8) * 100 = 75.00%
        self.assertEqual(result["accuracy_percentage"], Decimal("75.00"))


if __name__ == "__main__":
    unittest.main()

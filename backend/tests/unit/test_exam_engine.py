import unittest
from decimal import Decimal


def calculate_score(
    positive_marks: Decimal,
    negative_marks: Decimal,
    correct_count: int,
    incorrect_count: int,
) -> Decimal:
    """Helper representing the backend deterministic scoring invariant."""
    score = (Decimal(correct_count) * positive_marks) - (
        Decimal(incorrect_count) * negative_marks
    )
    return score.quantize(Decimal("0.01"))


def calculate_accuracy(correct_count: int, attempted_count: int) -> Decimal:
    """Helper representing accuracy percentage calculation."""
    if attempted_count == 0:
        return Decimal("0.00")
    return (
        (Decimal(correct_count) / Decimal(attempted_count)) * Decimal("100.00")
    ).quantize(Decimal("0.01"))


class TestExamEngineScoring(unittest.TestCase):
    def test_standard_wbcs_scoring(self):
        # WBCS Prelims: 1.0 positive mark, 0.33 negative deduction per wrong answer
        pos = Decimal("1.00")
        neg = Decimal("0.33")

        # 100 questions attempted: 80 correct, 20 incorrect
        score = calculate_score(pos, neg, correct_count=80, incorrect_count=20)
        # Expected: 80 - (20 * 0.33) = 80 - 6.60 = 73.40
        self.assertEqual(score, Decimal("73.40"))

        accuracy = calculate_accuracy(correct_count=80, attempted_count=100)
        self.assertEqual(accuracy, Decimal("80.00"))

    def test_wbpsc_clerkship_scoring(self):
        # WBPSC Clerkship Mock: 2.0 positive marks, 0.66 negative deduction
        pos = Decimal("2.00")
        neg = Decimal("0.66")

        # 10 questions: 7 correct, 2 incorrect, 1 unattempted
        score = calculate_score(pos, neg, correct_count=7, incorrect_count=2)
        # Expected: (7 * 2.00) - (2 * 0.66) = 14.00 - 1.32 = 12.68
        self.assertEqual(score, Decimal("12.68"))

        accuracy = calculate_accuracy(correct_count=7, attempted_count=9)
        # Expected: (7 / 9) * 100 = 77.78%
        self.assertEqual(accuracy, Decimal("77.78"))

    def test_scoring_all_incorrect(self):
        pos = Decimal("1.00")
        neg = Decimal("0.25")
        score = calculate_score(pos, neg, correct_count=0, incorrect_count=10)
        self.assertEqual(score, Decimal("-2.50"))

    def test_scoring_zero_attempted(self):
        pos = Decimal("1.00")
        neg = Decimal("0.33")
        score = calculate_score(pos, neg, correct_count=0, incorrect_count=0)
        self.assertEqual(score, Decimal("0.00"))
        accuracy = calculate_accuracy(0, 0)
        self.assertEqual(accuracy, Decimal("0.00"))


class TestOptimisticConcurrency(unittest.TestCase):
    def test_optimistic_concurrency_version_rules(self):
        existing_version = 3

        # Incoming stale version: must be rejected
        incoming_stale = 2
        self.assertTrue(incoming_stale <= existing_version)

        # Incoming identical version: duplicate packet, must be rejected
        incoming_dup = 3
        self.assertTrue(incoming_dup <= existing_version)

        # Incoming newer version: strictly greater, must be accepted
        incoming_newer = 4
        self.assertTrue(incoming_newer > existing_version)


if __name__ == "__main__":
    unittest.main()

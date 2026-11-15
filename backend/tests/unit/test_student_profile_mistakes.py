import unittest
from decimal import Decimal


def identify_weak_and_strong_sections(
    subject_stats: dict[str, dict[str, int]]
) -> dict[str, list[str]]:
    """
    Computes weak (< 50% accuracy) and strong (>= 75% accuracy) sections.
    """
    weak = []
    strong = []
    moderate = []

    for subj, data in subject_stats.items():
        attempted = data["attempted"]
        correct = data["correct"]
        if attempted == 0:
            continue
        accuracy = (correct / attempted) * 100.0
        if accuracy >= 75.0:
            strong.append(subj)
        elif accuracy < 50.0:
            weak.append(subj)
        else:
            moderate.append(subj)

    return {"strong": strong, "weak": weak, "moderate": moderate}


def calculate_percentile(rank: int, total_candidates: int) -> Decimal:
    """
    Percentile formula: ((total - rank) / total) * 100
    """
    if total_candidates <= 1:
        return Decimal("100.00")
    pct = ((Decimal(total_candidates - rank)) / Decimal(total_candidates)) * Decimal(
        "100.00"
    )
    return pct.quantize(Decimal("0.01"))


class TestStudentProfileAndMistakes(unittest.TestCase):
    def test_mistakes_notebook_filtering(self):
        # A list of attempted questions
        attempted_questions = [
            {
                "question_id": "q1",
                "is_correct": True,
                "selected_opt": "opt-A",
                "statement": "Simple question",
            },
            {
                "question_id": "q2",
                "is_correct": False,
                "selected_opt": "opt-B",
                "correct_opt": "opt-A",
                "statement": "Tricky Compound Interest Question",
                "explanation": "Formula is A = P(1+R/100)^T",
            },
            {
                "question_id": "q3",
                "is_correct": False,
                "selected_opt": "opt-C",
                "correct_opt": "opt-D",
                "statement": "Freedom Struggle dates",
                "explanation": "Quit India movement started in 1942.",
            },
        ]

        # Mistakes notebook should only contain incorrect items
        mistakes = [q for q in attempted_questions if not q["is_correct"]]
        self.assertEqual(len(mistakes), 2)
        mistake_ids = [m["question_id"] for m in mistakes]
        self.assertEqual(mistake_ids, ["q2", "q3"])

    def test_weak_and_strong_subject_analysis(self):
        stats = {
            "Math": {"attempted": 20, "correct": 17},      # 85.0% -> Strong
            "English": {"attempted": 20, "correct": 9},    # 45.0% -> Weak
            "Reasoning": {"attempted": 15, "correct": 12},  # 80.0% -> Strong
            "GK": {"attempted": 25, "correct": 15},         # 60.0% -> Moderate
        }

        classification = identify_weak_and_strong_sections(stats)
        self.assertEqual(set(classification["strong"]), {"Math", "Reasoning"})
        self.assertEqual(classification["weak"], ["English"])
        self.assertEqual(classification["moderate"], ["GK"])

    def test_leaderboard_percentile(self):
        # Rank 1 out of 100 -> ((100 - 1) / 100) * 100 = 99.00%
        pct_rank_1 = calculate_percentile(1, 100)
        self.assertEqual(pct_rank_1, Decimal("99.00"))

        # Rank 25 out of 100 -> 75.00%
        pct_rank_25 = calculate_percentile(25, 100)
        self.assertEqual(pct_rank_25, Decimal("75.00"))

        # Rank 100 out of 100 -> 0.00%
        pct_rank_last = calculate_percentile(100, 100)
        self.assertEqual(pct_rank_last, Decimal("0.00"))


if __name__ == "__main__":
    unittest.main()

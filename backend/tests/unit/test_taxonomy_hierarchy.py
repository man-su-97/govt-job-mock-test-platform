import unittest

VALID_SUBJECTS = {"Math", "English", "Reasoning", "GK"}

SAMPLE_EXAMS = [
    {
        "id": "e-math-1",
        "title_en": "Math: Compound Interest Practice Drill",
        "subject": "Math",
        "chapter": "Compound Interest",
        "suitable_for": ["WBPSC Clerkship", "WBPSC Miscellaneous", "WBCS Prelims"],
        "is_published": True,
    },
    {
        "id": "e-eng-1",
        "title_en": "English: Synonyms & Antonyms Drill",
        "subject": "English",
        "chapter": "Synonyms & Antonyms",
        "suitable_for": ["WBPSC Clerkship", "WBCS Prelims"],
        "is_published": True,
    },
    {
        "id": "e-gk-1",
        "title_en": "GK: Indian Freedom Struggle Mock",
        "subject": "GK",
        "chapter": "Indian Freedom Struggle",
        "suitable_for": ["WBCS Prelims", "WBPSC Clerkship"],
        "is_published": True,
    },
    {
        "id": "e-reasoning-1",
        "title_en": "Reasoning: Logical Deduction Mock",
        "subject": "Reasoning",
        "chapter": "Logical Deduction",
        "suitable_for": ["WB Police SI", "WBPSC Miscellaneous"],
        "is_published": True,
    },
]


def filter_exams(exams, subject=None, chapter=None, target_exam=None):
    results = exams
    if subject and subject != "All":
        results = [e for e in results if e.get("subject", "").lower() == subject.lower()]
    if chapter and chapter != "All":
        results = [e for e in results if e.get("chapter", "").lower() == chapter.lower()]
    if target_exam:
        results = [
            e
            for e in results
            if any(target_exam.lower() in t.lower() for t in e.get("suitable_for", []))
        ]
    return results


class TestTaxonomyHierarchy(unittest.TestCase):
    def test_four_major_fixed_subjects(self):
        """Verify the 4 fixed major subjects for WBPSC syllabus."""
        self.assertEqual(len(VALID_SUBJECTS), 4)
        self.assertIn("Math", VALID_SUBJECTS)
        self.assertIn("English", VALID_SUBJECTS)
        self.assertIn("Reasoning", VALID_SUBJECTS)
        self.assertIn("GK", VALID_SUBJECTS)

    def test_filter_by_subject_math(self):
        filtered = filter_exams(SAMPLE_EXAMS, subject="Math")
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["id"], "e-math-1")
        self.assertEqual(filtered[0]["subject"], "Math")

    def test_filter_by_subject_and_chapter(self):
        filtered = filter_exams(
            SAMPLE_EXAMS, subject="Math", chapter="Compound Interest"
        )
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["chapter"], "Compound Interest")

    def test_filter_by_unmatched_chapter(self):
        filtered = filter_exams(SAMPLE_EXAMS, subject="Math", chapter="Trigonometry")
        self.assertEqual(len(filtered), 0)

    def test_filter_by_suitability_target_exam(self):
        # Target: WBPSC Clerkship should return Math, English, and GK
        filtered = filter_exams(SAMPLE_EXAMS, target_exam="WBPSC Clerkship")
        self.assertEqual(len(filtered), 3)
        exam_ids = {e["id"] for e in filtered}
        self.assertEqual(exam_ids, {"e-math-1", "e-eng-1", "e-gk-1"})

    def test_case_insensitive_query_params(self):
        filtered = filter_exams(SAMPLE_EXAMS, subject="math", chapter="compound interest")
        self.assertEqual(len(filtered), 1)
        self.assertEqual(filtered[0]["id"], "e-math-1")


if __name__ == "__main__":
    unittest.main()

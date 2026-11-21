import json
import re
import sys
import unittest
from pathlib import Path
from typing import Any, Dict, List, Optional

backend_dir = str(Path(__file__).resolve().parent.parent.parent)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)

# Translation table converting Bengali digits (০-৯) to standard English digits (0-9)
BENGALI_TO_ENGLISH_DIGITS = str.maketrans("০১২৩৪৫৬৭৮৯", "0123456789")


def normalize_bengali_numerals(text: Optional[str]) -> Optional[str]:
    """Standardizes Bengali numerals (০-৯) into English digits (0-9)."""
    if not text or not isinstance(text, str):
        return text
    return text.translate(BENGALI_TO_ENGLISH_DIGITS)


def chunk_question_pages(question_pages: List[str], max_pages_per_chunk: int = 4) -> List[str]:
    """Groups question pages into chunks to prevent token overflow."""
    chunks: List[str] = []
    for i in range(0, len(question_pages), max_pages_per_chunk):
        chunk_slice = question_pages[i : i + max_pages_per_chunk]
        chunk_combined = "\n\n".join(chunk_slice)
        if chunk_combined.strip():
            chunks.append(chunk_combined)
    return chunks


def parse_correct_option(co_raw: Any) -> tuple[str, bool]:
    """Normalizes raw correct option string into 'A', 'B', 'C', 'D' and review flag."""
    co_str = str(co_raw or "A").strip().upper()
    needs_review = False

    match_letter = re.search(r"\b([A-D])\b", co_str)
    if match_letter:
        co = match_letter.group(1)
    elif co_str in ("1", "2", "3", "4"):
        co = {"1": "A", "2": "B", "3": "C", "4": "D"}[co_str]
    else:
        co = "A"
        needs_review = True
    return co, needs_review


class TestPdfIngestionService(unittest.TestCase):
    def test_bengali_numeral_normalization(self):
        """Verifies that all Bengali numerals (০-৯) are converted to English digits (0-9)."""
        input_text = "১৭৮৪ সালে স্যার উইলিয়াম জোন্স এশিয়াটিক সোসাইটি প্রতিষ্ঠা করেন।"
        expected = "1784 সালে স্যার উইলিয়াম জোন্স এশিয়াটিক সোসাইটি প্রতিষ্ঠা করেন।"
        self.assertEqual(normalize_bengali_numerals(input_text), expected)

        # Mixed digits
        digits_test = "০ ১ ২ ৩ ৪ ৫ ৬ ৭ ৮ ৯ and 0 1 2 3 4 5 6 7 8 9"
        expected_digits = "0 1 2 3 4 5 6 7 8 9 and 0 1 2 3 4 5 6 7 8 9"
        self.assertEqual(normalize_bengali_numerals(digits_test), expected_digits)

        # None / empty handling
        self.assertIsNone(normalize_bengali_numerals(None))
        self.assertEqual(normalize_bengali_numerals(""), "")

    def test_chunk_question_pages(self):
        """Verifies that pages are chunked into groups to avoid context/token overflow."""
        pages = [f"Page {i} content" for i in range(1, 11)]
        chunks = chunk_question_pages(pages, max_pages_per_chunk=4)

        # 10 pages in chunks of 4 -> 3 chunks (4 + 4 + 2)
        self.assertEqual(len(chunks), 3)
        self.assertIn("Page 1", chunks[0])
        self.assertIn("Page 4", chunks[0])
        self.assertIn("Page 5", chunks[1])
        self.assertIn("Page 8", chunks[1])
        self.assertIn("Page 9", chunks[2])
        self.assertIn("Page 10", chunks[2])

    def test_correct_option_normalization(self):
        """Verifies parsing of various answer key representations."""
        # Clean letter
        co, nr = parse_correct_option("A")
        self.assertEqual(co, "A")
        self.assertFalse(nr)

        # Formatted letter: "Option C", "(B)"
        co, nr = parse_correct_option("Option C")
        self.assertEqual(co, "C")
        self.assertFalse(nr)

        co, nr = parse_correct_option("(B)")
        self.assertEqual(co, "B")
        self.assertFalse(nr)

        # Numeric index 1-4
        co, nr = parse_correct_option("4")
        self.assertEqual(co, "D")
        self.assertFalse(nr)

        # Unknown / ambiguous key
        co, nr = parse_correct_option("AMBIGUOUS")
        self.assertEqual(co, "A")
        self.assertTrue(nr)

    def test_answer_key_regex_detection(self):
        """Verifies regex pattern identification for answer key markers."""
        answer_key_pattern = re.compile(
            r"(answer\s*keys?|উত্তরমালা|উত্তরপত্র|answers?\s*:?|answer\s*sheet|final\s*keys?)",
            re.IGNORECASE,
        )

        self.assertIsNotNone(answer_key_pattern.search("Final Answer Key 2024"))
        self.assertIsNotNone(answer_key_pattern.search("ক্লার্কশিপ উত্তরমালা"))
        self.assertIsNotNone(answer_key_pattern.search("Answers: 1-A, 2-C, 3-D"))
        self.assertIsNone(answer_key_pattern.search("Question 1: Who was the first Governor-General?"))

    def test_bilingual_extracted_question_validation(self):
        """Verifies question extraction payload integrity."""
        raw_payload = {
            "statement_en": "Who established the Asiatic Society in 1784?",
            "statement_bn": "১৭৮৪ সালে কে এশিয়াটিক সোসাইটি প্রতিষ্ঠা করেন?",
            "option_a_en": "Sir William Jones",
            "option_a_bn": "স্যার উইলিয়াম জোন্স",
            "option_b_en": "Warren Hastings",
            "option_b_bn": "ওয়ারেন হেস্টিংস",
            "option_c_en": "Lord Cornwallis",
            "option_c_bn": "লর্ড কর্নওয়ালিস",
            "option_d_en": "Max Muller",
            "option_d_bn": "ম্যাক্স মুলার",
            "correct_option": "A",
            "explanation_en": "Founded in Calcutta in 1784.",
            "explanation_bn": "১৭৮৪ সালে কলকাতায় প্রতিষ্ঠিত হয়।",
            "difficulty": "EASY",
            "subject": "History",
            "needs_review": False,
        }

        # Apply normalization
        stmt_bn = normalize_bengali_numerals(raw_payload["statement_bn"])
        exp_bn = normalize_bengali_numerals(raw_payload["explanation_bn"])
        co, nr = parse_correct_option(raw_payload["correct_option"])

        self.assertIn("1784", stmt_bn)
        self.assertNotIn("১৭৮৪", stmt_bn)
        self.assertIn("1784", exp_bn)
        self.assertNotIn("১৭৮৪", exp_bn)
        self.assertEqual(co, "A")
        self.assertFalse(nr)


if __name__ == "__main__":
    unittest.main()

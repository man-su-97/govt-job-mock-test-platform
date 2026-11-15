import ast
import json
import math
import re
import sys
from pathlib import Path
import unittest
from typing import Any, Dict, Optional

backend_dir = str(Path(__file__).resolve().parent.parent.parent)
if backend_dir not in sys.path:
    sys.path.insert(0, backend_dir)


def clean_json_markdown(text: str) -> Any:
    """Replicates sheet_parser & ai_ingestion_service _clean_json_markdown logic."""
    raw = text.strip()
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", raw)
    clean_str = match.group(1).strip() if match else raw
    return json.loads(clean_str)


def normalize_ai_question_dict(
    item: Dict[str, Any], language_mode: str = "BILINGUAL"
) -> Dict[str, Any]:
    """Replicates ai_ingestion_service normalize_ai_question_dict logic."""
    stmt_en = (
        item.get("question_en")
        or item.get("statement_en")
        or item.get("statement")
        or ""
    ).strip()
    stmt_bn = (item.get("question_bn") or item.get("statement_bn") or "").strip()

    options_en_list = item.get("options_en") or []
    options_bn_list = item.get("options_bn") or []

    opt_a_en = (
        (options_en_list[0] if len(options_en_list) > 0 else None)
        or item.get("option_a_en")
        or item.get("option_a")
        or ""
    ).strip()
    opt_b_en = (
        (options_en_list[1] if len(options_en_list) > 1 else None)
        or item.get("option_b_en")
        or item.get("option_b")
        or ""
    ).strip()
    opt_c_en = (
        (options_en_list[2] if len(options_en_list) > 2 else None)
        or item.get("option_c_en")
        or item.get("option_c")
        or ""
    ).strip()
    opt_d_en = (
        (options_en_list[3] if len(options_en_list) > 3 else None)
        or item.get("option_d_en")
        or item.get("option_d")
        or ""
    ).strip()

    opt_a_bn = (
        (options_bn_list[0] if len(options_bn_list) > 0 else None)
        or item.get("option_a_bn")
        or ""
    ).strip()
    opt_b_bn = (
        (options_bn_list[1] if len(options_bn_list) > 1 else None)
        or item.get("option_b_bn")
        or ""
    ).strip()
    opt_c_bn = (
        (options_bn_list[2] if len(options_bn_list) > 2 else None)
        or item.get("option_c_bn")
        or ""
    ).strip()
    opt_d_bn = (
        (options_bn_list[3] if len(options_bn_list) > 3 else None)
        or item.get("option_d_bn")
        or ""
    ).strip()

    gen_exp = (
        item.get("explanation")
        or item.get("solution")
        or item.get("rationale")
        or ""
    )
    exp_en = item.get("explanation_en") or gen_exp or ""
    exp_bn = item.get("explanation_bn") or gen_exp or ""

    if language_mode == "BENGALI_ONLY":
        stmt_bn = stmt_bn or stmt_en or None
        stmt_en = None
        opt_a_bn = opt_a_bn or opt_a_en or None
        opt_a_en = None
        opt_b_bn = opt_b_bn or opt_b_en or None
        opt_b_en = None
        opt_c_bn = opt_c_bn or opt_c_en or None
        opt_c_en = None
        opt_d_bn = opt_d_bn or opt_d_en or None
        opt_d_en = None
        exp_bn = exp_bn or exp_en or None
        exp_en = None
    elif language_mode == "ENGLISH_ONLY":
        stmt_en = stmt_en or stmt_bn or None
        stmt_bn = None
        opt_a_en = opt_a_en or opt_a_bn or None
        opt_a_bn = None
        opt_b_en = opt_b_en or opt_b_bn or None
        opt_b_bn = None
        opt_c_en = opt_c_en or opt_c_bn or None
        opt_c_bn = None
        opt_d_en = opt_d_en or opt_d_bn or None
        opt_d_bn = None
        exp_en = exp_en or exp_bn or None
        exp_bn = None
    else:
        stmt_en = stmt_en or None
        stmt_bn = stmt_bn or None
        opt_a_en = opt_a_en or None
        opt_a_bn = opt_a_bn or None
        opt_b_en = opt_b_en or None
        opt_b_bn = opt_b_bn or None
        opt_c_en = opt_c_en or None
        opt_c_bn = opt_c_bn or None
        opt_d_en = opt_d_en or None
        opt_d_bn = opt_d_bn or None
        exp_en = exp_en or None
        exp_bn = exp_bn or None

    correct_raw = (
        item.get("correct_option")
        if item.get("correct_option") is not None
        else item.get("correct_option_index", 0)
    )

    if isinstance(correct_raw, int) and 0 <= correct_raw <= 3:
        correct_opt = ["A", "B", "C", "D"][correct_raw]
    elif str(correct_raw).strip().upper() in ["A", "B", "C", "D"]:
        correct_opt = str(correct_raw).strip().upper()
    elif str(correct_raw).strip() in ["0", "1", "2", "3"]:
        correct_opt = ["A", "B", "C", "D"][int(str(correct_raw).strip())]
    else:
        correct_opt = "A"

    return {
        "statement_en": stmt_en,
        "statement_bn": stmt_bn,
        "option_a_en": opt_a_en,
        "option_a_bn": opt_a_bn,
        "option_b_en": opt_b_en,
        "option_b_bn": opt_b_bn,
        "option_c_en": opt_c_en,
        "option_c_bn": opt_c_bn,
        "option_d_en": opt_d_en,
        "option_d_bn": opt_d_bn,
        "correct_option": correct_opt,
        "explanation_en": exp_en,
        "explanation_bn": exp_bn,
        "difficulty": str(item.get("difficulty") or "MEDIUM").upper(),
    }


class TestAiIngestion(unittest.TestCase):
    def test_normalize_vision_output_schema(self):
        """Test converting raw Gemini vision extraction output to standardized staging schema."""
        raw_vision_question = {
            "question_en": "Find the compound interest for ₹10,000 at 10% for 2 years: A = P(1+R/100)^T",
            "question_bn": "১০,০০০ টাকার ১০% হারে ২ বছরের চক্রবৃদ্ধি সুদ নির্ণয় করুন: A = P(1+R/100)^T",
            "options_en": ["₹2,100", "₹2,000", "₹1,500", "₹2,500"],
            "options_bn": ["২,১০০ টাকা", "২,০০০ টাকা", "১,৫০০ টাকা", "২,৫০০ টাকা"],
            "correct_option_index": 0,
            "explanation_en": "A = 10000(1.1)^2 = 12100. CI = 12100 - 10000 = 2100.",
            "explanation_bn": "সুদমূল = ১০,০০০ x ১.২১ = ১২,১০০ টাকা। সুদ = ২,১০০ টাকা।",
        }

        normalized = normalize_ai_question_dict(raw_vision_question)

        self.assertEqual(
            normalized["statement_en"],
            "Find the compound interest for ₹10,000 at 10% for 2 years: A = P(1+R/100)^T",
        )
        self.assertEqual(
            normalized["statement_bn"],
            "১০,০০০ টাকার ১০% হারে ২ বছরের চক্রবৃদ্ধি সুদ নির্ণয় করুন: A = P(1+R/100)^T",
        )
        self.assertEqual(normalized["option_a_en"], "₹2,100")
        self.assertEqual(normalized["option_b_en"], "₹2,000")
        self.assertEqual(normalized["option_c_en"], "₹1,500")
        self.assertEqual(normalized["option_d_en"], "₹2,500")
        self.assertEqual(normalized["option_a_bn"], "২,১০০ টাকা")
        self.assertEqual(normalized["option_b_bn"], "২,০০০ টাকা")
        self.assertEqual(normalized["correct_option"], "A")
        self.assertEqual(normalized["difficulty"], "MEDIUM")

    def test_bengali_only_strict_isolation(self):
        """Verify that selecting BENGALI_ONLY maps data strictly to Bengali fields and sets English to None."""
        raw_bengali_single_column = {
            "statement": "বায়ুমণ্ডলে কোন গ্যাসের পরিমাণ সবচেয়ে বেশি?",
            "option_a": "নাইট্রোজেন",
            "option_b": "অক্সিজেন",
            "option_c": "কার্বন ডাই অক্সাইড",
            "option_d": "আর্গন",
            "correct_option": "A",
            "explanation": "বায়ুমণ্ডলে প্রায় ৭৮.০৮% নাইট্রোজেন থাকে।",
        }

        normalized = normalize_ai_question_dict(
            raw_bengali_single_column, language_mode="BENGALI_ONLY"
        )

        self.assertIsNone(normalized["statement_en"])
        self.assertEqual(
            normalized["statement_bn"], "বায়ুমণ্ডলে কোন গ্যাসের পরিমাণ সবচেয়ে বেশি?"
        )
        self.assertIsNone(normalized["option_a_en"])
        self.assertEqual(normalized["option_a_bn"], "নাইট্রোজেন")
        self.assertIsNone(normalized["option_b_en"])
        self.assertEqual(normalized["option_b_bn"], "অক্সিজেন")
        self.assertIsNone(normalized["explanation_en"])
        self.assertEqual(
            normalized["explanation_bn"], "বায়ুমণ্ডলে প্রায় ৭৮.০৮% নাইট্রোজেন থাকে।"
        )
        self.assertEqual(normalized["correct_option"], "A")

    def test_english_only_strict_isolation(self):
        """Verify that selecting ENGLISH_ONLY maps data strictly to English fields and sets Bengali to None."""
        raw_english_single_column = {
            "statement": "Which gas is most abundant in the atmosphere?",
            "option_a": "Nitrogen",
            "option_b": "Oxygen",
            "option_c": "Carbon Dioxide",
            "option_d": "Argon",
            "correct_option": "A",
        }

        normalized = normalize_ai_question_dict(
            raw_english_single_column, language_mode="ENGLISH_ONLY"
        )

        self.assertEqual(
            normalized["statement_en"],
            "Which gas is most abundant in the atmosphere?",
        )
        self.assertIsNone(normalized["statement_bn"])
        self.assertEqual(normalized["option_a_en"], "Nitrogen")
        self.assertIsNone(normalized["option_a_bn"])
        self.assertEqual(normalized["correct_option"], "A")

    def test_normalize_correct_option_index_mapping(self):
        """Test mapping for all 4 option indices (0->A, 1->B, 2->C, 3->D) and string forms."""
        for idx, expected_letter in enumerate(["A", "B", "C", "D"]):
            raw = {
                "question_en": "Sample question",
                "options_en": ["Option 1", "Option 2", "Option 3", "Option 4"],
                "correct_option_index": idx,
            }
            normalized = normalize_ai_question_dict(raw)
            self.assertEqual(normalized["correct_option"], expected_letter)

        self.assertEqual(
            normalize_ai_question_dict({"correct_option": "c"})["correct_option"],
            "C",
        )
        self.assertEqual(
            normalize_ai_question_dict({"correct_option_index": "2"})["correct_option"],
            "C",
        )

    def test_clean_json_markdown_parser(self):
        """Test markdown code block removal from Gemini responses."""
        raw_llm_markdown = """```json
[
  {
    "question_en": "What is compound interest formula?",
    "options_en": ["A=P(1+r/n)^nt", "A=P+I", "I=PRT", "None"],
    "correct_option_index": 0
  }
]
```"""
        parsed = clean_json_markdown(raw_llm_markdown)
        self.assertIsInstance(parsed, list)
        self.assertEqual(len(parsed), 1)
        self.assertEqual(parsed[0]["question_en"], "What is compound interest formula?")

    def test_bengali_formula_preservation(self):
        """Test that Bengali questions retain exact mathematical notation and conjuncts."""
        raw = {
            "question_en": "Calculate: \\sqrt{144} + \\frac{25}{5}",
            "question_bn": "গণনা করুন: \\sqrt{144} + \\frac{25}{5}",
            "options_en": ["17", "16", "15", "14"],
            "options_bn": ["১৭", "১৬", "১৫", "১৪"],
            "correct_option_index": 0,
        }
        normalized = normalize_ai_question_dict(raw)
        self.assertIn("\\sqrt{144} + \\frac{25}{5}", normalized["statement_bn"])
        self.assertEqual(normalized["correct_option"], "A")

    def test_pydantic_schema_relaxations_via_ast(self):
        """Verify that QuestionOptionCreate, QuestionOptionUpdate, QuestionCreate, QuestionUpdate, and QuestionRevisionCreate allow Optional[str] = None."""
        schema_file = Path(backend_dir) / "app" / "schemas" / "question.py"
        with open(schema_file, "r", encoding="utf-8") as f:
            tree = ast.parse(f.read())

        classes = {node.name: node for node in ast.walk(tree) if isinstance(node, ast.ClassDef)}

        self.assertIn("QuestionOptionCreate", classes)
        self.assertIn("QuestionOptionUpdate", classes)
        self.assertIn("QuestionCreate", classes)
        self.assertIn("QuestionUpdate", classes)
        self.assertIn("QuestionRevisionCreate", classes)

        # Inspect annotations and defaults in QuestionOptionCreate
        opt_create = classes["QuestionOptionCreate"]
        opt_create_body = {
            stmt.target.id: stmt
            for stmt in opt_create.body
            if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name)
        }
        self.assertIn("text_en", opt_create_body)
        self.assertIn("text_bn", opt_create_body)
        self.assertIsInstance(opt_create_body["text_en"].value, ast.Constant)
        self.assertIsNone(opt_create_body["text_en"].value.value)
        self.assertIsInstance(opt_create_body["text_bn"].value, ast.Constant)
        self.assertIsNone(opt_create_body["text_bn"].value.value)

        # Inspect annotations and defaults in QuestionCreate
        q_create = classes["QuestionCreate"]
        q_create_body = {
            stmt.target.id: stmt
            for stmt in q_create.body
            if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name)
        }
        self.assertIn("statement_en", q_create_body)
        self.assertIn("statement_bn", q_create_body)
        self.assertIsInstance(q_create_body["statement_en"].value, ast.Constant)
        self.assertIsNone(q_create_body["statement_en"].value.value)
        self.assertIsInstance(q_create_body["statement_bn"].value, ast.Constant)
        self.assertIsNone(q_create_body["statement_bn"].value.value)

        # Inspect annotations and defaults in QuestionRevisionCreate
        q_rev_create = classes["QuestionRevisionCreate"]
        q_rev_body = {
            stmt.target.id: stmt
            for stmt in q_rev_create.body
            if isinstance(stmt, ast.AnnAssign) and isinstance(stmt.target, ast.Name)
        }
        self.assertIn("statement_en", q_rev_body)
        self.assertIn("statement_bn", q_rev_body)
        self.assertIsInstance(q_rev_body["statement_en"].value, ast.Constant)
        self.assertIsNone(q_rev_body["statement_en"].value.value)
        self.assertIsInstance(q_rev_body["statement_bn"].value, ast.Constant)
        self.assertIsNone(q_rev_body["statement_bn"].value.value)

    def test_sqlalchemy_models_nullable_columns_ast(self):
        """Verify that QuestionRevision.statement_en and QuestionOption.text_en have nullable=True in DB models."""
        models_file = Path(backend_dir) / "app" / "db" / "models" / "question.py"
        with open(models_file, "r", encoding="utf-8") as f:
            content = f.read()

        self.assertIn("statement_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)", content)
        self.assertIn("statement_bn: Mapped[Optional[str]] = mapped_column(Text, nullable=True)", content)
        self.assertIn("text_en: Mapped[Optional[str]] = mapped_column(Text, nullable=True)", content)
        self.assertIn("text_bn: Mapped[Optional[str]] = mapped_column(Text, nullable=True)", content)

    def test_cell_normalization_empty_and_nan_cleaning(self):
        """Verify that empty strings, NaNs, and case-insensitive null strings normalize to None."""
        def normalize_cell_val(val: Any) -> Optional[str]:
            if val is None:
                return None
            if isinstance(val, float) and math.isnan(val):
                return None
            s = str(val).strip()
            if not s or s.lower() in ("nan", "none", "null"):
                return None
            return s

        test_cases = [
            ("", None),
            ("   ", None),
            ("nan", None),
            ("NaN", None),
            ("NAN", None),
            ("none", None),
            ("None", None),
            ("null", None),
            (float("nan"), None),
            (None, None),
            ("কলকাতা", "কলকাতা"),
            ("  Kolkata  ", "Kolkata"),
            ("Option A", "Option A"),
        ]

        for input_val, expected in test_cases:
            self.assertEqual(normalize_cell_val(input_val), expected)

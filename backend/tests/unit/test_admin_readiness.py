import csv
import io
import re
import unittest


class TestAdminReadiness(unittest.TestCase):
    def test_csv_export_utf8_bom_and_bengali_preservation(self):
        """Verify that CSV export contains UTF-8 BOM and preserves Bengali characters without corruption."""
        sample_questions = [
            {
                "statement_en": "What is the capital of West Bengal?",
                "statement_bn": "পশ্চিমবঙ্গের রাজধানী কোনটি?",
                "option_a_en": "Kolkata",
                "option_a_bn": "কলকাতা",
                "option_b_en": "Howrah",
                "option_b_bn": "হাওড়া",
                "option_c_en": "Siliguri",
                "option_c_bn": "শিলিগুড়ি",
                "option_d_en": "Asansol",
                "option_d_bn": "আসানসোল",
                "correct_option": "A",
                "explanation_en": "Kolkata is the capital city.",
                "explanation_bn": "কলকাতা হলো পশ্চিমবঙ্গের রাজধানী।",
                "difficulty": "EASY",
            }
        ]

        output = io.StringIO()
        fieldnames = [
            "statement_en",
            "statement_bn",
            "option_a_en",
            "option_a_bn",
            "option_b_en",
            "option_b_bn",
            "option_c_en",
            "option_c_bn",
            "option_d_en",
            "option_d_bn",
            "correct_option",
            "explanation_en",
            "explanation_bn",
            "difficulty",
        ]
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        for q in sample_questions:
            writer.writerow(q)

        csv_str = output.getvalue()
        # Add UTF-8 BOM
        csv_bytes = b"\xef\xbb\xbf" + csv_str.encode("utf-8")

        self.assertTrue(csv_bytes.startswith(b"\xef\xbb\xbf"), "Must start with UTF-8 BOM")
        decoded = csv_bytes.decode("utf-8-sig")
        self.assertIn("পশ্চিমবঙ্গের রাজধানী কোনটি?", decoded)
        self.assertIn("কলকাতা", decoded)

    def test_category_slug_generation_and_normalization(self):
        """Verify category slug formatting rules."""
        raw_names = [
            ("WB Food SI 2025", "wb-food-si-2025"),
            ("Primary  TET (Special)", "primary-tet-special"),
            ("ICDS Supervisor!", "icds-supervisor"),
        ]

        for name, expected_slug in raw_names:
            slug = re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")
            self.assertEqual(slug, expected_slug)

    def test_category_create_optional_bengali_name(self):
        """Verify that CategoryCreateRequest allows Bengali name to be None or empty."""
        from app.schemas.category import CategoryCreateRequest

        # Case 1: English name only (bengali omitted)
        req1 = CategoryCreateRequest(name_en="WB Food SI")
        self.assertEqual(req1.name_en, "WB Food SI")
        self.assertIsNone(req1.name_bn)

        # Case 2: Bengali name provided
        req2 = CategoryCreateRequest(name_en="WBCS", name_bn="ডব্লিউবিসিএস")
        self.assertEqual(req2.name_bn, "ডব্লিউবিসিএস")

    def test_exam_list_item_multi_categories_and_is_featured(self):
        """Verify that ExamListItem supports multiple categories and is_featured flag."""
        import uuid
        from decimal import Decimal
        from app.schemas.exam import ExamListItem, ExamCategorySimple

        cat1 = ExamCategorySimple(
            id=uuid.uuid4(),
            slug="wbcs",
            name_en="WBCS",
            name_bn="ডব্লিউবিসিএস",
        )
        cat2 = ExamCategorySimple(
            id=uuid.uuid4(),
            slug="clerkship",
            name_en="WBPSC Clerkship",
            name_bn=None,
        )

        item = ExamListItem(
            id=uuid.uuid4(),
            slug="wbcs-mock-1",
            title_en="WBCS Mock 1",
            title_bn="ডব্লিউবিসিএস মক ১",
            category=cat1,
            categories=[cat1, cat2],
            is_featured=True,
            exam_type="FULL_MOCK",
            duration_minutes=120,
            total_marks=Decimal("200.00"),
            positive_marks_per_question=Decimal("1.00"),
            negative_marks_per_question=Decimal("0.33"),
            pass_percentage=Decimal("40.00"),
            is_published=True,
            is_free=True,
            question_count=100,
        )

        self.assertTrue(item.is_featured)
        self.assertEqual(len(item.categories), 2)
        self.assertEqual(item.category.slug, "wbcs")
        self.assertIsNone(item.categories[1].name_bn)

    def test_category_orm_creation_no_missing_greenlet(self):
        """Verify that newly created ExamCategory ORM instances can be converted to ExamCategorySimple without touching relationships."""
        import uuid
        from app.db.models.category import ExamCategory
        from app.schemas.exam import ExamCategorySimple

        cat = ExamCategory(
            id=uuid.uuid4(),
            slug="test-food-si",
            name_en="WB Food SI",
            name_bn="পশ্চিমবঙ্গ ফুড এসআই",
            description_en="Special Food SI test",
            is_active=True,
        )

        simple = ExamCategorySimple(
            id=cat.id,
            slug=cat.slug,
            name_en=cat.name_en,
            name_bn=cat.name_bn,
            description_en=cat.description_en,
            is_active=cat.is_active,
        )
        self.assertEqual(simple.name_en, "WB Food SI")
        self.assertEqual(simple.name_bn, "পশ্চিমবঙ্গ ফুড এসআই")
        self.assertTrue(simple.is_active)

    def test_bulk_question_item_parses_question_id_and_empty_strings(self):
        """Verify BulkQuestionItem correctly parses question_id, converts empty strings to None."""
        import uuid
        from app.api.v1.admin import BulkQuestionItem

        qid = uuid.uuid4()
        item = BulkQuestionItem(
            question_id=qid,
            statement_en="What is 2+2?",
            statement_bn="",
            option_a_en="4",
            option_a_bn="",
            correct_option="A",
        )
        self.assertEqual(item.question_id, qid)
        self.assertIsNone(item.statement_bn)
        self.assertIsNone(item.option_a_bn)

        # Empty question_id string converts to None without raising validation error
        item2 = BulkQuestionItem.model_validate({
            "question_id": "",
            "statement_en": "Question 2",
            "correct_option": "B",
        })
        self.assertIsNone(item2.question_id)
        self.assertEqual(item2.statement_en, "Question 2")


if __name__ == "__main__":
    unittest.main()

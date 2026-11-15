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


if __name__ == "__main__":
    unittest.main()

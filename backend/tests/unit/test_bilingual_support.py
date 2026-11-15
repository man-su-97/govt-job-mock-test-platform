import unittest


def resolve_display_text(lang: str, text_en: str, text_bn: str | None) -> str:
    """Helper representing the frontend and serializer bilingual fallback strategy."""
    if lang == "bn" and text_bn and text_bn.strip():
        return text_bn
    return text_en


class TestBilingualSupport(unittest.TestCase):
    def test_bengali_utf8_encoding_and_conjuncts(self):
        """Verify Bengali conjunct consonants (যুক্তাক্ষর) encode and decode losslessly in UTF-8."""
        sample_bengali_phrases = [
            "চক্রবৃদ্ধি সুদ",
            "যুক্তাক্ষর",
            "পশ্চিমবঙ্গ পাবলিক সার্ভিস কমিশন",
            "স্বাধীনতা সংগ্রাম",
            "১২,০০০ টাকা ২ বছরের জন্য ২০% হারে",
        ]

        for phrase in sample_bengali_phrases:
            encoded_bytes = phrase.encode("utf-8")
            decoded_str = encoded_bytes.decode("utf-8")
            self.assertEqual(phrase, decoded_str)
            self.assertTrue(len(encoded_bytes) >= len(phrase))

    def test_fallback_to_english_when_bengali_missing(self):
        text_en = "Compound Interest Drill"
        text_bn = None

        # Even when user requested Bengali ('bn'), fall back to English gracefully
        result = resolve_display_text("bn", text_en, text_bn)
        self.assertEqual(result, "Compound Interest Drill")

    def test_fallback_to_english_when_bengali_empty_string(self):
        text_en = "Option C: ₹5,280"
        text_bn = "   "

        result = resolve_display_text("bn", text_en, text_bn)
        self.assertEqual(result, "Option C: ₹5,280")

    def test_bengali_preferred_when_available(self):
        text_en = "Compound Interest"
        text_bn = "চক্রবৃদ্ধি সুদ"

        result = resolve_display_text("bn", text_en, text_bn)
        self.assertEqual(result, "চক্রবৃদ্ধি সুদ")

        # English preferred when lang is 'en'
        result_en = resolve_display_text("en", text_en, text_bn)
        self.assertEqual(result_en, "Compound Interest")

    def test_formula_preservation_in_bilingual_text(self):
        statement_bn_with_formula = (
            "বার্ষিক ২০% হারে চক্রবৃদ্ধি সুদ গণনা করুন: সূত্র A = P(1 + R/100)^T"
        )
        self.assertIn("A = P(1 + R/100)^T", statement_bn_with_formula)
        self.assertIn("চক্রবৃদ্ধি সুদ", statement_bn_with_formula)


if __name__ == "__main__":
    unittest.main()

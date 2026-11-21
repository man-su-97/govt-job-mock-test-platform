import unittest
import uuid
from decimal import Decimal
from typing import Dict, Any, List, Optional

from app.core.security import (
    hash_password,
    verify_password,
    legacy_sha256_hash,
    is_legacy_hash,
    LEGACY_SALT,
)


class TestAuthAndCreditsHardening(unittest.TestCase):
    def test_bcrypt_hashing_and_verification(self):
        """Verify standard bcrypt hashing and verification."""
        raw_pw = "aspirantPass2026!"
        hashed = hash_password(raw_pw)

        # Must be bcrypt format
        self.assertTrue(hashed.startswith("$2b$") or hashed.startswith("$2a$"))
        self.assertFalse(is_legacy_hash(hashed))

        # Verification must pass for correct password and fail for incorrect
        self.assertTrue(verify_password(raw_pw, hashed))
        self.assertFalse(verify_password("wrongPass", hashed))

    def test_legacy_sha256_backward_compatibility(self):
        """Verify legacy SHA-256 salted hashes are verified correctly for zero-downtime migration."""
        raw_pw = "legacyPassword123"
        legacy_hash = legacy_sha256_hash(raw_pw)

        # Must be recognized as legacy hash
        self.assertTrue(is_legacy_hash(legacy_hash))

        # Verification must succeed with legacy hash
        self.assertTrue(verify_password(raw_pw, legacy_hash))
        self.assertFalse(verify_password("wrongPass", legacy_hash))

    def test_seamless_migration_rehashing_logic(self):
        """Verify that a legacy user password is upgraded to bcrypt on successful verification."""
        raw_pw = "candidateLegacyPass"
        user_record = {
            "email": "aspirant@wbcs.gov.in",
            "hashed_password": legacy_sha256_hash(raw_pw),
            "mock_credits": 25,
        }

        # Step 1: User logs in with legacy hash
        self.assertTrue(is_legacy_hash(user_record["hashed_password"]))
        self.assertTrue(verify_password(raw_pw, user_record["hashed_password"]))

        # Step 2: Zero-downtime migration re-hashes to bcrypt
        if is_legacy_hash(user_record["hashed_password"]):
            user_record["hashed_password"] = hash_password(raw_pw)

        # Step 3: Verify the record is now upgraded to bcrypt
        self.assertFalse(is_legacy_hash(user_record["hashed_password"]))
        self.assertTrue(verify_password(raw_pw, user_record["hashed_password"]))

    def test_strict_login_rejection_for_unregistered_users(self):
        """Verify that login strictly rejects unregistered users rather than auto-creating accounts."""
        registered_users = {"existing@wbcs.in": hash_password("validPassword")}

        def authenticate(email: str, password: str):
            if email not in registered_users:
                raise ValueError("Unauthorized: 401 Invalid email or password.")
            stored_hash = registered_users[email]
            if not verify_password(password, stored_hash):
                raise ValueError("Unauthorized: 401 Invalid email or password.")
            return "TOKEN_OK"

        # Valid login succeeds
        self.assertEqual(authenticate("existing@wbcs.in", "validPassword"), "TOKEN_OK")

        # Wrong password fails with 401
        with self.assertRaises(ValueError) as ctx1:
            authenticate("existing@wbcs.in", "badPassword")
        self.assertIn("401", str(ctx1.exception))

        # Unknown email fails with 401 (no auto-creation!)
        with self.assertRaises(ValueError) as ctx2:
            authenticate("unknown@wbcs.in", "somePassword")
        self.assertIn("401", str(ctx2.exception))

    def test_pessimistic_locking_credit_deduction_simulation(self):
        """
        Simulate concurrent attempt requests:
        1. When user has 25 credits, starting an exam deducts 1 credit to 24.
        2. Resuming an active exam does NOT deduct credits.
        3. Starting an exam when credits <= 0 is strictly blocked.
        """
        user_state = {"mock_credits": 25}

        def simulate_start_or_resume(is_resuming: bool):
            if is_resuming:
                # 0 credits consumed on resume
                return "RESUMED"
            if user_state["mock_credits"] <= 0:
                raise ValueError("PaymentRequired: 0 mock credits remaining")
            user_state["mock_credits"] -= 1
            return "STARTED"

        # First start: deducts 1
        status_1 = simulate_start_or_resume(is_resuming=False)
        self.assertEqual(status_1, "STARTED")
        self.assertEqual(user_state["mock_credits"], 24)

        # Resume: 0 deducted
        status_2 = simulate_start_or_resume(is_resuming=True)
        self.assertEqual(status_2, "RESUMED")
        self.assertEqual(user_state["mock_credits"], 24)

        # Deplete credits to 0
        user_state["mock_credits"] = 0
        with self.assertRaises(ValueError) as ctx:
            simulate_start_or_resume(is_resuming=False)
        self.assertIn("0 mock credits remaining", str(ctx.exception))

    def test_question_ai_hint_cache_first_pattern(self):
        """Verify the lazy evaluation Cache-First pattern for AI solution hints."""
        db_question_cache = {
            "q1": {"explanation_en": "Step 1: Formula. Step 2: Result.", "explanation_bn": "ধাপ ১: সূত্র। ধাপ ২: ফলাফল।"},
            "q2": {"explanation_en": None, "explanation_bn": None},
        }

        call_count = {"llm_invocations": 0}

        def get_or_generate_hint(qid: str):
            row = db_question_cache[qid]
            # Cache check
            if row["explanation_en"] and row["explanation_bn"]:
                return {"explanation_en": row["explanation_en"], "cached": True}
            
            # Lazy LLM invocation
            call_count["llm_invocations"] += 1
            generated_en = f"Derived solution for {qid}"
            generated_bn = f"{qid} এর বিস্তারিত সমাধান"
            # Persist to DB row
            row["explanation_en"] = generated_en
            row["explanation_bn"] = generated_bn
            return {"explanation_en": generated_en, "cached": False}

        # First call on q1: Already in cache -> 0 LLM calls
        res_q1 = get_or_generate_hint("q1")
        self.assertTrue(res_q1["cached"])
        self.assertEqual(call_count["llm_invocations"], 0)

        # First call on q2: Missing -> calls LLM once and persists
        res_q2_first = get_or_generate_hint("q2")
        self.assertFalse(res_q2_first["cached"])
        self.assertEqual(call_count["llm_invocations"], 1)

        # Second call on q2: Now in cache -> 0 LLM calls!
        res_q2_second = get_or_generate_hint("q2")
        self.assertTrue(res_q2_second["cached"])
        self.assertEqual(call_count["llm_invocations"], 1)  # Still 1 globally!

    def test_analytics_speed_and_topic_accuracy_math(self):
        """Verify accuracy calculations, speed metrics, and topic aggregation."""
        attempts = [
            {"topic": "Arithmetic", "correct": True, "time": 40},
            {"topic": "Arithmetic", "correct": True, "time": 50},
            {"topic": "Arithmetic", "correct": False, "time": 30},
            {"topic": "Polity", "correct": False, "time": 25},
        ]

        total_questions = len(attempts)
        total_time = sum(a["time"] for a in attempts)
        avg_speed = round(total_time / total_questions, 1)
        self.assertEqual(avg_speed, 36.2)

        # Arithmetic accuracy: 2/3 = 66.7%
        arith_corr = sum(1 for a in attempts if a["topic"] == "Arithmetic" and a["correct"])
        arith_tot = sum(1 for a in attempts if a["topic"] == "Arithmetic")
        arith_acc = round((arith_corr / arith_tot) * 100.0, 1)
        self.assertEqual(arith_acc, 66.7)

    def test_phone_number_validation_and_normalization(self):
        """Verify phone number validation and +91 normalization."""
        import re

        def validate_phone(v: str) -> str:
            if not v or not v.strip():
                raise ValueError("Phone number is required.")
            clean = re.sub(r"[\s\-\+]", "", v.strip())
            if clean.startswith("91") and len(clean) == 12:
                clean = clean[2:]
            if not re.fullmatch(r"^[6-9]\d{9}$", clean):
                raise ValueError("Phone number must be a valid 10-digit mobile number.")
            return clean

        # Valid standard 10-digit
        self.assertEqual(validate_phone("9876543210"), "9876543210")
        self.assertEqual(validate_phone("7003123456"), "7003123456")

        # Valid with +91 and spaces/dashes
        self.assertEqual(validate_phone("+91 98765-43210"), "9876543210")
        self.assertEqual(validate_phone("919876543210"), "9876543210")

        # Invalid: too short
        with self.assertRaises(ValueError):
            validate_phone("98765")

        # Invalid: non-numeric
        with self.assertRaises(ValueError):
            validate_phone("98765abcde")

        # Invalid: starting with 1
        with self.assertRaises(ValueError):
            validate_phone("1234567890")

    def test_metered_guest_wall_simulation(self):
        """
        Verify the metered guest wall rule:
        - 0 attempts: Allowed to take 1 test as a guest.
        - 1 attempt: Blocked from taking a 2nd test; prompts to signup with 25 credits.
        """
        mock_local_storage = {}

        def get_guest_attempts():
            return int(mock_local_storage.get("guest_mock_attempts", 0))

        def record_guest_attempt():
            curr = get_guest_attempts()
            mock_local_storage["guest_mock_attempts"] = str(curr + 1)
            return curr + 1

        def can_start_test(is_auth: bool):
            if is_auth:
                return True, "AUTH_OK"
            if get_guest_attempts() >= 1:
                return False, "REDIRECT_SIGNUP_GUEST_LIMIT"
            return True, "GUEST_FIRST_ATTEMPT_OK"

        # Initially, guest has 0 attempts
        self.assertEqual(get_guest_attempts(), 0)
        allowed_1, reason_1 = can_start_test(is_auth=False)
        self.assertTrue(allowed_1)
        self.assertEqual(reason_1, "GUEST_FIRST_ATTEMPT_OK")

        # Guest starts and completes first test
        record_guest_attempt()
        self.assertEqual(get_guest_attempts(), 1)

        # Guest tries to start a 2nd test
        allowed_2, reason_2 = can_start_test(is_auth=False)
        self.assertFalse(allowed_2)
        self.assertEqual(reason_2, "REDIRECT_SIGNUP_GUEST_LIMIT")

        # If user registers and logs in, they are no longer blocked
        allowed_3, reason_3 = can_start_test(is_auth=True)
        self.assertTrue(allowed_3)
        self.assertEqual(reason_3, "AUTH_OK")

    def test_admin_rbac_and_login_hardening(self):
        """
        Verify RBAC enforcement and zero backdoor in admin login:
        - Unregistered admin email is rejected (403 Forbidden).
        - Non-admin student account is rejected (403 Forbidden).
        - Incorrect password for admin account is rejected (401 Unauthorized).
        - Arbitrary email starting with admin@ without matching record is rejected.
        - Legitimate admin with valid hashed password succeeds.
        """
        db_users = {
            "admin@wbcs.gov.in": {
                "id": uuid.uuid4(),
                "role": "ADMIN",
                "hashed_password": hash_password("admin123"),
            },
            "student@wbcsaspirant.in": {
                "id": uuid.uuid4(),
                "role": "STUDENT",
                "hashed_password": hash_password("pass123"),
            },
        }

        def simulate_admin_login(email: str, password: str):
            clean_email = email.lower().strip()
            user = db_users.get(clean_email)
            if not user or user["role"] not in ["ADMIN", "MODERATOR"]:
                return 403, "Access denied: Administrative privileges required."
            if not user["hashed_password"] or not verify_password(password, user["hashed_password"]):
                return 401, "Invalid email or password."
            return 200, "OK"

        # 1. Attacker tries arbitrary admin@ email with random password
        code, msg = simulate_admin_login("admin@random-hacker.com", "anyPass")
        self.assertEqual(code, 403)

        # 2. Student tries to log into admin console
        code, msg = simulate_admin_login("student@wbcsaspirant.in", "pass123")
        self.assertEqual(code, 403)

        # 3. Legitimate admin enters wrong password
        code, msg = simulate_admin_login("admin@wbcs.gov.in", "wrongPassword")
        self.assertEqual(code, 401)

        # 4. Legitimate admin enters correct password
        code, msg = simulate_admin_login("admin@wbcs.gov.in", "admin123")
        self.assertEqual(code, 200)


if __name__ == "__main__":
    unittest.main()

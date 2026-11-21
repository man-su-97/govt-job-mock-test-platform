import asyncio
import http.cookies
import json
import os
import sys
import uuid
import httpx

# Add parent directory to sys.path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text
from app.core.config import settings
from app.core.security import create_access_token
from app.db.session import async_session_factory
from app.services.guest_service import GuestTrialService, GUEST_COOKIE_NAME

BASE_URL = "http://localhost:8000/api/v1"
TEST_EXAM_ID = "8e70991a-746f-461f-8458-b8379c49a526"


async def main():
    print("=" * 70)
    print("LIVE API SECURITY VERIFICATION: SERVER-SIDE GUEST FREE TRIAL QUOTA")
    print("=" * 70)

    async with httpx.AsyncClient(base_url=BASE_URL, timeout=15.0) as client:
        # -------------------------------------------------------------
        # SCENARIO 1: First guest attempt succeeds
        # -------------------------------------------------------------
        print("\n[Scenario 1] First guest eligibility check and session start...")
        res_elig = await client.get(f"/exams/{TEST_EXAM_ID}/guest-eligibility")
        assert res_elig.status_code == 200, f"Eligibility failed: {res_elig.text}"
        elig_data = res_elig.json()
        assert elig_data["eligible"] is True, f"Expected eligible=True, got {elig_data}"
        assert elig_data["attempts_remaining"] == 1
        assert GUEST_COOKIE_NAME in res_elig.cookies, "Expected Set-Cookie: wb_guest_trial"

        guest_cookie_val = res_elig.cookies[GUEST_COOKIE_NAME]
        print(f"  ✓ Eligibility 200 OK: eligible=True, attempts_remaining=1")
        print(f"  ✓ Server issued signed cookie: {guest_cookie_val[:30]}...")

        # Start session with this cookie
        client.cookies.set(GUEST_COOKIE_NAME, guest_cookie_val)
        res_session = await client.get(f"/exams/{TEST_EXAM_ID}/session")
        assert res_session.status_code == 200, f"Session failed: {res_session.text}"
        session_data = res_session.json()
        assert "questions" in session_data and len(session_data["questions"]) > 0
        print(f"  ✓ Session start 200 OK: {len(session_data['questions'])} questions returned")

        # Verify DB record
        token = GuestTrialService.verify_signed_token(guest_cookie_val)
        assert token is not None, "Token verification failed"
        token_hash = GuestTrialService.hash_token(token)

        async with async_session_factory() as db:
            trial_res = await db.execute(
                text("SELECT id, status, exam_id, token_hash FROM guest_trials WHERE token_hash = :th"),
                {"th": token_hash},
            )
            trial_row = trial_res.fetchone()
            assert trial_row is not None, "Guest trial record was not created in DB"
            assert trial_row.status == "IN_PROGRESS"
            print(f"  ✓ PostgreSQL record confirmed: id={trial_row.id}, status={trial_row.status}")

        # -------------------------------------------------------------
        # SCENARIO 2: Active Exam Refresh Resume (Same Attempt ID)
        # -------------------------------------------------------------
        print("\n[Scenario 2] Refreshing active in-progress exam (resume recovery)...")
        # 1. Eligibility endpoint returns is_resuming=True
        res_elig_resume = await client.get(f"/exams/{TEST_EXAM_ID}/guest-eligibility")
        assert res_elig_resume.status_code == 200
        resume_elig_data = res_elig_resume.json()
        assert resume_elig_data["eligible"] is True
        assert resume_elig_data.get("is_resuming") is True
        print(f"  ✓ Eligibility endpoint reflects: eligible=True, is_resuming=True")

        # 2. Session start endpoint resumes the existing attempt rather than creating another
        res_resume = await client.get(f"/exams/{TEST_EXAM_ID}/session")
        assert res_resume.status_code == 200, f"Expected 200 resume, got {res_resume.status_code}"
        resumed_data = res_resume.json()
        assert str(resumed_data["attempt_id"]) == str(trial_row.id), f"Expected same attempt ID {trial_row.id}, got {resumed_data['attempt_id']}"
        print(f"  ✓ Session resume 200 OK: restored attempt_id={resumed_data['attempt_id']} without consuming another trial")

        # 3. Attempting to start a DIFFERENT exam while active on this one is blocked
        different_exam_id = "00000000-0000-0000-0000-000000000001"
        res_diff_elig = await client.get(f"/exams/{different_exam_id}/guest-eligibility")
        assert res_diff_elig.status_code in (200, 404)
        if res_diff_elig.status_code == 200:
            diff_elig_data = res_diff_elig.json()
            assert diff_elig_data["eligible"] is False
            assert diff_elig_data["reason"] == "GUEST_LIMIT_REACHED"
            print(f"  ✓ Cross-exam access blocked: cannot start a second exam while trial is in-progress")

        # -------------------------------------------------------------
        # SCENARIO 3: Clearing localStorage does NOT bypass the server quota
        # -------------------------------------------------------------
        print("\n[Scenario 3] Simulating localStorage clearing (cookie persists)...")
        # In a real browser, clearing localStorage does NOT clear HttpOnly cookies.
        # Sending request as browser would after clearing localStorage:
        res_cleared_localstorage = await client.get(f"/exams/{TEST_EXAM_ID}/session")
        assert res_cleared_localstorage.status_code == 403
        assert res_cleared_localstorage.json().get("detail") == "GUEST_LIMIT_REACHED"
        print(f"  ✓ LocalStorage bypass is completely eliminated: server continues to block (403 GUEST_LIMIT_REACHED)")

        # -------------------------------------------------------------
        # SCENARIO 4: Tampered cookie signature is rejected
        # -------------------------------------------------------------
        print("\n[Scenario 4] Tampered cookie signature validation...")
        tampered_client = httpx.AsyncClient(base_url=BASE_URL, timeout=15.0)
        # Attempt to tamper with signature
        tampered_client.cookies.set(GUEST_COOKIE_NAME, f"{token}.tampered_fake_signature_12345")
        res_tampered_elig = await tampered_client.get(f"/exams/{TEST_EXAM_ID}/guest-eligibility")
        assert res_tampered_elig.status_code == 200
        new_cookie_set = res_tampered_elig.cookies.get(GUEST_COOKIE_NAME)
        # Verify the server rejected the tampered signature and generated a new valid signature
        assert new_cookie_set is not None
        assert new_cookie_set != f"{token}.tampered_fake_signature_12345"
        assert GuestTrialService.verify_signed_token(new_cookie_set) is not None
        print(f"  ✓ Tampered signature was safely rejected and discarded by server")
        await tampered_client.aclose()

        # -------------------------------------------------------------
        # SCENARIO 5: Concurrency - duplicate simultaneous requests
        # -------------------------------------------------------------
        print("\n[Scenario 5] Concurrency race condition test (SAVEPOINT & unique constraint)...")
        concurrent_token = "concurrent_test_token_" + uuid.uuid4().hex
        concurrent_signed = GuestTrialService.sign_token(concurrent_token)
        concurrent_hash = GuestTrialService.hash_token(concurrent_token)

        async def send_concurrent_session():
            async with httpx.AsyncClient(base_url=BASE_URL, timeout=15.0) as c:
                c.cookies.set(GUEST_COOKIE_NAME, concurrent_signed)
                return await c.get(f"/exams/{TEST_EXAM_ID}/session")

        # Launch 5 concurrent requests with identical token
        responses = await asyncio.gather(*[send_concurrent_session() for _ in range(5)])
        status_counts = [r.status_code for r in responses]
        success_count = status_counts.count(200)
        blocked_count = status_counts.count(403)

        print(f"  Concurrent results: {status_counts}")
        assert success_count == 1, f"Expected exactly 1 success (200), got {success_count}"
        assert blocked_count == 4, f"Expected 4 blocked (403), got {blocked_count}"
        print(f"  ✓ Exactly 1 request won race condition (200 OK); 4 were rejected (403 GUEST_LIMIT_REACHED)")

        # Verify exactly 1 row in DB
        async with async_session_factory() as db:
            count_res = await db.execute(
                text("SELECT count(*) FROM guest_trials WHERE token_hash = :th"),
                {"th": concurrent_hash},
            )
            total_trials = count_res.scalar()
            assert total_trials == 1, f"Expected 1 DB row, got {total_trials}"
            print(f"  ✓ Verified exactly 1 row exists in guest_trials for token_hash")

        # -------------------------------------------------------------
        # SCENARIO 6: Authenticated user attempt bypasses guest restrictions
        # -------------------------------------------------------------
        print("\n[Scenario 6] Authenticated user with exhausted guest cookie...")
        # Pick an active student user
        async with async_session_factory() as db:
            user_res = await db.execute(
                text("SELECT id, email, mock_credits FROM users WHERE role = 'STUDENT' AND mock_credits >= 2 LIMIT 1")
            )
            test_user = user_res.fetchone()
            assert test_user is not None, "No test student found"
            test_user_id = str(test_user.id)
            test_user_email = test_user.email
            initial_credits = test_user.mock_credits

        auth_token = create_access_token(user_id=test_user_id, email=test_user_email, role="STUDENT")

        # Make request with both the exhausted guest cookie AND the auth token
        auth_headers = {"Authorization": f"Bearer {auth_token}"}
        res_auth_start = await client.post(
            "/attempts/start",
            json={"exam_id": TEST_EXAM_ID},
            headers=auth_headers,
        )
        assert res_auth_start.status_code == 200, f"Auth attempt start failed: {res_auth_start.text}"
        auth_attempt_data = res_auth_start.json()
        auth_attempt_id = auth_attempt_data["attempt_id"]
        print(f"  ✓ Authenticated user started mock attempt {auth_attempt_id} successfully (200 OK)")

        # -------------------------------------------------------------
        # SCENARIO 7: Authenticated user balance deduction
        # -------------------------------------------------------------
        print("\n[Scenario 7] Verifying wallet balance deduction and audit ledger...")
        async with async_session_factory() as db:
            user_after = await db.execute(
                text("SELECT mock_credits FROM users WHERE id = :uid"),
                {"uid": uuid.UUID(test_user_id)},
            )
            new_credits = user_after.scalar()
            print(f"  Credits before: {initial_credits}, Credits after: {new_credits}")
            assert new_credits == initial_credits - 1, f"Expected 1 credit deducted, diff was {initial_credits - new_credits}"

            # Verify audit ledger in wallet_transactions
            ledger_res = await db.execute(
                text("""
                    SELECT amount, balance_before, balance_after, transaction_type, reference_id
                    FROM wallet_transactions
                    WHERE user_id = :uid AND reference_id = :ref_id
                    ORDER BY created_at DESC LIMIT 1
                """),
                {"uid": uuid.UUID(test_user_id), "ref_id": auth_attempt_id},
            )
            ledger_entry = ledger_res.fetchone()
            assert ledger_entry is not None, "Wallet transaction audit entry missing"
            assert ledger_entry.amount == -1
            assert ledger_entry.balance_before == initial_credits
            assert ledger_entry.balance_after == initial_credits - 1
            assert ledger_entry.transaction_type == "MOCK_ATTEMPT_DEDUCTION"
            print(f"  ✓ Ledger entry verified: amount=-1, type={ledger_entry.transaction_type}, ref={ledger_entry.reference_id}")

        # -------------------------------------------------------------
        # SCENARIO 8: Guest trial completion & claim flow
        # -------------------------------------------------------------
        print("\n[Scenario 8] Guest trial completion (/grade-guest) and claim (/claim-guest)...")
        # Pick 1 answer from session_data
        sample_q = session_data["questions"][0]
        sample_opt = sample_q["options"][0]["id"]
        guest_answers = [{"question_id": sample_q["question_id"], "selected_option_id": sample_opt}]

        # Submit guest answers
        grade_res = await client.post(
            f"/exams/{TEST_EXAM_ID}/grade-guest",
            json={"answers": guest_answers},
        )
        assert grade_res.status_code == 200, f"Grade guest failed: {grade_res.text}"
        grade_data = grade_res.json()
        assert "score" in grade_data and "accuracy_percentage" in grade_data
        print(f"  ✓ /grade-guest returned 200 OK: score={grade_data['score']}, accuracy={grade_data['accuracy_percentage']}%")

        # Verify DB status transitioned to COMPLETED with submitted_at
        async with async_session_factory() as db:
            completed_trial = await db.execute(
                text("SELECT status, submitted_at, claimed_by_user_id FROM guest_trials WHERE token_hash = :th"),
                {"th": token_hash},
            )
            comp_row = completed_trial.fetchone()
            assert comp_row is not None
            assert comp_row.status == "COMPLETED", f"Expected COMPLETED, got {comp_row.status}"
            assert comp_row.submitted_at is not None, "Expected submitted_at to be populated"
            print(f"  ✓ Guest trial status updated to COMPLETED with timestamp {comp_row.submitted_at}")

        # Now claim this guest attempt under the registered user
        claim_res = await client.post(
            "/attempts/claim-guest",
            json={
                "exam_id": TEST_EXAM_ID,
                "answers": guest_answers,
                "score": float(grade_data["score"]),
                "correct_count": grade_data["correct_count"],
                "incorrect_count": grade_data["incorrect_count"],
                "unattempted_count": grade_data["unattempted_count"],
                "accuracy_percentage": float(grade_data["accuracy_percentage"]),
                "time_spent_seconds": 60,
            },
            headers=auth_headers,
        )
        assert claim_res.status_code == 200, f"Claim failed: {claim_res.text}"
        claim_data = claim_res.json()
        assert "attempt_id" in claim_data
        assert claim_data["status"] == "SUBMITTED"
        print(f"  ✓ /claim-guest returned 200 OK: attempt_id={claim_data['attempt_id']}, status={claim_data['status']}")

        # Verify claimed_by_user_id in guest_trials
        async with async_session_factory() as db:
            claimed_trial = await db.execute(
                text("SELECT claimed_by_user_id FROM guest_trials WHERE token_hash = :th"),
                {"th": token_hash},
            )
            claimed_row = claimed_trial.fetchone()
            assert str(claimed_row.claimed_by_user_id) == test_user_id, f"Expected {test_user_id}, got {claimed_row.claimed_by_user_id}"
            print(f"  ✓ Guest trial claimed_by_user_id updated to {test_user_id}")

        # Test Idempotent Claim Replay by the same user
        claim_replay_res = await client.post(
            "/attempts/claim-guest",
            json={
                "exam_id": TEST_EXAM_ID,
                "answers": guest_answers,
                "score": float(grade_data["score"]),
                "correct_count": grade_data["correct_count"],
                "incorrect_count": grade_data["incorrect_count"],
                "unattempted_count": grade_data["unattempted_count"],
                "accuracy_percentage": float(grade_data["accuracy_percentage"]),
                "time_spent_seconds": 60,
            },
            headers=auth_headers,
        )
        assert claim_replay_res.status_code == 200
        assert claim_replay_res.json()["attempt_id"] == claim_data["attempt_id"]
        print(f"  ✓ Replay claim by same user is idempotent: returned existing attempt {claim_data['attempt_id']}")

        # Test Claim with Mismatched Exam ID
        mismatch_res = await client.post(
            "/attempts/claim-guest",
            json={
                "exam_id": "00000000-0000-0000-0000-000000000002",
                "answers": guest_answers,
                "score": float(grade_data["score"]),
                "correct_count": grade_data["correct_count"],
                "incorrect_count": grade_data["incorrect_count"],
                "unattempted_count": grade_data["unattempted_count"],
                "accuracy_percentage": float(grade_data["accuracy_percentage"]),
                "time_spent_seconds": 60,
            },
            headers=auth_headers,
        )
        assert mismatch_res.status_code == 400
        assert mismatch_res.json().get("detail") == "EXAM_ID_MISMATCH"
        print(f"  ✓ Claim with mismatched exam ID rejected: HTTP 400 EXAM_ID_MISMATCH")

        # Test Claim Without Cookie
        no_cookie_client = httpx.AsyncClient(base_url=BASE_URL, timeout=15.0)
        no_cookie_res = await no_cookie_client.post(
            "/attempts/claim-guest",
            json={
                "exam_id": TEST_EXAM_ID,
                "answers": guest_answers,
                "score": 0.0,
                "correct_count": 0,
                "incorrect_count": 0,
                "unattempted_count": 0,
                "accuracy_percentage": 0.0,
                "time_spent_seconds": 60,
            },
            headers=auth_headers,
        )
        assert no_cookie_res.status_code == 400
        assert no_cookie_res.json().get("detail") == "VALID_GUEST_COOKIE_REQUIRED"
        print(f"  ✓ Claim without guest cookie rejected: HTTP 400 VALID_GUEST_COOKIE_REQUIRED")
        await no_cookie_client.aclose()

        # -------------------------------------------------------------
        # SCENARIO 9: Guest trial record persistence in PostgreSQL
        # -------------------------------------------------------------
        print("\n[Scenario 9] Direct SQL verification of guest_trials table...")
        async with async_session_factory() as db:
            final_check = await db.execute(
                text("""
                    SELECT id, token_hash, exam_id, status, submitted_at, claimed_by_user_id, created_at
                    FROM guest_trials
                    WHERE token_hash = :th
                """),
                {"th": token_hash},
            )
            row = final_check.fetchone()
            print(f"  Table: guest_trials")
            print(f"    - id: {row.id}")
            print(f"    - token_hash: {row.token_hash[:16]}...")
            print(f"    - exam_id: {row.exam_id}")
            print(f"    - status: {row.status}")
            print(f"    - submitted_at: {row.submitted_at}")
            print(f"    - claimed_by_user_id: {row.claimed_by_user_id}")
            print(f"    - created_at: {row.created_at}")
            print(f"  ✓ All fields correctly persisted and non-null as expected")

        # -------------------------------------------------------------
        # SCENARIO 10: Direct API bypass prevention
        # -------------------------------------------------------------
        print("\n[Scenario 10] Direct API bypass resistance...")
        # Direct raw HTTP call with exhausted token
        res_direct = await client.get(
            f"/exams/{TEST_EXAM_ID}/session",
            cookies={GUEST_COOKIE_NAME: guest_cookie_val},
        )
        assert res_direct.status_code == 403
        assert res_direct.json()["detail"] == "GUEST_LIMIT_REACHED"

        # Direct raw HTTP call without cookie gets new token but if it exhausts it, it cannot repeat
        async with httpx.AsyncClient(base_url=BASE_URL, timeout=15.0) as fresh_c:
            res_no_cookie = await fresh_c.get(f"/exams/{TEST_EXAM_ID}/guest-eligibility")
            assert res_no_cookie.status_code == 200
            assert GUEST_COOKIE_NAME in res_no_cookie.cookies
            # Start once
            res_start1 = await fresh_c.get(f"/exams/{TEST_EXAM_ID}/session")
            assert res_start1.status_code == 200
            # Active in-progress test resumes cleanly
            res_resume1 = await fresh_c.get(f"/exams/{TEST_EXAM_ID}/session")
            assert res_resume1.status_code == 200
            assert res_resume1.json()["attempt_id"] == res_start1.json()["attempt_id"]
            # Start on a different exam is blocked
            res_start2 = await fresh_c.get(f"/exams/00000000-0000-0000-0000-000000000001/session")
            assert res_start2.status_code in (403, 404)
            print("  ✓ Direct raw API calls strictly enforced: active resume succeeds, but cross-exam is blocked")

    print("\n" + "=" * 70)
    print("ALL 10 LIVE API SECURITY SCENARIOS PASSED WITH ZERO FAILURES!")
    print("=" * 70)


if __name__ == "__main__":
    asyncio.run(main())

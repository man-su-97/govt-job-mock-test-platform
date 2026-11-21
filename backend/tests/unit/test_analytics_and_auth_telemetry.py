import unittest
import uuid
from datetime import datetime, timezone, timedelta
from unittest.mock import AsyncMock, MagicMock, patch
from fastapi import HTTPException

from app.db.models.user import User
from app.db.models.auth_event import AuthEvent
from app.db.models.attempt import ExamAttempt, AttemptResult
from app.schemas.auth import UserLoginRequest, UserSignupRequest
from app.core.security import hash_password, AuthenticatedUser
from app.api.v1.auth import login, signup
from app.api.v1.admin import (
    get_all_registered_users,
    get_admin_analytics_summary,
    get_admin_auth_events,
    AdminAnalyticsSummaryResponse,
    AdminUserItem,
)


class MockDBSession:
    def __init__(self):
        self.added = []
        self.committed = False
        self.flushed = False

    def add(self, obj):
        self.added.append(obj)

    async def flush(self):
        self.flushed = True

    async def commit(self):
        self.committed = True

    async def refresh(self, obj):
        pass

    async def rollback(self):
        pass

    async def execute(self, query):
        return MagicMock(scalar_one_or_none=MagicMock(return_value=None), scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[]))))

    async def get(self, entity, ident):
        return None


class TestAnalyticsAndAuthTelemetry(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user_id = uuid.uuid4()
        self.email = "aspirant.telemetry@example.com"
        self.password = "AspirantPass123!"
        self.hashed_pw = hash_password(self.password)

    def test_auth_event_model_creation(self):
        """Verify AuthEvent model structure and defaults."""
        event = AuthEvent(
            id=uuid.uuid4(),
            event_type="LOGIN_FAILED",
            email="failed@test.com",
            ip_address="192.168.1.100",
            failure_reason="INVALID_PASSWORD",
        )
        self.assertEqual(event.event_type, "LOGIN_FAILED")
        self.assertEqual(event.email, "failed@test.com")
        self.assertEqual(event.ip_address, "192.168.1.100")
        self.assertEqual(event.failure_reason, "INVALID_PASSWORD")

    def test_user_model_last_login_at_field(self):
        """Verify User model has last_login_at attribute."""
        now = datetime.now(timezone.utc)
        user = User(
            id=self.user_id,
            email=self.email,
            last_login_at=now,
        )
        self.assertEqual(user.last_login_at, now)

    async def test_signup_records_auth_event_and_updates_last_login_at(self):
        """Verify signup endpoint records SIGNUP_SUCCESS event and updates last_login_at."""
        db = MockDBSession()
        # Ensure user does not already exist
        db.execute = AsyncMock(
            return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=None))
        )

        mock_request = MagicMock()
        mock_request.headers.get.return_value = "203.0.113.195"
        mock_request.client.host = "203.0.113.195"

        payload = UserSignupRequest(
            email=self.email,
            password=self.password,
            phone_number="9876543210",
            full_name="Telemetry Student",
        )

        with patch("app.api.v1.auth.WalletService.initialize_user_wallet", new_callable=AsyncMock):
            res = await signup(payload, mock_request, db)

        # User and AuthEvent must have been added
        user_obj = next((x for x in db.added if isinstance(x, User)), None)
        event_obj = next((x for x in db.added if isinstance(x, AuthEvent)), None)

        self.assertIsNotNone(user_obj)
        self.assertIsNotNone(user_obj.last_login_at)
        self.assertIsNotNone(event_obj)
        self.assertEqual(event_obj.event_type, "SIGNUP_SUCCESS")
        self.assertEqual(event_obj.email, self.email)
        self.assertEqual(event_obj.ip_address, "203.0.113.195")

    async def test_login_success_records_auth_event_and_updates_last_login_at(self):
        """Verify login endpoint records LOGIN_SUCCESS event and updates last_login_at."""
        user = User(
            id=self.user_id,
            email=self.email,
            hashed_password=self.hashed_pw,
            full_name="Successful Student",
            role="STUDENT",
            preferred_language="en",
            mock_credits=25,
            created_at=datetime.now(timezone.utc),
        )

        db = MockDBSession()
        db.execute = AsyncMock(
            return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=user))
        )

        mock_request = MagicMock()
        mock_request.headers.get.return_value = "198.51.100.42"
        mock_request.client.host = "198.51.100.42"

        payload = UserLoginRequest(email=self.email, password=self.password)
        res = await login(payload, mock_request, db)

        self.assertIsNotNone(user.last_login_at)
        event_obj = next((x for x in db.added if isinstance(x, AuthEvent)), None)
        self.assertIsNotNone(event_obj)
        self.assertEqual(event_obj.event_type, "LOGIN_SUCCESS")
        self.assertEqual(event_obj.email, self.email)
        self.assertEqual(event_obj.ip_address, "198.51.100.42")

    async def test_login_failed_records_auth_event_with_failure_reason(self):
        """Verify login failure logs LOGIN_FAILED AuthEvent before raising 401."""
        user = User(
            id=self.user_id,
            email=self.email,
            hashed_password=self.hashed_pw,
            role="STUDENT",
        )

        db = MockDBSession()
        db.execute = AsyncMock(
            return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=user))
        )

        mock_request = MagicMock()
        mock_request.headers.get.return_value = "198.51.100.99"
        mock_request.client.host = "198.51.100.99"

        # Wrong password
        payload = UserLoginRequest(email=self.email, password="IncorrectPassword!")

        with self.assertRaises(HTTPException) as ctx:
            await login(payload, mock_request, db)

        self.assertEqual(ctx.exception.status_code, 401)
        event_obj = next((x for x in db.added if isinstance(x, AuthEvent)), None)
        self.assertIsNotNone(event_obj)
        self.assertEqual(event_obj.event_type, "LOGIN_FAILED")
        self.assertEqual(event_obj.failure_reason, "INVALID_PASSWORD")
        self.assertEqual(event_obj.email, self.email)

    async def test_admin_analytics_summary_kpis(self):
        """Verify GET /api/v1/admin/analytics/summary computes all 6 KPIs and returns recent events."""
        db = AsyncMock()

        # Mock sequence of scalar query executions
        db.execute = AsyncMock(side_effect=[
            MagicMock(scalar=MagicMock(return_value=150)),  # total_aspirants
            MagicMock(scalar=MagicMock(return_value=12)),   # signups_last_24h
            MagicMock(scalar=MagicMock(return_value=45)),   # signups_last_7d
            MagicMock(scalar=MagicMock(return_value=320)),  # total_attempts_submitted
            MagicMock(scalar=MagicMock(return_value=28)),   # attempts_last_24h
            MagicMock(scalar=MagicMock(return_value=3)),    # failed_logins_last_24h
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[
                AuthEvent(
                    id=uuid.uuid4(),
                    event_type="LOGIN_SUCCESS",
                    email="aspirant@wbcs.gov.in",
                    ip_address="10.0.0.1",
                    failure_reason=None,
                    created_at=datetime.now(timezone.utc),
                ),
                AuthEvent(
                    id=uuid.uuid4(),
                    event_type="LOGIN_FAILED",
                    email="failed@wbcs.gov.in",
                    ip_address="10.0.0.2",
                    failure_reason="INVALID_PASSWORD",
                    created_at=datetime.now(timezone.utc),
                ),
            ])))),
        ])

        admin_user = AuthenticatedUser(id=str(uuid.uuid4()), email="admin@parikshagrid.in", role="ADMIN")
        summary = await get_admin_analytics_summary(admin=admin_user, db=db)

        self.assertIsInstance(summary, AdminAnalyticsSummaryResponse)
        self.assertEqual(summary.total_aspirants, 150)
        self.assertEqual(summary.signups_last_24h, 12)
        self.assertEqual(summary.signups_last_7d, 45)
        self.assertEqual(summary.total_attempts_submitted, 320)
        self.assertEqual(summary.attempts_last_24h, 28)
        self.assertEqual(summary.failed_logins_last_24h, 3)
        self.assertEqual(len(summary.recent_auth_events), 2)
        self.assertEqual(summary.recent_auth_events[1].event_type, "LOGIN_FAILED")

    async def test_get_all_registered_users_includes_telemetry_metrics(self):
        """Verify GET /api/v1/admin/users returns last_login_at, avg_accuracy_pct, and failed_logins_count."""
        user = User(
            id=self.user_id,
            email=self.email,
            phone_number="9876543210",
            full_name="Aspirant Candidate",
            role="STUDENT",
            subscription_tier="FREE",
            batch_name="General 2025 Aspirant Batch",
            subscription_status="ACTIVE",
            mock_credits=23,
            created_at=datetime.now(timezone.utc) - timedelta(days=5),
            last_login_at=datetime.now(timezone.utc) - timedelta(hours=2),
        )

        db = AsyncMock()
        db.execute = AsyncMock(side_effect=[
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[user])))), # users
            MagicMock(all=MagicMock(return_value=[(self.user_id, 4)])), # attempts count
            MagicMock(all=MagicMock(return_value=[(self.user_id, 78.5)])), # avg accuracy
            MagicMock(all=MagicMock(return_value=[(self.email, 1)])), # failed logins count
        ])

        admin_user = AuthenticatedUser(id=str(uuid.uuid4()), email="admin@parikshagrid.in", role="ADMIN")
        users_list = await get_all_registered_users(admin=admin_user, db=db)

        self.assertEqual(len(users_list), 1)
        u_item = users_list[0]
        self.assertEqual(u_item.id, self.user_id)
        self.assertEqual(u_item.email, self.email)
        self.assertEqual(u_item.attempt_count, 4)
        self.assertEqual(u_item.avg_accuracy_pct, 78.5)
        self.assertEqual(u_item.failed_logins_count, 1)
        self.assertIsNotNone(u_item.last_login_at)
        self.assertTrue(u_item.is_active)

    async def test_login_rejected_for_suspended_user(self):
        """Verify suspended user (is_active=False) cannot log in and gets 403 Forbidden."""
        user = User(
            id=self.user_id,
            email=self.email,
            hashed_password=self.hashed_pw,
            full_name="Suspended Aspirant",
            role="STUDENT",
            is_active=False,
            created_at=datetime.now(timezone.utc),
        )

        db = MockDBSession()
        db.execute = AsyncMock(
            return_value=MagicMock(scalar_one_or_none=MagicMock(return_value=user))
        )

        mock_request = MagicMock()
        mock_request.headers.get.return_value = "192.0.2.1"
        mock_request.client.host = "192.0.2.1"

        payload = UserLoginRequest(email=self.email, password=self.password)
        with self.assertRaises(HTTPException) as cm:
            await login(payload, mock_request, db)

        self.assertEqual(cm.exception.status_code, 403)
        self.assertIn("suspended", cm.exception.detail.lower())

        # Verify failed auth event was added
        failed_events = [obj for obj in db.added if isinstance(obj, AuthEvent)]
        self.assertEqual(len(failed_events), 1)
        self.assertEqual(failed_events[0].event_type, "LOGIN_FAILED")
        self.assertEqual(failed_events[0].failure_reason, "ACCOUNT_SUSPENDED")

    async def test_update_user_account_status_and_activity_inspector(self):
        """Verify PUT /admin/users/{id}/status and GET /admin/users/{id}/activity endpoints."""
        from app.api.v1.admin import update_user_account_status, get_aspirant_activity, AdminUserStatusUpdateRequest

        user = User(
            id=self.user_id,
            email=self.email,
            full_name="Aspirant Under Review",
            role="STUDENT",
            is_active=True,
            created_at=datetime.now(timezone.utc),
            last_login_at=datetime.now(timezone.utc),
        )

        db = MockDBSession()
        db.get = AsyncMock(return_value=user)
        db.execute = AsyncMock(side_effect=[
            # update_user_account_status -> _build_admin_user_item:
            MagicMock(scalar=MagicMock(return_value=2)), # attempt count
            MagicMock(scalar=MagicMock(return_value=85.0)), # avg accuracy
            MagicMock(scalar=MagicMock(return_value=0)), # failed logins
            # get_aspirant_activity -> _build_admin_user_item:
            MagicMock(scalar=MagicMock(return_value=2)), # attempt count
            MagicMock(scalar=MagicMock(return_value=85.0)), # avg accuracy
            MagicMock(scalar=MagicMock(return_value=0)), # failed logins
            # get_aspirant_activity -> attempts query:
            MagicMock(all=MagicMock(return_value=[])),
            # get_aspirant_activity -> auth events query:
            MagicMock(scalars=MagicMock(return_value=MagicMock(all=MagicMock(return_value=[])))),
        ])

        admin_user = AuthenticatedUser(id=str(uuid.uuid4()), email="admin@parikshagrid.in", role="ADMIN")
        res = await update_user_account_status(
            self.user_id,
            AdminUserStatusUpdateRequest(is_active=False),
            admin=admin_user,
            db=db,
        )
        self.assertFalse(res.is_active)
        self.assertFalse(user.is_active)

        # Inspector
        activity_res = await get_aspirant_activity(self.user_id, admin=admin_user, db=db)
        self.assertEqual(activity_res.user.id, self.user_id)
        self.assertFalse(activity_res.user.is_active)


if __name__ == "__main__":
    unittest.main()

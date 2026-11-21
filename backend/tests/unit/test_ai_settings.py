import unittest
from unittest.mock import AsyncMock, patch

from app.db.models.setting import AISetting
from app.services.ai_settings_service import (
    mask_api_key,
    resolve_base_url,
    get_or_create_ai_setting,
    get_sanitized_ai_settings,
    update_ai_settings,
    get_active_ai_config,
    test_ai_connection as execute_test_ai_connection,
)


class MockDBSession:
    """Lightweight in-memory mock for AsyncSession without requiring SQLite/asyncpg drivers."""
    def __init__(self, setting=None):
        self.setting = setting
        self.added = []
        self.committed = False

    async def execute(self, stmt):
        class Result:
            def __init__(self, val):
                self.val = val
            def scalar_one_or_none(self):
                return self.val
        return Result(self.setting)

    def add(self, obj):
        self.added.append(obj)
        self.setting = obj

    async def commit(self):
        self.committed = True

    async def refresh(self, obj):
        pass

    async def rollback(self):
        pass


class TestAISettingsUnit(unittest.IsolatedAsyncioTestCase):
    def test_mask_api_key(self):
        # Standard OpenAI project key
        key1 = "sk-proj-1234567890abcdef49a2"
        masked1 = mask_api_key(key1)
        self.assertEqual(masked1, "sk-proj-••••49a2")
        self.assertNotIn("1234567890abcdef", masked1)

        # Generic long key
        key2 = "AIzaSyD1234567890abcdef1234"
        masked2 = mask_api_key(key2)
        self.assertIn("••••", masked2)
        self.assertTrue(masked2.endswith("1234"))

        # Short key
        key3 = "abc123"
        masked3 = mask_api_key(key3)
        self.assertEqual(masked3, "••••23")

        # Empty / None
        self.assertIsNone(mask_api_key(None))
        self.assertIsNone(mask_api_key(""))
        self.assertIsNone(mask_api_key("   "))

    def test_resolve_base_url(self):
        # OpenAI default
        self.assertEqual(resolve_base_url("openai"), "https://api.openai.com/v1")
        self.assertEqual(resolve_base_url("OPENAI"), "https://api.openai.com/v1")

        # Gemini OpenAI-compatible
        self.assertEqual(
            resolve_base_url("gemini"),
            "https://generativelanguage.googleapis.com/v1beta/openai",
        )

        # OpenRouter
        self.assertEqual(resolve_base_url("openrouter"), "https://openrouter.ai/api/v1")

        # Custom Base URL overrides provider default
        self.assertEqual(
            resolve_base_url("openai", "https://custom.endpoint.com/v1/"),
            "https://custom.endpoint.com/v1",
        )

    async def test_get_sanitized_ai_settings_fallback_to_env(self):
        """
        Verifies that when no key is in DB, it falls back to environment settings and masks it properly.
        """
        db = MockDBSession(setting=None)
        with patch(
            "app.services.ai_settings_service.get_env_fallback_key",
            return_value="sk-proj-envsecretkey1234",
        ):
            sanitized = await get_sanitized_ai_settings(db)
            self.assertEqual(sanitized["provider"], "openai")
            self.assertEqual(sanitized["model_name"], "gpt-4o-mini")
            self.assertTrue(sanitized["has_api_key"])
            self.assertTrue(sanitized["is_fallback_from_env"])
            self.assertIn("••••", sanitized["masked_api_key"])
            self.assertNotIn("envsecretkey", sanitized["masked_api_key"])
            # Raw API key MUST NEVER be present in the sanitized dictionary
            self.assertNotIn("api_key", sanitized)

    async def test_update_ai_settings_and_masking(self):
        """
        Verifies updating provider, model, and API key, and ensures masked key input does not overwrite.
        """
        raw_key = "sk-proj-myrealsecretkey9999"
        setting = AISetting(
            id="default",
            provider="openai",
            model_name="gpt-4o-mini",
            api_key=None,
            custom_base_url=None,
        )
        db = MockDBSession(setting=setting)

        # 1. Update with real key
        updated = await update_ai_settings(
            db=db,
            provider="gemini",
            model_name="gemini-2.5-flash",
            api_key=raw_key,
            custom_base_url="https://gemini-proxy.internal/v1",
        )
        self.assertEqual(updated["provider"], "gemini")
        self.assertEqual(updated["model_name"], "gemini-2.5-flash")
        self.assertTrue(updated["has_api_key"])
        self.assertFalse(updated["is_fallback_from_env"])
        self.assertTrue(updated["masked_api_key"].endswith("9999"))
        self.assertNotIn("myrealsecret", updated["masked_api_key"])

        # Check active config returns the actual raw key for internal pipeline use
        active_cfg = await get_active_ai_config(db)
        self.assertEqual(active_cfg["api_key"], raw_key)
        self.assertEqual(active_cfg["model_name"], "gemini-2.5-flash")
        self.assertEqual(active_cfg["provider"], "gemini")
        self.assertEqual(active_cfg["base_url"], "https://gemini-proxy.internal/v1")

        # 2. Update without passing key (or passing masked placeholder) -> key must remain unchanged
        updated2 = await update_ai_settings(
            db=db,
            provider="gemini",
            model_name="gemini-2.5-flash",
            api_key="sk-proj-••••9999",  # Admin re-submits masked placeholder
        )
        active_cfg2 = await get_active_ai_config(db)
        self.assertEqual(active_cfg2["api_key"], raw_key)  # MUST NOT be overwritten!

    async def test_ai_connection_test_mocked(self):
        """
        Verifies lightweight connection test returns success with latency on HTTP 200.
        """
        mock_resp = AsyncMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            "choices": [{"message": {"content": "pong"}}]
        }

        with patch("httpx.AsyncClient.post", return_value=mock_resp):
            res = await execute_test_ai_connection(
                provider="openai",
                model_name="gpt-4o-mini",
                api_key="sk-test-fakekey1234",
            )
            self.assertTrue(res["ok"])
            self.assertEqual(res["model"], "gpt-4o-mini")
            self.assertGreaterEqual(res["latency_ms"], 0)
            self.assertIn("verified successfully", res["message"])

    async def test_ai_connection_test_missing_key(self):
        res = await execute_test_ai_connection(
            provider="openai",
            model_name="gpt-4o-mini",
            api_key="",
        )
        self.assertFalse(res["ok"])
        self.assertIn("No API key provided", res["error"])

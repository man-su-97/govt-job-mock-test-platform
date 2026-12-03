from datetime import datetime, timezone
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from httpx import ASGITransport, AsyncClient

from app.core.config import Settings
from app.db.session import get_db
from app.main import app


VERCEL_PREVIEW_ORIGIN = (
    "https://parikshagrid-client-qt17458zu-suman-s-projects-ee55e5f1.vercel.app"
)
VERCEL_PROD_ORIGIN = "https://parikshagrid-client.vercel.app"


def _make_empty_db_override():
    mock_scalars = MagicMock()
    mock_scalars.all.return_value = []
    mock_res = MagicMock()
    mock_res.scalars.return_value = mock_scalars

    mock_db = AsyncMock()
    mock_db.execute.return_value = mock_res

    async def _override_get_db():
        yield mock_db

    return _override_get_db


@pytest.mark.asyncio
async def test_cors_preflight_and_get_promotions_active_from_vercel_preview():
    app.dependency_overrides[get_db] = _make_empty_db_override()
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            preflight_res = await client.options(
                "/api/v1/promotions/active",
                headers={
                    "Origin": VERCEL_PREVIEW_ORIGIN,
                    "Access-Control-Request-Method": "GET",
                    "Access-Control-Request-Headers": "authorization,content-type",
                },
            )
            assert preflight_res.status_code == 200
            assert preflight_res.headers.get("access-control-allow-origin") == VERCEL_PREVIEW_ORIGIN
            assert preflight_res.headers.get("access-control-allow-credentials") == "true"

            get_res = await client.get(
                "/api/v1/promotions/active?page=DASHBOARD",
                headers={"Origin": VERCEL_PREVIEW_ORIGIN},
            )
            assert get_res.status_code == 200
            assert get_res.headers.get("access-control-allow-origin") == VERCEL_PREVIEW_ORIGIN
            assert get_res.headers.get("access-control-allow-credentials") == "true"
            body = get_res.json()
            assert body["banners"] == []
            assert "server_time_utc" in body
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "origin,should_allow",
    [
        ("http://localhost:3000", True),
        ("http://127.0.0.1:3000", True),
        (VERCEL_PROD_ORIGIN, True),
        (VERCEL_PREVIEW_ORIGIN, True),
        ("https://parikshagrid.in", True),
        ("https://www.parikshagrid.in", True),
        ("https://evil-parikshagrid-client.vercel.app", False),
        ("https://parikshagrid-client.vercel.app.evil.com", False),
    ],
)
async def test_cors_allowed_and_disallowed_origins(origin: str, should_allow: bool):
    app.dependency_overrides[get_db] = _make_empty_db_override()
    try:
        transport = ASGITransport(app=app)
        async with AsyncClient(transport=transport, base_url="http://testserver") as client:
            res = await client.options(
                "/api/v1/promotions/active",
                headers={
                    "Origin": origin,
                    "Access-Control-Request-Method": "GET",
                },
            )
            if should_allow:
                assert res.status_code == 200
                assert res.headers.get("access-control-allow-origin") == origin
            else:
                assert res.headers.get("access-control-allow-origin") is None
    finally:
        app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_unhandled_500_exception_preserves_cors_headers():
    app.dependency_overrides[get_db] = _make_empty_db_override()
    try:
        with patch(
            "app.api.v1.promotions.PromotionService.get_active_banners",
            side_effect=RuntimeError("Simulated database outage"),
        ):
            transport = ASGITransport(app=app, raise_app_exceptions=False)
            async with AsyncClient(transport=transport, base_url="http://testserver") as client:
                res = await client.get(
                    "/api/v1/promotions/active",
                    headers={"Origin": VERCEL_PREVIEW_ORIGIN},
                )
                assert res.status_code == 500
                assert res.headers.get("access-control-allow-origin") == VERCEL_PREVIEW_ORIGIN
                assert res.headers.get("access-control-allow-credentials") == "true"
                assert "detail" in res.json()
    finally:
        app.dependency_overrides.clear()


def test_settings_merges_cors_origins_env_without_dropping_localhost():
    cfg = Settings(
        BACKEND_CORS_ORIGINS="https://custom-a.example.com",
        CORS_ORIGINS="https://custom-b.example.com,https://custom-a.example.com/",
    )
    allowed = cfg.allowed_cors_origins
    assert "http://localhost:3000" in allowed
    assert "http://127.0.0.1:3000" in allowed
    assert "https://custom-a.example.com" in allowed
    assert "https://custom-b.example.com" in allowed
    assert allowed.count("https://custom-a.example.com") == 1

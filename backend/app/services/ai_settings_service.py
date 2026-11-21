import logging
import os
import time
from typing import Any, Dict, Optional, Tuple
import httpx
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.models.setting import AISetting

logger = logging.getLogger("ai_settings_service")

DEFAULT_SETTING_ID = "default"
DEFAULT_PROVIDER = "openai"
DEFAULT_MODEL = "gpt-4o-mini"


def mask_api_key(key: Optional[str]) -> Optional[str]:
    """
    Safely masks an API key so that the raw secret is never exposed.
    e.g., 'sk-proj-1234567890abcdef49a2' -> 'sk-proj-••••49a2'
    """
    if not key or not isinstance(key, str):
        return None
    k = key.strip()
    if not k:
        return None
    if len(k) <= 8:
        return "••••" + k[-2:]
    if k.startswith("sk-"):
        # Keep 'sk-' + optional prefix segment, mask middle, keep last 4 chars
        parts = k.split("-")
        if len(parts) >= 3:
            prefix = f"{parts[0]}-{parts[1]}-"
            suffix = k[-4:]
            return f"{prefix}••••{suffix}"
        return f"{k[:5]}••••{k[-4:]}"
    if len(k) > 12:
        return f"{k[:4]}••••{k[-4:]}"
    return f"{k[:2]}••••{k[-2:]}"


def resolve_base_url(provider: str, custom_base_url: Optional[str] = None) -> str:
    """
    Resolves the OpenAI-compatible REST base URL for the active provider.
    """
    if custom_base_url and custom_base_url.strip():
        return custom_base_url.strip().rstrip("/")

    p = (provider or "openai").strip().lower()
    if p == "gemini":
        # Google Gemini exposes an official OpenAI-compatible endpoint
        return "https://generativelanguage.googleapis.com/v1beta/openai"
    elif p == "openrouter":
        return "https://openrouter.ai/api/v1"
    else:
        # Default OpenAI
        return "https://api.openai.com/v1"


def get_env_fallback_key(provider: str) -> str:
    """
    Resolves the fallback API key from environment / app settings.
    """
    p = (provider or "openai").strip().lower()
    if p == "gemini":
        return (
            os.getenv("GEMINI_API_KEY")
            or getattr(settings, "GEMINI_API_KEY", "")
            or ""
        ).strip()
    return (
        os.getenv("OPENAI_API_KEY")
        or getattr(settings, "OPENAI_API_KEY", "")
        or ""
    ).strip()


async def get_or_create_ai_setting(db: Optional[AsyncSession] = None) -> AISetting:
    """
    Fetches the persistent AISetting record from the database.
    If database is not provided or record does not exist, returns a default model.
    """
    if db is None:
        return AISetting(
            id=DEFAULT_SETTING_ID,
            provider=DEFAULT_PROVIDER,
            model_name=DEFAULT_MODEL,
            api_key=None,
            custom_base_url=None,
        )

    stmt = select(AISetting).where(AISetting.id == DEFAULT_SETTING_ID)
    result = await db.execute(stmt)
    setting = result.scalar_one_or_none()

    if not setting:
        setting = AISetting(
            id=DEFAULT_SETTING_ID,
            provider=DEFAULT_PROVIDER,
            model_name=DEFAULT_MODEL,
            api_key=None,
            custom_base_url=None,
        )
        db.add(setting)
        try:
            await db.commit()
            await db.refresh(setting)
        except Exception as e:
            await db.rollback()
            logger.warning("Could not auto-insert default AISetting: %s", e)

    return setting


async def get_sanitized_ai_settings(db: Optional[AsyncSession] = None) -> Dict[str, Any]:
    """
    Returns sanitized settings suitable for public/admin JSON responses.
    NEVER leaks the raw API key.
    """
    setting = await get_or_create_ai_setting(db)
    provider = setting.provider or DEFAULT_PROVIDER
    model_name = setting.model_name or DEFAULT_MODEL
    custom_base_url = setting.custom_base_url

    db_key = (setting.api_key or "").strip()
    if db_key:
        has_api_key = True
        masked_api_key = mask_api_key(db_key)
        is_fallback_from_env = False
    else:
        env_key = get_env_fallback_key(provider)
        if env_key:
            has_api_key = True
            masked_api_key = mask_api_key(env_key)
            is_fallback_from_env = True
        else:
            has_api_key = False
            masked_api_key = None
            is_fallback_from_env = False

    return {
        "provider": provider,
        "model_name": model_name,
        "custom_base_url": custom_base_url,
        "has_api_key": has_api_key,
        "masked_api_key": masked_api_key,
        "is_fallback_from_env": is_fallback_from_env,
        "base_url": resolve_base_url(provider, custom_base_url),
    }


async def update_ai_settings(
    db: AsyncSession,
    provider: Optional[str] = None,
    model_name: Optional[str] = None,
    api_key: Optional[str] = None,
    custom_base_url: Optional[str] = None,
) -> Dict[str, Any]:
    """
    Updates the system AI settings.
    Only overwrites `api_key` if a non-empty, non-masked string is submitted.
    """
    setting = await get_or_create_ai_setting(db)

    if provider is not None and provider.strip():
        setting.provider = provider.strip().lower()

    if model_name is not None and model_name.strip():
        setting.model_name = model_name.strip()

    if custom_base_url is not None:
        val = custom_base_url.strip()
        setting.custom_base_url = val if val else None

    # Only update API key if an explicit new key is provided (not empty, not masked)
    if api_key is not None:
        stripped_key = api_key.strip()
        if stripped_key and "••" not in stripped_key and "***" not in stripped_key:
            setting.api_key = stripped_key
        elif stripped_key == "__CLEAR__":
            # Special sentinel to remove DB key and fall back to env
            setting.api_key = None

    await db.commit()
    await db.refresh(setting)

    return await get_sanitized_ai_settings(db)


async def get_active_ai_config(db: Optional[AsyncSession] = None) -> Dict[str, Any]:
    """
    Resolves the active configuration for live AI calls (ingestion, translation, solutions).
    Provides provider, model_name, api_key, and base_url.
    """
    setting = await get_or_create_ai_setting(db)
    provider = (setting.provider or DEFAULT_PROVIDER).strip().lower()
    model_name = (setting.model_name or DEFAULT_MODEL).strip()
    custom_base_url = setting.custom_base_url

    # Check DB key first, fallback to env
    db_key = (setting.api_key or "").strip()
    if db_key:
        api_key = db_key
    else:
        api_key = get_env_fallback_key(provider)

    base_url = resolve_base_url(provider, custom_base_url)

    return {
        "provider": provider,
        "model_name": model_name,
        "api_key": api_key,
        "base_url": base_url,
        "custom_base_url": custom_base_url,
    }


async def test_ai_connection(
    provider: str,
    model_name: str,
    api_key: str,
    custom_base_url: Optional[str] = None,
    timeout: float = 15.0,
) -> Dict[str, Any]:
    """
    Sends a 1-token test completion request to verify provider, model, and API key authentication.
    Returns latency in milliseconds on success.
    """
    if not api_key or not api_key.strip():
        return {
            "ok": False,
            "error": f"No API key provided for {provider}. Please enter a valid API key.",
            "latency_ms": 0,
            "model": model_name,
            "provider": provider,
        }

    base_url = resolve_base_url(provider, custom_base_url)
    target_url = f"{base_url.rstrip('/')}/chat/completions"

    headers = {
        "Authorization": f"Bearer {api_key.strip()}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": model_name,
        "messages": [
            {"role": "user", "content": "ping"}
        ],
        "max_tokens": 1,
    }

    start_time = time.time()
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            res = await client.post(target_url, headers=headers, json=payload)
            latency_ms = round((time.time() - start_time) * 1000)

            if res.status_code == 200:
                return {
                    "ok": True,
                    "latency_ms": latency_ms,
                    "model": model_name,
                    "provider": provider,
                    "message": f"Connection verified successfully with {provider} ({model_name}) in {latency_ms}ms.",
                }
            else:
                err_text = res.text[:400]
                return {
                    "ok": False,
                    "error": f"Provider returned HTTP {res.status_code}: {err_text}",
                    "latency_ms": latency_ms,
                    "model": model_name,
                    "provider": provider,
                }
    except Exception as e:
        latency_ms = round((time.time() - start_time) * 1000)
        return {
            "ok": False,
            "error": f"Network/Connection error: {str(e)}",
            "latency_ms": latency_ms,
            "model": model_name,
            "provider": provider,
        }

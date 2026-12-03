import json
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


DEFAULT_CORS_ORIGINS: List[str] = [
    "http://localhost:3000",
    "http://127.0.0.1:3000",
]
DEFAULT_CORS_ORIGIN_REGEX = (
    r"^https://parikshagrid-client(-[a-z0-9-]+)?\.vercel\.app$"
    r"|^https://([a-z0-9-]+\.)?parikshagrid\.in$"
)


class Settings(BaseSettings):
    PROJECT_NAME: str = "ParikshaGrid"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"

    # Supabase / Database
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/wb_mock_db"
    SUPABASE_URL: str = "https://your-project.supabase.co"
    SUPABASE_JWT_SECRET: str = "super-secret-jwt-key-replace-in-production"
    SUPABASE_SERVICE_ROLE_KEY: str = ""
    SECRET_KEY: str = "super-secret-guest-signing-key-wbpsc-2026"

    # Guest Trial Security & Rate Limiting
    GUEST_RATE_LIMIT_ENABLED: bool = True
    GUEST_IP_HOURLY_LIMIT: int = 15  # Max guest trials initiated per IP per hour
    GUEST_IDENTITY_IP_MINUTE_LIMIT: int = 20  # Max new identities generated per IP per minute

    # CORS
    BACKEND_CORS_ORIGINS: List[str] = list(DEFAULT_CORS_ORIGINS)
    CORS_ORIGINS: List[str] = []
    CORS_ORIGIN_REGEX: str = DEFAULT_CORS_ORIGIN_REGEX

    @field_validator("BACKEND_CORS_ORIGINS", "CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            trimmed = v.strip()
            if not trimmed:
                return []
            if trimmed.startswith("["):
                parsed = json.loads(trimmed)
                if isinstance(parsed, list):
                    return [str(i).strip().rstrip("/") for i in parsed if str(i).strip()]
            return [i.strip().rstrip("/") for i in trimmed.split(",") if i.strip()]
        elif isinstance(v, list):
            return [str(i).strip().rstrip("/") for i in v if str(i).strip()]
        raise ValueError(v)

    @property
    def allowed_cors_origins(self) -> List[str]:
        """Merges default local origins, BACKEND_CORS_ORIGINS, and CORS_ORIGINS without duplicates."""
        merged: List[str] = []
        for origin in [*DEFAULT_CORS_ORIGINS, *self.BACKEND_CORS_ORIGINS, *self.CORS_ORIGINS]:
            normalized = origin.strip().rstrip("/")
            if normalized and normalized not in merged:
                merged.append(normalized)
        return merged

    # AI Model Providers (Gemini / OpenAI gpt-4o-mini)
    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    LLM_PROVIDER: str = "auto"  # "openai", "gemini", or "auto" (prioritizes active key)

    # Payment Gateway (Razorpay)
    RAZORPAY_KEY_ID: str = ""
    RAZORPAY_KEY_SECRET: str = ""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env", "/app/.env"),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()

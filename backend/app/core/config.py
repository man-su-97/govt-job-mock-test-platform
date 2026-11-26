from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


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
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    @field_validator("BACKEND_CORS_ORIGINS", mode="before")
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str) and not v.startswith("["):
            return [i.strip() for i in v.split(",")]
        elif isinstance(v, (list, str)):
            return v  # type: ignore
        raise ValueError(v)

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

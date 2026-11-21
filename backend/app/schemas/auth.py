import re
import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, field_validator


class UserProfileResponse(BaseModel):
    id: uuid.UUID
    email: str
    phone_number: Optional[str] = None
    full_name: str | None = None
    role: str
    preferred_language: str = "en"
    mock_credits: int = 25
    last_login_at: Optional[datetime] = None
    is_active: Optional[bool] = True
    created_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class UserProfileUpdate(BaseModel):
    full_name: str | None = None
    phone_number: str | None = None
    preferred_language: str | None = None


class UserLoginRequest(BaseModel):
    email: str
    password: str


class UserSignupRequest(BaseModel):
    email: str
    password: str
    phone_number: str
    full_name: Optional[str] = None
    preferred_language: str = "en"

    @field_validator("phone_number")
    @classmethod
    def validate_phone_number(cls, v: str) -> str:
        if not v or not v.strip():
            raise ValueError("Phone number is required.")
        clean = re.sub(r"[\s\-\+]", "", v.strip())
        if clean.startswith("91") and len(clean) == 12:
            clean = clean[2:]
        if not re.fullmatch(r"^[6-9]\d{9}$", clean):
            raise ValueError("Phone number must be a valid 10-digit mobile number.")
        return clean


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserProfileResponse

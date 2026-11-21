import hashlib
import os
import uuid
from datetime import datetime, timedelta, timezone
from typing import Optional
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

try:
    from passlib.context import CryptContext
    pwd_context: Optional[CryptContext] = CryptContext(schemes=["bcrypt"], deprecated="auto")
except ImportError:
    pwd_context = None

try:
    import bcrypt
except ImportError:
    bcrypt = None

from app.core.config import settings

security_bearer = HTTPBearer(auto_error=False)

LEGACY_SALT = "wb_mock_salt_2026"


def legacy_sha256_hash(password: str) -> str:
    """Computes the legacy salted SHA-256 hash for backward compatibility."""
    return hashlib.sha256((password + LEGACY_SALT).encode("utf-8")).hexdigest()


def is_legacy_hash(hashed_password: str) -> bool:
    """Checks whether a stored hash is using the legacy SHA-256 format rather than bcrypt."""
    if not hashed_password:
        return False
    return not (
        hashed_password.startswith("$2b$")
        or hashed_password.startswith("$2a$")
        or hashed_password.startswith("$2y$")
    )


def hash_password(password: str) -> str:
    """Hashes passwords using industry-standard bcrypt with zero-downtime fallbacks."""
    if bcrypt is not None:
        try:
            return bcrypt.hashpw(password[:72].encode("utf-8"), bcrypt.gensalt()).decode("utf-8")
        except Exception:
            pass
    if pwd_context is not None:
        try:
            return pwd_context.hash(password)
        except Exception:
            pass
    return legacy_sha256_hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    """
    Verifies passwords with zero downtime:
    1. Checks standard bcrypt hash via native bcrypt or passlib.
    2. Falls back to legacy salted SHA-256 for accounts created prior to the bcrypt migration.
    """
    if not hashed_password:
        return False

    if is_legacy_hash(hashed_password):
        return legacy_sha256_hash(plain_password) == hashed_password

    if bcrypt is not None:
        try:
            return bcrypt.checkpw(plain_password[:72].encode("utf-8"), hashed_password.encode("utf-8"))
        except Exception:
            pass

    if pwd_context is not None:
        try:
            return pwd_context.verify(plain_password, hashed_password)
        except Exception:
            pass

    return legacy_sha256_hash(plain_password) == hashed_password


def create_access_token(user_id: str, email: str, role: str = "STUDENT") -> str:
    now = datetime.now(timezone.utc)
    payload = {
        "sub": user_id,
        "email": email,
        "app_metadata": {"role": role},
        "iat": now,
        "exp": now + timedelta(days=7),
    }
    return jwt.encode(payload, settings.SUPABASE_JWT_SECRET, algorithm="HS256")


class AuthenticatedUser(BaseModel):
    id: str
    email: str
    role: str = "STUDENT"
    is_authenticated: bool = True


async def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> AuthenticatedUser:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in or create an account to start this exam.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    try:
        payload = jwt.decode(
            token,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        user_id = payload.get("sub")
        email = payload.get("email", "")
        role = payload.get("app_metadata", {}).get("role") or payload.get("role") or "STUDENT"

        if not user_id:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid token: missing subject",
            )

        return AuthenticatedUser(id=user_id, email=email, role=role)
    except jwt.PyJWTError as e:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Token verification failed: {str(e)}",
            headers={"WWW-Authenticate": "Bearer"},
        )


async def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_bearer),
) -> Optional[AuthenticatedUser]:
    """Resolves authenticated user if Bearer token present and valid, else returns None."""
    if not credentials or not credentials.credentials:
        return None
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.SUPABASE_JWT_SECRET,
            algorithms=["HS256"],
            options={"verify_aud": False},
        )
        user_id = payload.get("sub")
        email = payload.get("email", "")
        role = payload.get("app_metadata", {}).get("role") or payload.get("role") or "STUDENT"
        if not user_id:
            return None
        return AuthenticatedUser(id=user_id, email=email, role=role)
    except jwt.PyJWTError:
        return None


async def get_current_admin(
    user: AuthenticatedUser = Depends(get_current_user),
) -> AuthenticatedUser:
    if user.role not in ["ADMIN", "MODERATOR"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrative privileges required. Please log in through the admin console.",
        )
    return user

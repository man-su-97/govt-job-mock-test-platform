import hashlib
import hmac
import secrets
import time
import uuid
from datetime import timedelta
from typing import Dict, List, Optional, Tuple
from fastapi import HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.base import utc_now
from app.db.models.guest import GuestTrial

GUEST_COOKIE_NAME = "wb_guest_trial"
GUEST_COOKIE_MAX_AGE = 365 * 24 * 3600  # 1 year in seconds


class GuestTrialService:
    # In-memory sliding window cache for anonymous identity creation rate limiting
    _ip_identity_history: Dict[str, List[float]] = {}

    @staticmethod
    def get_client_ip(request: Request) -> str:
        """Extracts client IP considering X-Forwarded-For headers from proxies."""
        forwarded = request.headers.get("x-forwarded-for")
        if forwarded:
            return forwarded.split(",")[0].strip()
        if request.client and request.client.host:
            return request.client.host
        return "127.0.0.1"

    @classmethod
    def check_ip_identity_rate_limit(cls, client_ip: str) -> None:
        """
        Limits how many fresh guest identities (new unsigned requests)
        a single IP can request per minute.
        Prevents automated bot scraping and rapid cookie generation loops.
        """
        if not getattr(settings, "GUEST_RATE_LIMIT_ENABLED", True):
            return
        limit = getattr(settings, "GUEST_IDENTITY_IP_MINUTE_LIMIT", 20)
        now = time.time()
        window = 60.0  # 1 minute

        history = cls._ip_identity_history.setdefault(client_ip, [])
        # Prune timestamps older than window
        cls._ip_identity_history[client_ip] = [t for t in history if now - t < window]

        if len(cls._ip_identity_history[client_ip]) >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="TOO_MANY_GUEST_REQUESTS",
                headers={"Retry-After": "60"},
            )
        cls._ip_identity_history[client_ip].append(now)

    @classmethod
    async def check_ip_trial_rate_limit(cls, db: AsyncSession, client_ip: Optional[str]) -> None:
        """
        Limits how many new guest trials can be initiated from the same IP within 1 hour.
        Secondary abuse mitigation using indexed (ip_address, created_at).
        Does NOT permanently block users just because they share a public/carrier-grade IP.
        """
        if not getattr(settings, "GUEST_RATE_LIMIT_ENABLED", True) or not client_ip:
            return
        limit = getattr(settings, "GUEST_IP_HOURLY_LIMIT", 15)
        one_hour_ago = utc_now() - timedelta(hours=1)

        count_query = select(func.count(GuestTrial.id)).where(
            GuestTrial.ip_address == client_ip,
            GuestTrial.created_at >= one_hour_ago,
        )
        count_res = await db.execute(count_query)
        trials_count = count_res.scalar() or 0

        if trials_count >= limit:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="IP_HOURLY_GUEST_LIMIT_REACHED",
                headers={"Retry-After": "3600"},
            )

    @classmethod
    def _get_secret_key(cls) -> str:
        return getattr(settings, "SECRET_KEY", None) or settings.SUPABASE_JWT_SECRET

    @classmethod
    def sign_token(cls, token: str) -> str:
        """Signs a raw token with HMAC-SHA256 using application SECRET_KEY."""
        secret = cls._get_secret_key()
        sig = hmac.new(secret.encode(), token.encode(), hashlib.sha256).hexdigest()
        return f"{token}.{sig}"

    @classmethod
    def verify_signed_token(cls, raw_cookie_val: Optional[str]) -> Optional[str]:
        """
        Validates signed cookie token format and signature in constant time.
        Returns the raw token if valid, None if missing, malformed, or tampered.
        """
        if not raw_cookie_val or "." not in raw_cookie_val:
            return None
        parts = raw_cookie_val.split(".", 1)
        if len(parts) != 2:
            return None
        token, signature = parts
        secret = cls._get_secret_key()
        expected_sig = hmac.new(secret.encode(), token.encode(), hashlib.sha256).hexdigest()
        if not hmac.compare_digest(expected_sig, signature):
            return None
        return token

    @staticmethod
    def hash_token(token: str) -> str:
        """Returns SHA-256 hash of the token for database storage and indexing."""
        return hashlib.sha256(token.encode()).hexdigest()

    @classmethod
    def set_guest_cookie(cls, response: Response, request: Request, token: str) -> None:
        """Attaches signed HttpOnly, SameSite=Lax cookie to the HTTP response."""
        signed_val = cls.sign_token(token)
        is_secure = request.url.is_secure or request.headers.get("x-forwarded-proto") == "https"
        response.set_cookie(
            key=GUEST_COOKIE_NAME,
            value=signed_val,
            max_age=GUEST_COOKIE_MAX_AGE,
            httponly=True,
            samesite="lax",
            secure=is_secure,
            path="/",
        )

    @classmethod
    def get_or_create_guest_identity(
        cls, request: Request, response: Optional[Response] = None
    ) -> Tuple[str, str, bool]:
        """
        Resolves guest identity from signed cookie, or generates a fresh one.
        Returns (raw_token, token_hash, is_new).
        If is_new and response is provided, sets the signed cookie on the response.
        Applies IP-based burst rate limiting when generating new identities.
        """
        raw_cookie = request.cookies.get(GUEST_COOKIE_NAME)
        valid_token = cls.verify_signed_token(raw_cookie)
        if valid_token:
            return valid_token, cls.hash_token(valid_token), False

        # Enforce rate limit on generating fresh anonymous guest identities
        client_ip = cls.get_client_ip(request)
        cls.check_ip_identity_rate_limit(client_ip)

        # Fresh cryptographically secure token
        new_token = secrets.token_urlsafe(32)
        token_hash = cls.hash_token(new_token)
        if response:
            cls.set_guest_cookie(response, request, new_token)
        return new_token, token_hash, True

    @classmethod
    async def check_guest_eligibility(
        cls, db: AsyncSession, token_hash: str, target_exam_id: Optional[uuid.UUID] = None
    ) -> Tuple[bool, Optional[GuestTrial], bool]:
        """
        Checks whether the guest identity has an active or completed trial.
        Returns (eligible: bool, existing_trial: Optional[GuestTrial], is_resuming: bool).
        If target_exam_id is provided and the existing trial is IN_PROGRESS for that exact exam,
        is_resuming is True and eligible is True so the guest can safely resume after refresh.
        """
        query = select(GuestTrial).where(GuestTrial.token_hash == token_hash)
        res = await db.execute(query)
        existing = res.scalar_one_or_none()
        if not existing:
            return True, None, False

        # Active attempt on the same exam is eligible to be resumed without consuming quota
        if existing.status == "IN_PROGRESS" and target_exam_id and existing.exam_id == target_exam_id:
            return True, existing, True

        # Completed, or active on a different exam: trial quota is already consumed
        return False, existing, False

    @classmethod
    async def start_or_resume_guest_trial(
        cls,
        db: AsyncSession,
        token_hash: str,
        exam_id: uuid.UUID,
        client_ip: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> Tuple[GuestTrial, bool]:
        """
        Atomically begins a guest trial or resumes an active IN_PROGRESS trial for the same exam.
        Returns (trial: GuestTrial, is_resumed: bool).
        Raises HTTP 403 with detail='GUEST_LIMIT_REACHED' if already used on another exam or completed.
        Raises HTTP 429 with detail='IP_HOURLY_GUEST_LIMIT_REACHED' if IP limit exceeded.
        """
        eligible, existing, is_resuming = await cls.check_guest_eligibility(
            db, token_hash, target_exam_id=exam_id
        )
        if is_resuming and existing:
            return existing, True

        if not eligible:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="GUEST_LIMIT_REACHED",
            )

        # Enforce IP hourly rate limit on creating a brand new guest trial
        await cls.check_ip_trial_rate_limit(db, client_ip)

        trial = GuestTrial(
            id=uuid.uuid4(),
            token_hash=token_hash,
            exam_id=exam_id,
            status="IN_PROGRESS",
            ip_address=client_ip,
            user_agent=user_agent[:512] if user_agent else None,
        )

        try:
            async with db.begin_nested():
                db.add(trial)
                await db.flush()
        except IntegrityError:
            # Race condition: concurrent request with same token already inserted
            eligible, existing, is_resuming = await cls.check_guest_eligibility(
                db, token_hash, target_exam_id=exam_id
            )
            if is_resuming and existing:
                return existing, True
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="GUEST_LIMIT_REACHED",
            )

        return trial, False

    @classmethod
    async def start_guest_trial(
        cls,
        db: AsyncSession,
        token_hash: str,
        exam_id: uuid.UUID,
        client_ip: Optional[str] = None,
        user_agent: Optional[str] = None,
    ) -> GuestTrial:
        """Backward-compatible wrapper returning the started or resumed GuestTrial."""
        trial, _ = await cls.start_or_resume_guest_trial(
            db=db,
            token_hash=token_hash,
            exam_id=exam_id,
            client_ip=client_ip,
            user_agent=user_agent,
        )
        return trial

    @classmethod
    async def complete_guest_trial(
        cls, db: AsyncSession, token_hash: str
    ) -> Optional[GuestTrial]:
        """Marks an active guest trial as COMPLETED upon submission."""
        query = select(GuestTrial).where(GuestTrial.token_hash == token_hash)
        res = await db.execute(query)
        trial = res.scalar_one_or_none()
        if trial and trial.status == "IN_PROGRESS":
            trial.status = "COMPLETED"
            trial.submitted_at = utc_now()
            await db.flush()
        return trial

    @classmethod
    async def claim_guest_trial(
        cls,
        db: AsyncSession,
        token_hash: str,
        user_id: uuid.UUID,
        expected_exam_id: Optional[uuid.UUID] = None,
    ) -> GuestTrial:
        """
        Validates and links completed guest trial to the registered student user account.
        Rejects missing trial, exam mismatches, or already claimed trials.
        Idempotent if re-claimed by the exact same user.
        """
        query = select(GuestTrial).where(GuestTrial.token_hash == token_hash)
        res = await db.execute(query)
        trial = res.scalar_one_or_none()
        if not trial:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="GUEST_TRIAL_NOT_FOUND",
            )

        if expected_exam_id and trial.exam_id != expected_exam_id:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="EXAM_ID_MISMATCH",
            )

        if trial.claimed_by_user_id is not None:
            if trial.claimed_by_user_id == user_id:
                # Idempotent re-claim by same user
                return trial
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="TRIAL_ALREADY_CLAIMED",
            )

        trial.claimed_by_user_id = user_id
        if trial.status != "COMPLETED":
            trial.status = "COMPLETED"
            trial.submitted_at = trial.submitted_at or utc_now()
        await db.flush()
        return trial

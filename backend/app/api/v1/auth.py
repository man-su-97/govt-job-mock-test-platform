import uuid
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import (
    AuthenticatedUser,
    create_access_token,
    get_current_user,
    hash_password,
    is_legacy_hash,
    verify_password,
)
from app.db.base import utc_now
from app.db.models.user import User
from app.db.models.auth_event import AuthEvent
from app.db.session import get_db
from app.services.wallet_service import WalletService
from app.schemas.auth import (
    AuthTokenResponse,
    UserLoginRequest,
    UserProfileResponse,
    UserProfileUpdate,
    UserSignupRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/signup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def signup(
    payload: UserSignupRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    # Check if user already exists
    res = await db.execute(select(User).where(User.email == payload.email.lower().strip()))
    if res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    now = utc_now()
    user = User(
        id=uuid.uuid4(),
        email=payload.email.lower().strip(),
        phone_number=payload.phone_number.strip(),
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        role="STUDENT",
        preferred_language=payload.preferred_language or "en",
        mock_credits=0,
        last_login_at=now,
        is_active=True,
        created_at=now,
    )
    db.add(user)
    await db.flush()

    # Atomically initialize wallet with welcome promotional grant (25 credits)
    await WalletService.initialize_user_wallet(db, user_id=user.id, initial_credits=25)

    # Record signup auth event
    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else None)
    try:
        event = AuthEvent(
            id=uuid.uuid4(),
            event_type="SIGNUP_SUCCESS",
            email=user.email,
            ip_address=client_ip,
            created_at=now,
        )
        db.add(event)
    except Exception:
        pass

    await db.commit()
    await db.refresh(user)

    token = create_access_token(str(user.id), user.email, user.role)
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserProfileResponse.model_validate(user),
    )


@router.post("/login", response_model=AuthTokenResponse)
async def login(
    payload: UserLoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    email = payload.email.lower().strip()
    client_ip = request.headers.get("x-forwarded-for", "").split(",")[0].strip() or (request.client.host if request.client else None)
    now = utc_now()

    res = await db.execute(select(User).where(User.email == email))
    user = res.scalar_one_or_none()

    if not user or user.hashed_password is None:
        try:
            event = AuthEvent(
                id=uuid.uuid4(),
                event_type="LOGIN_FAILED",
                email=email,
                ip_address=client_ip,
                failure_reason="USER_NOT_FOUND",
                created_at=now,
            )
            db.add(event)
            await db.commit()
        except Exception:
            await db.rollback()

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if getattr(user, "is_active", None) is False:
        try:
            event = AuthEvent(
                id=uuid.uuid4(),
                event_type="LOGIN_FAILED",
                email=email,
                ip_address=client_ip,
                failure_reason="ACCOUNT_SUSPENDED",
                created_at=now,
            )
            db.add(event)
            await db.commit()
        except Exception:
            await db.rollback()

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account has been suspended. Please contact support@parikshagrid.in.",
        )

    if not verify_password(payload.password, user.hashed_password):
        try:
            event = AuthEvent(
                id=uuid.uuid4(),
                event_type="LOGIN_FAILED",
                email=email,
                ip_address=client_ip,
                failure_reason="INVALID_PASSWORD",
                created_at=now,
            )
            db.add(event)
            await db.commit()
        except Exception:
            await db.rollback()

        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    # Seamless zero-downtime bcrypt upgrade if user is still on legacy SHA-256 hash
    if is_legacy_hash(user.hashed_password):
        user.hashed_password = hash_password(payload.password)

    user.last_login_at = now
    try:
        event = AuthEvent(
            id=uuid.uuid4(),
            event_type="LOGIN_SUCCESS",
            email=email,
            ip_address=client_ip,
            created_at=now,
        )
        db.add(event)
    except Exception:
        pass

    await db.commit()
    await db.refresh(user)

    token = create_access_token(str(user.id), user.email, user.role)
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserProfileResponse.model_validate(user),
    )


@router.get("/me", response_model=UserProfileResponse)
async def get_my_profile(
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_uuid = uuid.UUID(current_user.id)
    user = await db.get(User, user_uuid)
    if not user:
        user = User(
            id=user_uuid,
            email=current_user.email,
            role=current_user.role,
            preferred_language="en",
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
    return user


@router.patch("/me", response_model=UserProfileResponse)
async def update_my_profile(
    payload: UserProfileUpdate,
    current_user: AuthenticatedUser = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    user_uuid = uuid.UUID(current_user.id)
    user = await db.get(User, user_uuid)
    if not user:
        user = User(
            id=user_uuid,
            email=current_user.email,
            role=current_user.role,
            preferred_language=payload.preferred_language or "en",
            full_name=payload.full_name,
        )
        db.add(user)
    else:
        if payload.full_name is not None:
            user.full_name = payload.full_name
        if payload.phone_number is not None:
            user.phone_number = payload.phone_number
        if payload.preferred_language is not None:
            user.preferred_language = payload.preferred_language
    await db.commit()
    await db.refresh(user)
    return user

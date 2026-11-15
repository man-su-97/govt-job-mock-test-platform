import uuid
from fastapi import APIRouter, Depends, HTTPException, status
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
from app.db.session import get_db
from app.schemas.auth import (
    AuthTokenResponse,
    UserLoginRequest,
    UserProfileResponse,
    UserProfileUpdate,
    UserSignupRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/signup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: UserSignupRequest, db: AsyncSession = Depends(get_db)):
    # Check if user already exists
    res = await db.execute(select(User).where(User.email == payload.email.lower().strip()))
    if res.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An account with this email address already exists.",
        )

    user = User(
        id=uuid.uuid4(),
        email=payload.email.lower().strip(),
        phone_number=payload.phone_number.strip(),
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        role="STUDENT",
        preferred_language=payload.preferred_language or "en",
        mock_credits=20,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(str(user.id), user.email, user.role)
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        user=UserProfileResponse.model_validate(user),
    )


@router.post("/login", response_model=AuthTokenResponse)
async def login(payload: UserLoginRequest, db: AsyncSession = Depends(get_db)):
    email = payload.email.lower().strip()
    res = await db.execute(select(User).where(User.email == email))
    user = res.scalar_one_or_none()

    if not user or user.hashed_password is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not verify_password(payload.password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    # Seamless zero-downtime bcrypt upgrade if user is still on legacy SHA-256 hash
    if is_legacy_hash(user.hashed_password):
        user.hashed_password = hash_password(payload.password)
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
        if payload.preferred_language is not None:
            user.preferred_language = payload.preferred_language
    await db.commit()
    await db.refresh(user)
    return user

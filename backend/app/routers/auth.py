from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..config import settings
from ..deps import CurrentUser, SessionDep
from ..models import RefreshToken, User
from ..schemas import (
    AuthResult,
    LoginRequest,
    RefreshRequest,
    TokenPair,
    UserRead,
)
from ..security import (
    create_access_token,
    hash_refresh_token,
    new_refresh_token,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])


def _issue_tokens(
    user: User, session_refresh: RefreshToken | None = None
) -> tuple[TokenPair, RefreshToken]:
    access = create_access_token(str(user.id), user.role)
    raw, digest, expires = new_refresh_token()
    record = RefreshToken(
        user_id=user.id,
        token_hash=digest,
        expires_at=expires,
    )
    if session_refresh is not None:
        record = session_refresh
        record.token_hash = digest
        record.expires_at = expires
        record.revoked_at = None
    pair = TokenPair(
        access_token=access,
        refresh_token=raw,
        expires_in=settings.access_token_minutes * 60,
    )
    return pair, record


@router.post("/login", response_model=AuthResult)
async def login(payload: LoginRequest, session: SessionDep):
    email = payload.email.strip().lower()
    user = (
        await session.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()

    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email atau kata sandi belum sesuai.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akses akun ini sudah dinonaktifkan.",
        )

    pair, record = _issue_tokens(user)
    user.last_active = datetime.now(timezone.utc)
    session.add(record)
    await session.commit()
    await session.refresh(user)

    return AuthResult(
        **pair.model_dump(),
        user=UserRead.from_model(user),
    )


@router.post("/refresh", response_model=AuthResult)
async def refresh(payload: RefreshRequest, session: SessionDep):
    digest = hash_refresh_token(payload.refresh_token)
    record = (
        await session.execute(
            select(RefreshToken).where(RefreshToken.token_hash == digest)
        )
    ).scalar_one_or_none()

    now = datetime.now(timezone.utc)
    if (
        record is None
        or record.revoked_at is not None
        or record.expires_at <= now
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesi sudah berakhir. Silakan masuk ulang.",
        )

    user = await session.get(User, record.user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Akun tidak tersedia.",
        )

    pair, updated = _issue_tokens(user, session_refresh=record)
    session.add(updated)
    await session.commit()

    return AuthResult(**pair.model_dump(), user=UserRead.from_model(user))


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(payload: RefreshRequest, session: SessionDep):
    digest = hash_refresh_token(payload.refresh_token)
    record = (
        await session.execute(
            select(RefreshToken).where(RefreshToken.token_hash == digest)
        )
    ).scalar_one_or_none()
    if record is not None and record.revoked_at is None:
        record.revoked_at = datetime.now(timezone.utc)
        await session.commit()
    return None


@router.get("/me", response_model=UserRead)
async def me(user: CurrentUser):
    return UserRead.from_model(user)

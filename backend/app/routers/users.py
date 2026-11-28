from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from ..config import settings
from ..deps import AdminOnly, CurrentUser, SessionDep
from ..models import Activity, User
from ..schemas import ActivityRead, UserCreate, UserRead, UserUpdate
from ..security import hash_password
from ..services import activity

router = APIRouter(tags=["users"])

TINTS = ["teal", "ochre", "rose"]


@router.get("/users", response_model=list[UserRead])
async def list_users(session: SessionDep, user: CurrentUser):
    users = (
        await session.execute(select(User).order_by(User.created_at.asc()))
    ).scalars().all()
    return [UserRead.from_model(u) for u in users]


@router.post("/users", response_model=UserRead, status_code=status.HTTP_201_CREATED)
async def create_user(payload: UserCreate, session: SessionDep, actor: AdminOnly):
    email = payload.email.strip().lower()
    existing = (
        await session.execute(select(User).where(User.email == email))
    ).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Email sudah terdaftar.",
        )

    count = (await session.execute(select(User))).scalars().all()
    tint = TINTS[len(count) % len(TINTS)]

    user = User(
        full_name=payload.name,
        email=email,
        password_hash=hash_password(settings.demo_password),
        role=payload.role,
        is_active=True,
        tint=tint,
    )
    session.add(user)
    await session.flush()
    session.add(
        activity(
            actor_id=actor.id,
            kind="user",
            message=f"Mengundang {user.full_name}",
            detail=f"Peran {user.role}",
        )
    )
    await session.commit()
    await session.refresh(user)
    return UserRead.from_model(user)


@router.patch("/users/{user_id}", response_model=UserRead)
async def update_user(
    user_id: str,
    payload: UserUpdate,
    session: SessionDep,
    actor: AdminOnly,
):
    try:
        import uuid

        uid = uuid.UUID(user_id)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengguna tidak ditemukan.",
        ) from None

    user = await session.get(User, uid)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pengguna tidak ditemukan.",
        )

    if payload.role is not None and payload.role != user.role:
        previous = user.role
        user.role = payload.role
        session.add(
            activity(
                actor_id=actor.id,
                kind="user",
                message=f"Mengubah peran {user.full_name}",
                detail=f"Peran {previous} → {payload.role}",
            )
        )

    if payload.active is not None and payload.active != user.is_active:
        if user.id == actor.id and not payload.active:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Anda tidak bisa menonaktifkan akun yang sedang dipakai.",
            )
        user.is_active = payload.active
        session.add(
            activity(
                actor_id=actor.id,
                kind="user",
                message=(
                    f"{'Menonaktifkan' if not payload.active else 'Mengaktifkan'} "
                    f"{user.full_name}"
                ),
                detail=(
                    "Akses masuk dicabut"
                    if not payload.active
                    else "Akses masuk dipulihkan"
                ),
            )
        )

    await session.commit()
    await session.refresh(user)
    return UserRead.from_model(user)


@router.get("/activities", response_model=list[ActivityRead])
async def list_activities(
    session: SessionDep, user: CurrentUser, limit: int = 40
):
    limit = max(1, min(limit, 200))
    rows = (
        await session.execute(
            select(Activity).order_by(Activity.at.desc()).limit(limit)
        )
    ).scalars().all()
    return [ActivityRead.from_model(a) for a in rows]

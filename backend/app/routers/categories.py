from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from ..deps import AdminOrWarehouse, CurrentUser, SessionDep
from ..models import Category, Product
from ..schemas import CategoryCreate, CategoryRead, CategoryUpdate
from ..services import activity

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryRead])
async def list_categories(session: SessionDep, user: CurrentUser):
    categories = (
        await session.execute(select(Category).order_by(Category.name.asc()))
    ).scalars().all()
    return [CategoryRead.from_model(c) for c in categories]


async def _ensure_unique_name(session, name: str, exclude: int | None = None):
    stmt = select(Category).where(
        func.lower(Category.name) == name.strip().lower()
    )
    if exclude is not None:
        stmt = stmt.where(Category.id != exclude)
    if (await session.execute(stmt)).scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Nama kategori sudah ada.",
        )


@router.post("", response_model=CategoryRead, status_code=status.HTTP_201_CREATED)
async def create_category(
    payload: CategoryCreate, session: SessionDep, actor: AdminOrWarehouse
):
    await _ensure_unique_name(session, payload.name)
    category = Category(
        name=payload.name, description=payload.description.strip()
    )
    session.add(category)
    await session.flush()
    session.add(
        activity(
            actor_id=actor.id,
            kind="category",
            message=f"Menambahkan kategori {category.name}",
            detail="Kategori siap dipakai di master produk",
        )
    )
    await session.commit()
    await session.refresh(category)
    return CategoryRead.from_model(category)


@router.put("/{category_id}", response_model=CategoryRead)
async def update_category(
    category_id: int,
    payload: CategoryUpdate,
    session: SessionDep,
    actor: AdminOrWarehouse,
):
    category = await session.get(Category, category_id)
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kategori tidak ditemukan.",
        )
    await _ensure_unique_name(session, payload.name, exclude=category.id)
    category.name = payload.name
    category.description = payload.description.strip()
    session.add(
        activity(
            actor_id=actor.id,
            kind="category",
            message=f"Memperbarui kategori {category.name}",
            detail="Nama dan deskripsi kategori diperbarui",
        )
    )
    await session.commit()
    await session.refresh(category)
    return CategoryRead.from_model(category)


@router.delete("/{category_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    category_id: int, session: SessionDep, actor: AdminOrWarehouse
):
    category = await session.get(Category, category_id)
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Kategori tidak ditemukan.",
        )
    in_use = (
        await session.execute(
            select(func.count())
            .select_from(Product)
            .where(Product.category_id == category_id)
        )
    ).scalar_one()
    if in_use:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Kategori masih dipakai produk dan tidak bisa dihapus.",
        )
    await session.delete(category)
    await session.commit()
    return None

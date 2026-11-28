import uuid
from datetime import datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, or_, select

from ..deps import AdminOnly, AdminOrWarehouse, CurrentUser, SessionDep
from ..models import Category, Product, StockTransaction
from ..schemas import ProductCreate, ProductRead, ProductUpdate
from ..services import activity, money, total_of

router = APIRouter(prefix="/products", tags=["products"])

STOCK_STATUS_FILTERS = {"aman", "menipis", "habis", "perhatian", "arsip"}


def _status_of(product: Product) -> str:
    if not product.is_active:
        return "arsip"
    if product.current_stock == 0:
        return "habis"
    if product.current_stock <= product.min_stock:
        return "menipis"
    return "aman"


@router.get("", response_model=list[ProductRead])
async def list_products(
    session: SessionDep,
    user: CurrentUser,
    search: str | None = Query(default=None, max_length=100),
    category_id: int | None = Query(default=None),
    stock_status: str | None = Query(default=None),
    include_archived: bool = Query(default=True),
):
    if stock_status and stock_status not in STOCK_STATUS_FILTERS:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Filter status stok tidak dikenal.",
        )

    stmt = select(Product)
    if not include_archived:
        stmt = stmt.where(Product.is_active.is_(True))
    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)
    if search:
        term = f"%{search.strip().lower()}%"
        stmt = stmt.where(
            or_(
                func.lower(Product.name).like(term),
                func.lower(Product.sku).like(term),
            )
        )

    stmt = stmt.order_by(Product.updated_at.desc(), Product.name.asc())
    products = (await session.execute(stmt)).scalars().all()

    if stock_status:
        if stock_status == "perhatian":
            products = [
                p
                for p in products
                if p.is_active and p.current_stock <= p.min_stock
            ]
        else:
            products = [p for p in products if _status_of(p) == stock_status]

    return [ProductRead.from_model(p) for p in products]


@router.get("/{product_id}", response_model=ProductRead)
async def get_product(product_id: uuid.UUID, session: SessionDep, user: CurrentUser):
    product = await session.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produk tidak ditemukan.",
        )
    return ProductRead.from_model(product)


async def _ensure_category(session, category_id: int) -> Category:
    category = await session.get(Category, category_id)
    if category is None:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Kategori produk tidak ditemukan.",
        )
    return category


async def _ensure_sku_free(session, sku: str, exclude: uuid.UUID | None = None):
    stmt = select(Product).where(func.upper(Product.sku) == sku.upper())
    if exclude is not None:
        stmt = stmt.where(Product.id != exclude)
    existing = (await session.execute(stmt)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Kode SKU sudah dipakai produk lain.",
        )


@router.post("", response_model=ProductRead, status_code=status.HTTP_201_CREATED)
async def create_product(
    payload: ProductCreate,
    session: SessionDep,
    actor: AdminOrWarehouse,
):
    category = await _ensure_category(session, payload.categoryId)
    await _ensure_sku_free(session, payload.sku)

    timestamp = datetime.now(timezone.utc)
    product = Product(
        sku=payload.sku,
        name=payload.name,
        category_id=category.id,
        unit=payload.unit,
        current_stock=payload.stock,
        min_stock=payload.minStock,
        cost_price=money(payload.costPrice),
        selling_price=money(payload.sellingPrice),
        is_active=True,
    )
    session.add(product)
    await session.flush()

    if payload.stock > 0:
        session.add(
            StockTransaction(
                transaction_type="IN",
                ref_number="SALDO-AWAL",
                product_id=product.id,
                qty=payload.stock,
                unit_cost_snapshot=money(payload.costPrice),
                total_cost_amount=total_of(payload.stock, payload.costPrice),
                notes="Saldo awal produk baru.",
                created_by=actor.id,
                transaction_date=timestamp,
                created_at=timestamp,
            )
        )

    session.add(
        activity(
            actor_id=actor.id,
            kind="product",
            message=f"Menambahkan {product.name}",
            detail=f"{category.name} · {product.current_stock} {product.unit}",
        )
    )
    await session.commit()
    await session.refresh(product)
    return ProductRead.from_model(product)


@router.put("/{product_id}", response_model=ProductRead)
async def update_product(
    product_id: uuid.UUID,
    payload: ProductUpdate,
    session: SessionDep,
    actor: AdminOrWarehouse,
):
    product = await session.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produk tidak ditemukan.",
        )
    category = await _ensure_category(session, payload.categoryId)
    await _ensure_sku_free(session, payload.sku, exclude=product.id)

    price_changed = (
        money(payload.costPrice) != money(product.cost_price)
        or money(payload.sellingPrice) != money(product.selling_price)
    )
    previous_cost = product.cost_price

    product.sku = payload.sku
    product.name = payload.name
    product.category_id = category.id
    product.unit = payload.unit
    product.min_stock = payload.minStock
    product.cost_price = money(payload.costPrice)
    product.selling_price = money(payload.sellingPrice)
    product.updated_at = datetime.now(timezone.utc)

    session.add(
        activity(
            actor_id=actor.id,
            kind="price" if price_changed else "product",
            message=(
                f"Memperbarui harga {product.name}"
                if price_changed
                else f"Memperbarui {product.name}"
            ),
            detail=(
                f"Modal {previous_cost:,.0f} → {payload.costPrice:,.0f}".replace(
                    ",", "."
                )
                if price_changed
                else f"{category.name} · min. {payload.minStock} {product.unit}"
            ),
        )
    )
    await session.commit()
    await session.refresh(product)
    return ProductRead.from_model(product)


@router.delete("/{product_id}", response_model=ProductRead)
async def archive_product(product_id: uuid.UUID, session: SessionDep, actor: AdminOnly):
    product = await session.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produk tidak ditemukan.",
        )
    product.is_active = False
    product.updated_at = datetime.now(timezone.utc)
    session.add(
        activity(
            actor_id=actor.id,
            kind="product",
            message=f"Mengarsipkan {product.name}",
            detail="Tidak lagi dihitung dalam stok aktif",
        )
    )
    await session.commit()
    await session.refresh(product)
    return ProductRead.from_model(product)


@router.post("/{product_id}/restore", response_model=ProductRead)
async def restore_product(
    product_id: uuid.UUID, session: SessionDep, actor: AdminOrWarehouse
):
    product = await session.get(Product, product_id)
    if product is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Produk tidak ditemukan.",
        )
    product.is_active = True
    product.updated_at = datetime.now(timezone.utc)
    session.add(
        activity(
            actor_id=actor.id,
            kind="product",
            message=f"Mengaktifkan kembali {product.name}",
            detail="Produk kembali masuk daftar aktif",
        )
    )
    await session.commit()
    await session.refresh(product)
    return ProductRead.from_model(product)

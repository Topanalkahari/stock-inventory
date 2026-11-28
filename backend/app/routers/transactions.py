import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload

from ..deps import AdminOrSales, AdminOrWarehouse, CurrentUser, SessionDep
from ..models import Product, StockTransaction, User
from ..schemas import (
    StockInRequest,
    StockOutRequest,
    TransactionList,
    TransactionRead,
)
from ..services import activity, money, summarize_transactions, total_of

router = APIRouter(prefix="/transactions", tags=["transactions"])


def _parse_bound(value: str | None, end_of_day: bool) -> datetime | None:
    if not value:
        return None
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        try:
            parsed = datetime.strptime(value, "%Y-%m-%d")
        except ValueError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Tanggal tidak valid: {value}",
            ) from None
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    if end_of_day and parsed.hour == 0 and parsed.minute == 0:
        parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
    return parsed


@router.get("", response_model=TransactionList)
async def list_transactions(
    session: SessionDep,
    user: CurrentUser,
    type: str | None = Query(default=None),
    search: str | None = Query(default=None, max_length=100),
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
    limit: int = Query(default=200, ge=1, le=1000),
    offset: int = Query(default=0, ge=0),
):
    if type and type not in {"IN", "OUT"}:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Jenis transaksi harus IN atau OUT.",
        )

    conditions = []
    if type:
        conditions.append(StockTransaction.transaction_type == type)

    start = _parse_bound(start_date, end_of_day=False)
    end = _parse_bound(end_date, end_of_day=True)
    if start:
        conditions.append(StockTransaction.transaction_date >= start)
    if end:
        conditions.append(StockTransaction.transaction_date <= end)

    stmt = select(StockTransaction).options(
        selectinload(StockTransaction.product)
    )
    if conditions:
        stmt = stmt.where(*conditions)
    if search:
        term = f"%{search.strip().lower()}%"
        product_ids = select(Product.id).where(
            func.lower(Product.name).like(term)
            | func.lower(Product.sku).like(term)
        )
        stmt = stmt.where(
            func.lower(StockTransaction.ref_number).like(term)
            | func.lower(StockTransaction.notes).like(term)
            | StockTransaction.product_id.in_(product_ids)
        )

    stmt = stmt.order_by(
        StockTransaction.transaction_date.desc(),
        StockTransaction.created_at.desc(),
    )

    all_rows = (await session.execute(stmt)).scalars().all()
    summary = summarize_transactions(list(all_rows))
    paged = all_rows[offset : offset + limit]

    return TransactionList(
        items=[TransactionRead.from_model(t) for t in paged],
        total=len(all_rows),
        summary=summary,
    )


@router.get("/{transaction_id}", response_model=TransactionRead)
async def get_transaction(
    transaction_id: uuid.UUID, session: SessionDep, user: CurrentUser
):
    trx = await session.get(StockTransaction, transaction_id)
    if trx is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Transaksi tidak ditemukan.",
        )
    return TransactionRead.from_model(trx)


@router.post(
    "/stock-in", response_model=TransactionRead, status_code=status.HTTP_201_CREATED
)
async def stock_in(
    payload: StockInRequest,
    session: SessionDep,
    actor: AdminOrWarehouse,
):
    # The product row is locked for the whole read-modify-write so two
    # simultaneous receipts cannot lose an update.
    product = (
        await session.execute(
            select(Product).where(Product.id == payload.productId).with_for_update()
        )
    ).scalar_one_or_none()

    if product is None or not product.is_active:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Pilih produk aktif yang masih tersedia di master.",
        )

    unit_cost = money(payload.unitCost)
    total_cost = total_of(payload.qty, unit_cost)
    timestamp = datetime.now(timezone.utc)

    product.current_stock = product.current_stock + payload.qty
    if payload.updateMasterCost:
        product.cost_price = unit_cost
    product.updated_at = timestamp

    trx = StockTransaction(
        transaction_type="IN",
        ref_number=payload.refNumber,
        product_id=product.id,
        qty=payload.qty,
        unit_cost_snapshot=unit_cost,
        total_cost_amount=total_cost,
        unit_invoice_price=None,
        total_invoice_amount=None,
        realized_profit=None,
        notes=payload.notes.strip(),
        created_by=actor.id,
        transaction_date=payload.transactionDate,
        created_at=timestamp,
    )
    session.add(trx)
    session.add(
        activity(
            actor_id=actor.id,
            kind="stock",
            message=f"Mencatat stok masuk {product.name}",
            detail=(
                f"{payload.qty} {product.unit} · {payload.refNumber} · "
                f"modal Rp {unit_cost:,.0f}".replace(",", ".")
            ),
        )
    )

    await session.commit()
    await session.refresh(trx)
    return TransactionRead.from_model(trx)


@router.post(
    "/stock-out", response_model=TransactionRead, status_code=status.HTTP_201_CREATED
)
async def stock_out(
    payload: StockOutRequest,
    session: SessionDep,
    actor: AdminOrSales,
):
    # SELECT ... FOR UPDATE on the product row: stock is read, validated and
    # decremented inside one transaction, which is what prevents overselling
    # when two cashiers post at the same moment.
    product = (
        await session.execute(
            select(Product).where(Product.id == payload.productId).with_for_update()
        )
    ).scalar_one_or_none()

    if product is None or not product.is_active:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Pilih produk aktif yang masih tersedia di master.",
        )

    if payload.qty > product.current_stock:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Stok tersedia hanya {product.current_stock} {product.unit}.",
        )

    unit_cost_snapshot = money(product.cost_price)
    unit_invoice = money(payload.unitInvoicePrice)
    total_cost = total_of(payload.qty, unit_cost_snapshot)
    total_invoice = total_of(payload.qty, unit_invoice)
    profit = money(total_invoice - total_cost)
    timestamp = datetime.now(timezone.utc)

    product.current_stock = product.current_stock - payload.qty
    product.updated_at = timestamp

    trx = StockTransaction(
        transaction_type="OUT",
        ref_number=payload.refNumber,
        product_id=product.id,
        qty=payload.qty,
        unit_cost_snapshot=unit_cost_snapshot,
        total_cost_amount=total_cost,
        unit_invoice_price=unit_invoice,
        total_invoice_amount=total_invoice,
        realized_profit=profit,
        notes=payload.notes.strip(),
        created_by=actor.id,
        transaction_date=payload.transactionDate,
        created_at=timestamp,
    )
    session.add(trx)
    session.add(
        activity(
            actor_id=actor.id,
            kind="stock",
            message=f"Mencatat stok keluar {product.name}",
            detail=(
                f"{payload.qty} {product.unit} · {payload.refNumber} · "
                f"HPP Rp {total_cost:,.0f}".replace(",", ".")
            ),
        )
    )

    await session.commit()
    await session.refresh(trx)
    return TransactionRead.from_model(trx)

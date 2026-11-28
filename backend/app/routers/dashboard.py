from datetime import datetime, timezone

from fastapi import APIRouter, Query
from sqlalchemy import select

from ..deps import CurrentUser, SessionDep
from ..models import Product, StockTransaction
from ..schemas import DashboardSummary
from ..services import inventory_summary, summarize_transactions

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


def _parse(value: str | None, end: bool = False) -> datetime | None:
    if not value:
        return None
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    if end and parsed.hour == 0 and parsed.minute == 0:
        parsed = parsed.replace(hour=23, minute=59, second=59)
    return parsed


@router.get("/summary", response_model=DashboardSummary)
async def summary(
    session: SessionDep,
    user: CurrentUser,
    start_date: str | None = Query(default=None),
    end_date: str | None = Query(default=None),
):
    products = (await session.execute(select(Product))).scalars().all()

    stmt = select(StockTransaction)
    start = _parse(start_date)
    end = _parse(end_date, end=True)
    if start:
        stmt = stmt.where(StockTransaction.transaction_date >= start)
    if end:
        stmt = stmt.where(StockTransaction.transaction_date <= end)
    transactions = (await session.execute(stmt)).scalars().all()

    return DashboardSummary(
        inventory=inventory_summary(products),
        sales=summarize_transactions(list(transactions)),
        period={"start": start_date, "end": end_date},
    )

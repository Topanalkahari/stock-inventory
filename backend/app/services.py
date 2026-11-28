"""Shared business rules used by more than one router."""

from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal

from .models import Activity, StockTransaction


def money(value: Decimal | int | float | None) -> Decimal:
    """Quantize to Rupiah cents using half-up rounding, as the UI does."""
    if value is None:
        return Decimal("0.00")
    return Decimal(str(value)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def total_of(qty: int, unit_price: Decimal) -> Decimal:
    return money(Decimal(qty) * money(unit_price))


def activity(
    *,
    actor_id,
    kind: str,
    message: str,
    detail: str = "",
    at: datetime | None = None,
) -> Activity:
    entry = Activity(
        actor_id=actor_id,
        kind=kind,
        message=message,
        detail=detail,
    )
    if at is not None:
        entry.at = at
    return entry


def summarize_transactions(transactions: list[StockTransaction]) -> dict:
    inbound = [t for t in transactions if t.transaction_type == "IN"]
    outbound = [t for t in transactions if t.transaction_type == "OUT"]

    units_in = sum(t.qty for t in inbound)
    purchase_value = money(sum((t.total_cost_amount for t in inbound), Decimal("0")))
    units_out = sum(t.qty for t in outbound)
    cogs = money(sum((t.total_cost_amount for t in outbound), Decimal("0")))
    revenue = money(
        sum((t.total_invoice_amount or Decimal("0") for t in outbound), Decimal("0"))
    )
    profit = money(revenue - cogs)

    return {
        "inCount": len(inbound),
        "outCount": len(outbound),
        "unitsIn": units_in,
        "purchaseValue": purchase_value,
        "unitsOut": units_out,
        "cogs": cogs,
        "revenue": revenue,
        "profit": profit,
        "marginPct": float((profit / revenue) * 100) if revenue > 0 else 0.0,
    }


def inventory_summary(products) -> dict:
    active = [p for p in products if p.is_active]
    total_units = sum(p.current_stock for p in active)
    stock_value = money(
        sum((p.current_stock * p.cost_price for p in active), Decimal("0"))
    )
    potential_value = money(
        sum((p.current_stock * p.selling_price for p in active), Decimal("0"))
    )
    low_count = sum(
        1 for p in active if 0 < p.current_stock <= p.min_stock
    )
    out_count = sum(1 for p in active if p.current_stock == 0)
    gross_margin = money(potential_value - stock_value)

    return {
        "skuCount": len(active),
        "totalUnits": total_units,
        "stockValue": stock_value,
        "potentialValue": potential_value,
        "grossMargin": gross_margin,
        "grossMarginPct": float(
            (potential_value - stock_value) / potential_value * 100
        )
        if potential_value > 0
        else 0.0,
        "lowCount": low_count,
        "outCount": out_count,
        "attentionCount": low_count + out_count,
    }

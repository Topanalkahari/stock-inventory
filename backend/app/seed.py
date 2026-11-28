"""Port of the frontend demo dataset (lib/seed.ts) into PostgreSQL.

Numbers are identical to the prototype so every dashboard figure keeps its
meaning: 17 active SKUs, 519 units, Rp 8.718.700 modal value, 28 transactions.
"""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import func, select

from .config import settings
from .database import SessionLocal
from .models import Category, Product, StockTransaction, User
from .security import hash_password
from .services import money, total_of

CATEGORIES = [
    (1, "Alat tulis", "Kertas, alat tulis, dan kebutuhan administrasi harian.", "2026-10-02T09:00:00+07:00"),
    (2, "Elektronik", "Aksesori perangkat, baterai, dan kebutuhan kasir.", "2026-10-02T09:04:00+07:00"),
    (3, "Kemasan", "Kardus, pelindung, dan perlengkapan pengiriman.", "2026-10-04T13:25:00+07:00"),
    (4, "Kebersihan", "Perlengkapan kebersihan ruang kerja dan gudang.", "2026-10-11T10:12:00+07:00"),
    (5, "Aksesori", "Barang pelengkap untuk pesanan dan merchandise.", "2026-11-21T10:05:00+07:00"),
]

# sku, name, category, unit, stock, min_stock, cost, selling, active, created
PRODUCTS = [
    ("ATK-001", "Kertas HVS A4 80 gsm", 1, "rim", 42, 15, 52000, 62500, True, "2026-10-02T09:12:00+07:00"),
    ("ATK-002", "Pulpen gel hitam 0.5 mm", 1, "pcs", 8, 12, 3200, 4500, True, "2026-10-02T09:20:00+07:00"),
    ("ATK-003", "Map plastik folio", 1, "pcs", 0, 10, 1900, 2800, True, "2026-10-02T09:24:00+07:00"),
    ("ATK-004", "Spidol whiteboard set 4 warna", 1, "set", 23, 8, 28000, 36000, True, "2026-10-03T10:18:00+07:00"),
    ("ELK-001", "Kabel USB-C 1 m", 2, "pcs", 17, 10, 36000, 49000, True, "2026-10-05T13:02:00+07:00"),
    ("ELK-002", "Adaptor daya 20 W", 2, "pcs", 6, 8, 95000, 129000, True, "2026-10-05T13:08:00+07:00"),
    ("ELK-003", "Baterai AA alkaline", 2, "pack", 64, 20, 12500, 17000, True, "2026-10-06T08:48:00+07:00"),
    ("KMS-001", "Kardus 40 × 30 × 25 cm", 3, "pcs", 120, 40, 5800, 8000, True, "2026-10-04T13:30:00+07:00"),
    ("KMS-002", "Bubble wrap 50 m", 3, "roll", 9, 6, 88000, 112000, True, "2026-10-04T13:36:00+07:00"),
    ("KMS-003", "Lakban bening 2 inci", 3, "roll", 31, 12, 8700, 12500, True, "2026-10-04T13:42:00+07:00"),
    ("KBR-001", "Pembersih lantai 5 L", 4, "jerigen", 14, 10, 41000, 55000, True, "2026-10-11T10:18:00+07:00"),
    ("KBR-002", "Tisu gulung 250 lembar", 4, "pack", 0, 18, 8900, 12000, True, "2026-10-11T10:24:00+07:00"),
    ("KBR-003", "Masker medis 50 pcs", 4, "box", 22, 10, 26000, 34000, True, "2026-10-11T10:30:00+07:00"),
    ("KMS-004", "Standing pouch 500 g", 3, "pack", 48, 15, 14500, 20000, True, "2026-11-24T09:42:00+07:00"),
    ("ELK-004", "Kertas thermal 57 mm", 2, "roll", 5, 15, 6100, 9000, True, "2026-10-12T15:10:00+07:00"),
    ("AKS-001", "Gantungan kunci kustom", 5, "pcs", 73, 25, 2400, 5000, True, "2026-11-21T10:12:00+07:00"),
    ("AKS-002", "Stiker label A4", 5, "lembar", 37, 10, 2100, 3500, True, "2026-11-21T10:18:00+07:00"),
    ("ATK-018", "Map mika bening", 1, "pcs", 12, 5, 2500, 4000, False, "2026-10-02T09:28:00+07:00"),
]

USERS = [
    ("usr-001", "Rina Prasetyo", "rina@stokku.id", "ADMIN", "teal", "2026-11-24T09:38:00+07:00"),
    ("usr-002", "Budi Santoso", "budi@stokku.id", "WAREHOUSE", "ochre", "2026-11-24T08:12:00+07:00"),
    ("usr-003", "Sari Wulandari", "sari@stokku.id", "SALES", "rose", "2026-11-23T17:44:00+07:00"),
]

# type, ref, sku, qty, unit_price, date, notes, actor
MOVEMENTS = [
    ("IN", "PO-1184", "ATK-001", 24, 52000, "2026-11-18T09:10:00+07:00", "PT Sinar Kertas Nusantara", "usr-002"),
    ("IN", "PO-1185", "ELK-003", 40, 12500, "2026-11-19T10:25:00+07:00", "CV Sumber Daya Elektrik", "usr-002"),
    ("IN", "PO-1186", "KMS-001", 60, 5800, "2026-11-20T08:55:00+07:00", "Kemasan Jaya Abadi", "usr-002"),
    ("IN", "PO-1187", "AKS-001", 50, 2400, "2026-11-21T13:30:00+07:00", "Merchandise Cikini", "usr-001"),
    ("IN", "PO-1188", "KBR-001", 10, 41000, "2026-11-22T09:05:00+07:00", "PT Bersih Sentosa", "usr-002"),
    ("IN", "PO-1189", "KMS-004", 30, 14500, "2026-11-24T10:30:00+07:00", "Kemasan Jaya Abadi", "usr-002"),
    ("OUT", "INV-2026-0412", "KMS-001", 20, 8000, "2026-11-18T14:20:00+07:00", "Toko Merdeka", "usr-003"),
    ("OUT", "INV-2026-0413", "ATK-001", 6, 62500, "2026-11-19T11:40:00+07:00", "CV Karya Abadi", "usr-003"),
    ("OUT", "INV-2026-0414", "AKS-001", 12, 5000, "2026-11-22T11:20:00+07:00", "Butik Lestari", "usr-003"),
    ("OUT", "INV-2026-0415", "ELK-003", 8, 17000, "2026-11-21T15:05:00+07:00", "Warung Digital", "usr-003"),
    ("OUT", "INV-2026-0416", "KMS-002", 2, 112000, "2026-11-22T14:35:00+07:00", "PT Logistik Nusantara", "usr-001"),
    ("OUT", "INV-2026-0417", "ATK-002", 4, 4500, "2026-11-23T10:15:00+07:00", "Kantor Kelurahan Cikini", "usr-003"),
    ("OUT", "INV-2026-0418", "KBR-003", 3, 34000, "2026-11-24T09:10:00+07:00", "Klinik Sehat Bersama", "usr-003"),
]

ACTIVITIES = [
    ("usr-001", "product", "Menambahkan Standing pouch 500 g", "Kemasan · 48 pack", "2026-11-24T09:42:00+07:00"),
    ("usr-002", "price", "Memperbarui harga modal Kabel USB-C 1 m", "Rp 34.000 → Rp 36.000", "2026-11-23T16:15:00+07:00"),
    ("usr-002", "product", "Mengubah batas minimum Kertas thermal 57 mm", "10 → 15 roll", "2026-11-23T11:08:00+07:00"),
    ("usr-001", "product", "Mengarsipkan Map mika bening", "Tidak lagi dihitung dalam stok aktif", "2026-11-22T14:20:00+07:00"),
    ("usr-001", "category", "Menambahkan kategori Aksesori", "2 SKU baru", "2026-11-21T10:05:00+07:00"),
]


def _dt(value: str) -> datetime:
    return datetime.fromisoformat(value)


async def seed_if_empty() -> None:
    async with SessionLocal() as session:
        count = (
            await session.execute(select(func.count()).select_from(Product))
        ).scalar_one()
        if count:
            return

        for cid, name, description, created in CATEGORIES:
            session.add(
                Category(
                    id=cid,
                    name=name,
                    description=description,
                    created_at=_dt(created),
                )
            )

        password_hash = hash_password(settings.demo_password)
        import uuid

        for uid, name, email, role, tint, last_active in USERS:
            session.add(
                User(
                    id=uuid.UUID(int=int(uid.split("-")[1])),
                    full_name=name,
                    email=email,
                    password_hash=password_hash,
                    role=role,
                    is_active=True,
                    tint=tint,
                    last_active=_dt(last_active),
                )
            )

        await session.flush()

        products: dict[str, Product] = {}
        for sku, name, cat, unit, stock, min_stock, cost, selling, active, created in PRODUCTS:
            product = Product(
                sku=sku,
                name=name,
                category_id=cat,
                unit=unit,
                current_stock=stock,
                min_stock=min_stock,
                cost_price=Decimal(cost),
                selling_price=Decimal(selling),
                is_active=active,
                created_at=_dt(created),
                updated_at=_dt(created),
            )
            session.add(product)
            products[sku] = product

        await session.flush()

        def user_uuid(short: str) -> uuid.UUID:
            return uuid.UUID(int=int(short.split("-")[1]))

        # Recent movements, cost snapshot taken from the product master for OUT.
        recent: list[StockTransaction] = []
        for kind, ref, sku, qty, unit_price, date, notes, actor in MOVEMENTS:
            product = products[sku]
            is_out = kind == "OUT"
            unit_cost = (
                money(Decimal(unit_price))
                if not is_out
                else money(product.cost_price)
            )
            total_cost = total_of(qty, unit_cost)
            total_invoice = total_of(qty, Decimal(unit_price)) if is_out else None

            trx = StockTransaction(
                transaction_type=kind,
                ref_number=ref,
                product_id=product.id,
                qty=qty,
                unit_cost_snapshot=unit_cost,
                total_cost_amount=total_cost,
                unit_invoice_price=Decimal(unit_price) if is_out else None,
                total_invoice_amount=total_invoice,
                realized_profit=(
                    money(total_invoice - total_cost)
                    if total_invoice is not None
                    else None
                ),
                notes=notes,
                created_by=user_uuid(actor),
                transaction_date=_dt(date),
                created_at=_dt(date),
            )
            recent.append(trx)
            session.add(trx)

        # Opening balance = current stock minus the net of the sample movements,
        # so the ledger reconciles to the master while stock stays unchanged.
        net: dict[str, int] = {}
        for trx in recent:
            delta = trx.qty if trx.transaction_type == "IN" else -trx.qty
            net[str(trx.product_id)] = net.get(str(trx.product_id), 0) + delta

        for sku, product in products.items():
            if not product.is_active:
                continue
            qty = product.current_stock - net.get(str(product.id), 0)
            if qty <= 0:
                continue
            session.add(
                StockTransaction(
                    transaction_type="IN",
                    ref_number="SALDO-AWAL",
                    product_id=product.id,
                    qty=qty,
                    unit_cost_snapshot=money(product.cost_price),
                    total_cost_amount=total_of(qty, product.cost_price),
                    notes="Saldo awal saat produk dibuat.",
                    created_by=user_uuid("usr-001"),
                    transaction_date=product.created_at,
                    created_at=product.created_at,
                )
            )

        from .models import Activity

        for actor, kind, message, detail, at in ACTIVITIES:
            session.add(
                Activity(
                    actor_id=user_uuid(actor),
                    kind=kind,
                    message=message,
                    detail=detail,
                    at=_dt(at),
                )
            )

        await session.commit()

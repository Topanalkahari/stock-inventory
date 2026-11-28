# StokKu Pro — Backend

FastAPI + PostgreSQL + JWT untuk StokKu Pro. Frontend Next.js memanggil API ini
di `http://127.0.0.1:8010/api/v1`.

## Prasyarat

- Python 3.11+
- Docker Desktop (untuk PostgreSQL 16)

## Menjalankan

```powershell
# 1. Database
cd D:\stock-inventory
docker compose up -d

# 2. Dependensi Python (sekali saja)
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 3. Skema database
.\.venv\Scripts\alembic.exe upgrade head

# 4. API (seed demo otomatis saat database kosong)
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010 --reload
```

Dokumentasi interaktif: <http://127.0.0.1:8010/docs>

> Port 8000 dipakai relay Docker di mesin ini, jadi API berjalan di **8010**.
> Frontend **tidak** memanggil port ini langsung: `next.config.ts` mem-proxy
> `/api/v1/*` ke sini supaya request dari browser bersifat same-origin dan
> bebas preflight CORS. Ubah target proxy dengan `API_PROXY_TARGET`.
>
> Bila memanggil API dari origin lain, atur `CORS_ORIGINS` di `.env`.

## Akun demo

Satu kata sandi: **`stokku2026`**

| Peran | Email |
| --- | --- |
| `ADMIN` | `rina@stokku.id` |
| `WAREHOUSE` | `budi@stokku.id` |
| `SALES` | `sari@stokku.id` |

## Endpoint

Semua di bawah `/api/v1`. Endpoint bertanda 🔒 butuh `Authorization: Bearer <token>`.

| Method | Endpoint | Akses |
| --- | --- | --- |
| `POST` | `/auth/login` | publik |
| `POST` | `/auth/refresh` | publik (rotasi refresh token) |
| `POST` | `/auth/logout` | publik |
| `GET` | `/auth/me` | semua peran |
| `GET` | `/dashboard/summary?start_date=&end_date=` | semua peran |
| `GET` | `/products?search=&category_id=&stock_status=` | semua peran |
| `POST` | `/products` | Admin, Gudang |
| `PUT` | `/products/{id}` | Admin, Gudang |
| `DELETE` | `/products/{id}` (arsip) | Admin |
| `POST` | `/products/{id}/restore` | Admin, Gudang |
| `GET`/`POST` | `/categories` | baca semua; tulis Admin, Gudang |
| `PUT` | `/categories/{id}` | Admin, Gudang |
| `GET` | `/transactions?type=&search=&start_date=&end_date=&limit=&offset=` | semua peran |
| `POST` | `/transactions/stock-in` | Admin, Gudang |
| `POST` | `/transactions/stock-out` | Admin, Sales |
| `GET` | `/users` | semua peran |
| `POST` | `/users` · `PATCH /users/{id}` | Admin |
| `GET` | `/activities` | semua peran |

## Aturan bisnis yang dijaga server

- **Snapshot HPP.** `stock-out` menyalin `cost_price` master ke
  `unit_cost_snapshot` saat commit; mengubah master setelahnya tidak mengubah
  transaksi lama.
- **Anti-oversell.** `stock-out` memakai `SELECT ... FOR UPDATE` pada baris
  produk, lalu memvalidasi dan mengurangi stok dalam satu transaksi. Dua kasir
  yang menekan simpan bersamaan tidak bisa menjual melebihi stok.
- **Modal master opsional.** `stock-in` hanya memperbarui `cost_price` bila
  `updateMasterCost: true`.
- **Uang presisi.** Semua nominal `NUMERIC(15,2)` dan dibulatkan half-up.
- **RBAC server.** Peran diperiksa per endpoint, bukan hanya di UI.

## Tes

Dengan API berjalan:

```powershell
# 45 pemeriksaan alur API (auth, snapshot, RBAC, validasi)
.\.venv\Scripts\python.exe tests\test_api_flows.py

# Bukti konkurensi: N request serentak tidak pernah oversell
.\.venv\Scripts\python.exe tests\test_concurrency.py
```

Tes UI berbasis browser ada di `..\tests\ui-flows.mjs` (dijalankan dengan Node).

## Reset data demo

```powershell
cd D:\stock-inventory
docker compose down -v
docker compose up -d
cd backend
.\.venv\Scripts\alembic.exe upgrade head
# mulai ulang API: seed otomatis dijalankan saat tabel products kosong
```

## Struktur

```text
backend/
  app/
    main.py          app, CORS, error handler, router mounting
    config.py        settings (pydantic-settings, .env)
    database.py      async engine + session
    models.py        SQLAlchemy 2.0 models
    schemas.py       Pydantic v2 request/response
    security.py      bcrypt + JWT access/refresh
    deps.py          get_current_user, require_roles
    services.py      ringkasan inventori/transaksi, pembulatan uang
    seed.py          port data demo (angka identik dengan prototipe)
    routers/         auth, products, categories, transactions, users, dashboard
  alembic/           migrasi
  tests/             tes alur API + konkurensi
```

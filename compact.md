# StokKu Pro — Compact Session Context

> Dokumen handoff untuk melanjutkan pekerjaan di sesi baru tanpa kehilangan konteks.
> Terakhir diperbarui: 28 November 2026.
> Status: **Fase 1–3 selesai dan terverifikasi. Backend FastAPI + PostgreSQL + JWT sudah terintegrasi penuh.**

---

## 0. Snapshot Sesi Terakhir (28 November 2026)

- **Integrasi backend selesai.** Frontend tidak lagi memakai `localStorage` untuk data; semua lewat API FastAPI ke PostgreSQL. `lib/seed.ts` dihapus dari frontend, seed dipindah ke `backend/app/seed.py`.
- **Stack:** FastAPI 0.115 + SQLAlchemy 2.0 async + asyncpg + Alembic + Pydantic v2 + JWT (python-jose) + bcrypt. PostgreSQL 16 via Docker Compose.
- **API di port 8010** (port 8000 dipakai relay Docker). Frontend mem-proxy `/api/v1/*` ke API lewat `rewrites` di `next.config.ts` → **same-origin, tanpa preflight CORS**.
- **Verifikasi akhir:**
  - `npm run typecheck` lulus; `npm run build` lulus (10 halaman static).
  - 45/45 tes alur API (`backend/tests/test_api_flows.py`).
  - 5/5 tes konkurensi (`backend/tests/test_concurrency.py`) — `SELECT ... FOR UPDATE` terbukti mencegah oversell.
  - 19/19 tes UI browser (`tests/ui-flows.mjs`).
  - `design-taste-frontend`: **0 FAIL** di `/masuk`, `/ringkasan`, `/produk`, `/mutasi`, `/laporan`, `/kategori`, `/pengguna`.
- **Angka seed terverifikasi identik dengan prototipe:** 18 produk (17 aktif), 519 unit, modal Rp 8.718.700, 28 transaksi, invoice Rp 1.075.000 − HPP Rp 823.600 = profit Rp 251.400.
- **Bug yang ditemukan dan diperbaiki sesi ini:** preflight CORS (diproxy), login ganda akibat Strict Mode (dedupe), muat data ganda (dedupe per token), refresh setelah tulis tidak terjadi (dedupe dikosongkan), loading frame tidak responsif, dan bcrypt terlalu berat di Windows.

---

## 1. Misi & Status

Membangun aplikasi manajemen inventori **StokKu Pro** berbahasa Indonesia, mengikuti PRD `prd_sistem_manajemen_inventori.md`.

Sudah selesai:

- **Fase 1 — Fondasi & Master Data:** login, RBAC, produk, kategori, pengguna, ringkasan operasional.
- **Fase 2 — Mesin Mutasi Stok & Snapshot HPP:** stok masuk, stok keluar/invoice, validasi stok ketat, snapshot modal per transaksi, ledger mutasi.
- **Fase 3 — Dashboard KPI Finansial & Laporan:** KPI profit/invoice/HPP dengan filter periode, halaman laporan, grafik pendapatan vs HPP, kontribusi kategori, kinerja produk, ekspor CSV.
- **Backend integrasi:** FastAPI + PostgreSQL + Alembic + JWT + RBAC server + row-level locking.

Belum dikerjakan:

- Invoice multi-item, void/adjustment, pembayaran.
- Endpoint agregasi laporan di server (saat ini di klien).
- Ekspor `.xlsx` asli.
- Fase 4: QA beban, hardening produksi, deployment.

---

## 2. Kondisi Proyek

- Lokasi: `D:\stock-inventory`
- Repositori git lokal, branch `stock-v1`.
- Next.js 16.4.6 + React 19.3.1 + TypeScript 5.7.
- Python 3.11 di `backend/.venv`.

Perintah:

```powershell
docker compose up -d                          # PostgreSQL 16
cd backend
.\.venv\Scripts\alembic.exe upgrade head      # skema
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
cd ..
npm run dev                                   # http://localhost:3000
```

> `AGENTS.md` berisi aturan Next.js versi ini. Baca panduan di `node_modules/next/dist/docs/` sebelum menulis kode Next.js. Blok aturan itu ditulis otomatis oleh `next dev`; jangan menghapusnya dari diff.

---

## 3. Akun Demo & RBAC

Satu kata sandi: **`stokku2026`**

| Peran | Email | Hak akses |
| --- | --- | --- |
| `ADMIN` — Admin / Owner | `rina@stokku.id` | Semua master data, kategori, tim & akses, arsip/pulihkan, stok masuk, stok keluar |
| `WAREHOUSE` — Staff Gudang | `budi@stokku.id` | Tambah/ubah produk & kategori, stok masuk; tidak bisa stok keluar, kelola pengguna, atau arsipkan |
| `SALES` — Staff Sales | `sari@stokku.id` | Lihat produk/kategori/ringkasan/mutasi, stok keluar; tidak bisa stok masuk atau mengubah master |

**RBAC diperiksa di server** (`require_roles` di `backend/app/deps.py`), bukan hanya menyembunyikan tombol. Aturan klien di `lib/inventory.ts` tinggal untuk kebutuhan UI:

```ts
canEditProducts(role)     // ADMIN | WAREHOUSE
canArchiveProducts(role)  // ADMIN
canManageUsers(role)      // ADMIN
canStockIn(role)          // ADMIN | WAREHOUSE
canStockOut(role)         // ADMIN | SALES
```

Akses cepat:

- Tombol peran tersedia di `/masuk`.
- URL `?demo=admin`, `?demo=gudang`, atau `?demo=sales` otomatis login sebagai peran tersebut.
- Parameter `?demo=` **mengalahkan sesi tersimpan**, sehingga peran bisa diganti tanpa menghapus penyimpanan.

Token: access 60 menit, refresh 7 hari, **dirotasi setiap refresh** dan disimpan sebagai hash SHA-256. Token bekas tidak bisa dipakai ulang.

---

## 4. Rute

| Rute | Isi |
| --- | --- |
| `/` | Redirect ke `/masuk` |
| `/masuk` | Login JWT, validasi, tombol akses demo per peran |
| `/ringkasan` | KPI stok, kinerja penjualan (HPP/invoice/profit) dengan filter periode, antrean restock, valuasi, nilai per kategori, aktivitas |
| `/produk` | Daftar produk, tab status, pencarian, filter kategori, urutan, paginasi, detail/ubah, arsip & pulihkan, aksi stok dari detail |
| `/mutasi` | Ledger stok masuk/keluar, tab jenis, filter periode & pencarian, rekap filter, ekspor CSV, detail transaksi immutable |
| `/laporan` | KPI finansial + persediaan, grafik pendapatan vs HPP, kontribusi kategori, kinerja produk, filter periode, ekspor CSV |
| `/kategori` | Statistik kategori, tabel porsi nilai modal, tambah/ubah kategori |
| `/pengguna` | Anggota ruang kerja, undang pengguna, ubah peran/status, panduan izin |

Semua rute aplikasi dijaga lapisan autentikasi di `components/app-shell.tsx`.

---

## 5. Arsitektur Data

### Frontend

- `lib/api-client.ts` — transport HTTP ke `/api/v1`; sesi (token + profil) di `localStorage` kunci `stokku-pro:session:v2`; rotasi refresh otomatis saat 401 lalu request diulang; normalisasi `Decimal` string → number; request login in-flight dibagi agar Strict Mode tidak mengirim dua kali.
- `components/store-provider.tsx` — memuat produk/kategori/pengguna/transaksi/aktivitas; **dedupe per access token**; aksi tulis mengosongkan dedupe agar layar langsung menampilkan data baru.
- `components/auth-provider.tsx` — demo link memakai ulang sesi tersimpan untuk peran yang sama (atau login bila belum ada); sesi tersimpan dirender lebih dulu lalu direvalidasi di latar belakang.

### Backend (`backend/app/`)

```text
main.py        app, CORS, error handler, mount router
config.py      pydantic-settings (.env)
database.py    async engine + session
models.py      User, Category, Product, StockTransaction, Activity, RefreshToken
schemas.py     Pydantic v2 request/response
security.py    bcrypt (10 rounds) + JWT access/refresh
deps.py        get_current_user, require_roles
services.py    ringkasan inventori/transaksi, pembulatan uang half-up
seed.py        port data demo (angka identik prototipe)
routers/       auth, products, categories, transactions, users, dashboard
alembic/       migrasi (initial schema)
tests/         test_api_flows.py, test_concurrency.py
```

### Endpoint

Semua di bawah `/api/v1`. Dokumentasi: `http://127.0.0.1:8010/docs`.

| Method | Endpoint | Akses |
| --- | --- | --- |
| POST | `/auth/login`, `/auth/refresh`, `/auth/logout` | publik |
| GET | `/auth/me` | semua |
| GET | `/dashboard/summary?start_date=&end_date=` | semua |
| GET | `/products?search=&category_id=&stock_status=` | semua |
| POST/PUT | `/products`, `/products/{id}` | Admin, Gudang |
| DELETE | `/products/{id}` (arsip) | Admin |
| POST | `/products/{id}/restore` | Admin, Gudang |
| GET/POST/PUT | `/categories` | baca semua; tulis Admin, Gudang |
| GET | `/transactions?type=&search=&start_date=&end_date=&limit=&offset=` | semua |
| POST | `/transactions/stock-in` | Admin, Gudang |
| POST | `/transactions/stock-out` | Admin, Sales |
| GET/POST/PATCH | `/users` | baca semua; tulis Admin |
| GET | `/activities` | semua |

---

## 6. Model Transaksi & Invarian

```ts
interface StockTransaction {
  id: string;
  type: "IN" | "OUT";
  refNumber: string;
  productId: string;
  qty: number;
  unitCostSnapshot: number;
  totalCostAmount: number;
  unitInvoicePrice: number | null;
  totalInvoiceAmount: number | null;
  realizedProfit: number | null;
  notes: string;
  actorId: string;
  transactionDate: string;
  createdAt: string;
}
```

Invarian (dijaga server):

- `IN`: `unitInvoicePrice`, `totalInvoiceAmount`, `realizedProfit` = `null`; `totalCostAmount = qty × unitCostSnapshot`.
- `OUT`: ketiga field invoice/profit wajib terisi; `unitCostSnapshot = product.cost_price` saat commit; `totalInvoiceAmount = qty × unitInvoicePrice`; `realizedProfit = totalInvoiceAmount − totalCostAmount`.
- `OUT` ditolak **409** bila `qty > current_stock`.
- `qty` bilangan bulat ≥ 1; harga tidak negatif; referensi wajib; tanggal valid — pelanggaran = **422**.
- Transaksi tidak bisa diedit/dihapus lewat UI maupun API. Perubahan modal master setelahnya tidak mengubah snapshot lama.

---

## 7. Keputusan Teknis Penting

- **Row-level locking nyata.** `POST /transactions/stock-out` menjalankan `SELECT ... FOR UPDATE` pada baris produk, memvalidasi, lalu mengurangi stok dalam satu transaksi. Ini bukan lagi simulasi klien.
- **Uang presisi.** `NUMERIC(15,2)` di DB, `Decimal` di Pydantic, pembulatan half-up di `services.money`.
- **Snapshot modal.** Perubahan `cost_price` master tidak mengubah HPP transaksi lama. Diuji eksplisit di tes alur API.
- **Proxy same-origin.** Memanggil FastAPI langsung dari browser memicu preflight CORS untuk setiap request ber-`Authorization` (~150–450ms). `next.config.ts` mem-proxy `/api/v1/*`; latensi halaman turun dari ~1,3–5,8s ke ~0,36–1,1s.
- **Satu login, satu muat per sesi.** Demo link memakai ulang sesi; login in-flight dibagi; `store-provider` dedupe per token. Tanpa ini, Strict Mode mengirim dua login dan dua set request.
- **Aksi tulis mengosongkan dedupe.** Tanpa itu, tabel tidak menampilkan data baru setelah simpan (bug nyata yang ditemukan dan diperbaiki).
- **bcrypt 10 rounds** (batas bawah OWASP) agar verifikasi tidak mendominasi waktu muat di Windows.
- **Seed idempoten.** Hanya berjalan saat tabel `products` kosong. Saldo awal dihitung dari stok saat ini dikurangi net mutasi contoh, sehingga ledger dan master selalu cocok.
- **Fase 3 terpisah di `lib/reporting.ts`.** Periode, agregasi laporan, grafik, CSV adalah fungsi murni; tidak mengubah model transaksi.
- **Satu sumber agregasi.** Ringkasan, laporan, rekap mutasi, grafik, ekspor memakai `filterByPeriod` + `summarizeTransactions` yang sama, sehingga invoice − HPP = profit konsisten di semua layar.

---

## 8. Struktur & Tanggung Jawab File

```text
app/
  layout.tsx                      root layout, font, metadata
  page.tsx                        redirect / -> /masuk
  globals.css                     design system, skeleton, banner sinkron, responsif
  masuk/page.tsx                  login JWT
  (app)/layout.tsx                layout aplikasi + auth guard
  (app)/ringkasan/page.tsx        dashboard
  (app)/produk/page.tsx           daftar & alur produk + stock sheet
  (app)/mutasi/page.tsx           ledger, filter periode & jenis, rekap, ekspor, detail
  (app)/laporan/page.tsx          KPI finansial, grafik, kategori, kinerja produk, ekspor
  (app)/kategori/page.tsx         manajemen kategori
  (app)/pengguna/page.tsx         tim & RBAC
components/
  app-shell.tsx                   sidebar, topbar, search, guard, banner sinkron
  auth-provider.tsx               sesi JWT, login/logout, ?demo=
  store-provider.tsx              state dari API, dedupe, aksi tulis
  product-sheet.tsx               form produk + action bar mutasi stok
  stock-sheet.tsx                 form stok masuk/keluar + validasi + pratinjau
  period-filter.tsx               preset 7/30/90 hari + rentang tanggal khusus
  finance-chart.tsx               grafik batang pendapatan vs HPP
  ui.tsx                          Button, Sheet, PageHeader, StockGauge, MovementPill
  toast-provider.tsx              notifikasi
  providers.tsx                   komposisi provider
  icon.tsx                        ikon SVG
lib/
  types.ts                        tipe domain, peran, tipe transaksi
  api-client.ts                   transport API, sesi, refresh otomatis
  inventory.ts                    status stok, ringkasan, izin, rekap transaksi
  reporting.ts                    periode, agregasi laporan, grafik, ekspor CSV
  format.ts                       IDR, angka, persen, tanggal, input tanggal
backend/
  app/                            FastAPI (lihat bagian 5)
  alembic/                        migrasi skema
  tests/                          alur API + konkurensi
tests/
  ui-flows.mjs                    alur UI via Chrome CDP (19 pemeriksaan)
```

Aset QA: `.taste-skill/inspect-<halaman>/` (screenshot + `report.json`) dan `.taste-skill/direction.json`.

---

## 9. Perilaku Penting

- **Auth:** `localStorage` hanya menyimpan token + profil. Access token kedaluwarsa → refresh otomatis sekali, lalu request diulang. Login normal menghapus parameter demo.
- **Data:** semua mutasi lewat API; setelah sukses, seluruh dataset dimuat ulang.
- **Stok masuk:** menambah stok; opsional memperbarui `cost_price` master; snapshot modal masuk tetap tersimpan.
- **Stok keluar:** memotong stok; snapshot modal diambil dari master saat commit; harga invoice bisa berbeda dari harga jual master.
- **Oversell:** ditolak **409** di server dengan pesan `Stok tersedia hanya N unit.`; stok dan ledger tidak berubah.
- **Loading:** skeleton mempertahankan frame + judul halaman; tidak ada angka nol yang belum terverifikasi. Saat ≤980px sidebar disembunyikan agar judul punya ruang.
- **Error:** banner amber `Data belum tersinkron` di atas konten bila API tidak terjangkau, dengan tombol *Coba lagi*.
- **Rekap filter:** mengikuti tab jenis + periode + pencarian; unit keluar, HPP, invoice, profit, margin dihitung dari baris yang tampil.
- **Periode:** preset 7/30/90 hari dihitung dari tanggal sistem; input Dari–Sampai menjadi preset `custom`; semua rekap, grafik, ekspor mengikuti periode.
- **Laporan:** profit = invoice − HPP; margin = profit ÷ invoice; total tabel diturunkan dari baris.
- **Ekspor:** CSV dengan BOM UTF-8, pemisah koma, angka asli; ekspor transaksi ditutup baris total stok keluar.
- **Detail:** membandingkan modal master saat ini dengan snapshot transaksi; transaksi lama tetap memakai HPP lama.
- **Responsif:** tabel ledger/produk/laporan menjadi kartu di ≤820px; filter summary 2×2; KPI 5 kolom → 2 kolom dengan sel ke-5 melebar penuh.
- **Grafik:** batang berpasangan per bucket (harian ≤14 hari, mingguan ≤120, bulanan di atasnya); revenue teal, HPP abu netral.
- **Client-rendered shell:** HTML awal menampilkan frame loading; inspector harus menunggu hidrasi. Ini bukan bug.
- **Tanggal UI:** topbar memakai tanggal sistem; `formatActivityTime` masih memakai acuan tetap.

---

## 10. QA yang Sudah Dilakukan

```powershell
npm run typecheck             # lulus
npm run build                 # lulus, 10 halaman static
npm run api:test              # 45/45
npm run api:test:concurrency  # 5/5
npm run test:ui               # 19/19
```

Tes konkurensi: permintaan serentak melebihi stok → tepat sebanyak stok berhasil, sisanya 409, stok akhir 0, tidak pernah negatif.

Tes UI browser mencakup: demo login & redirect, KPI tampil, tambah produk lewat form lalu muncul di tabel, tidak ada dataset demo di `localStorage`, stok keluar lewat sheet dan tercatat di ledger, stok master 4 → 3, RBAC per peran (tombol aksi benar, ekspor hanya Admin/Sales), dan sesi bertahan tanpa parameter demo.

Design inspector (`--app`, 1440/768/390): **0 FAIL** di ketujuh halaman. WARN `tiny-text` disengaja (SKU/kategori/timestamp 10.5–12px; nilai utama 13px+).

Lint skill: 0 FAIL, 12 WARN defensible (mono ID, shadow overlay sheet/toast, zero-padding tanggal, em dash).

---

## 11. Batasan & Utang Teknis

- **Invoice satu baris.** Belum multi-item, pajak, diskon per baris, pembayaran, nomor invoice berulang.
- **Belum ada void/adjustment.** Transaksi immutable dari UI dan API.
- **Ekspor CSV di klien.** Belum ada endpoint agregasi laporan di server; belum `.xlsx` multi-sheet atau laporan terjadwal.
- **Muat ulang penuh setelah tulis.** Seluruh dataset diambil ulang; belum paginasi/filter server di UI.
- **Belum ada email undangan/unggah berkas.** Undangan langsung membuat akun aktif dengan kata sandi demo.
- **`JWT_SECRET` masih nilai dev** di `backend/.env`; ganti sebelum deploy. CORS produksi belum dikunci.
- **Port API 8010** karena 8000 dipakai relay Docker di mesin ini.
- Data contoh, bukan data pelanggan.

---

## 12. Langkah Berikutnya

1. **Invoice multi-item + void/adjustment** dengan jejak audit.
2. **Endpoint laporan di server** (`GET /reports/summary`, `/reports/export`) agar agregasi dan ekspor tidak lagi di klien.
3. **Paginasi & filter di server untuk UI** (produk, transaksi) bila data tumbuh.
4. **Fase 4:** uji beban konkurensi lebih besar, pembulatan Rupiah end-to-end, hardening (`JWT_SECRET`, CORS produksi, rate limit login), deployment.

---

## 13. Cara Memulai Sesi Baru

Tempel prompt berikut:

> Lanjutkan proyek StokKu Pro di `D:\stock-inventory`. Baca `compact.md`, `README.md`, dan `backend/README.md` terlebih dahulu, lalu `AGENTS.md`. Fase 1–3 dan integrasi backend FastAPI/PostgreSQL/JWT sudah selesai dan terverifikasi. Nyalakan stack: `docker compose up -d`, migrasi Alembic, API di port 8010, `npm run dev` untuk `http://localhost:3000`. Jangan mengulang pekerjaan yang sudah ada. Tugas berikutnya: [tulis tugas spesifik, mis. invoice multi-item, endpoint laporan server, atau Fase 4]. Ikuti aturan `AGENTS.md` dan skill `design-taste-frontend` untuk perubahan UI.

---

## 14. Perintah Referensi Cepat

```powershell
# Stack
docker compose up -d
cd backend
.\.venv\Scripts\alembic.exe upgrade head
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010
cd ..
npm run dev

# QA
npm run typecheck
npm run build
npm run api:test
npm run api:test:concurrency
npm run test:ui

# Inspector (contoh)
node "C:\Users\ASUS\.agents\skills\design-taste-frontend\scripts\inspect.mjs" `
  "http://localhost:3000/mutasi?demo=admin" --app --out .taste-skill/inspect-mutasi

# Lint style
node "C:\Users\ASUS\.agents\skills\design-taste-frontend\scripts\lint.mjs" `
  --app app components lib

# Reset data demo
docker compose down -v
docker compose up -d
cd backend; .\.venv\Scripts\alembic.exe upgrade head
# mulai ulang API — seed otomatis saat tabel products kosong
```

Jika port 3000 sudah dipakai:

```powershell
$conn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($conn) { $conn.OwningProcess | Select-Object -Unique | ForEach-Object { Stop-Process -Id $_ -Force } }
```

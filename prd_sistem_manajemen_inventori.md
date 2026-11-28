# Product Requirements Document (PRD)
## Sistem Manajemen Inventori, Pencatatan Harga Modal, Invoice & HPP Barang Terjual

| Atribut Dokumen | Detail |
| :--- | :--- |
| **Nama Produk** | StokKu Pro — Web Inventory & COGS (HPP) Management System |
| **Versi Dokumen** | v1.0 |
| **Status** | Siap untuk Pengembangan (*Ready for Development*) |
| **Tech Stack Utama** | Next.js (TypeScript + Tailwind CSS), Python FastAPI, PostgreSQL |
| **Target Rilis** | MVP dalam 4 Fase Pengembangan |

---

## 1. Ringkasan Eksekutif & Latar Belakang

### 1.1 Latar Belakang Masalah
Banyak operasional bisnis dan gudang mengalami kendala saat mengelola pergerakan barang secara manual atau terpisah antara catatan gudang dan catatan penjualan/invoice:
1. **Ketidaksinkronan Stok Fisik & Catatan:** Penambahan dan pengurangan stok tidak tercatat secara *real-time*, berisiko menyebabkan *overselling* (menjual barang yang stoknya sudah habis) atau keterlambatan *restock*.
2. **Distorsi Perhitungan Harga Modal Barang Terjual (HPP / COGS):** Harga modal pembelian dari *supplier* dapat berubah dari waktu ke waktu. Jika laporan penjualan hanya mengalikan kuantitas terjual dengan harga modal terbaru di master barang, maka perhitungan **Total Harga Modal Barang Terjual** dan **Profit Realisasi** historis menjadi tidak akurat.
3. **Variasi Harga Invoice:** Harga jual pada invoice pelanggan sering kali berbeda dari harga jual standar (karena diskon negosiasi atau harga korporat), sehingga harga invoice aktual harus terekam per transaksi.

### 1.2 Tujuan Produk
Membangun aplikasi web terpusat yang memungkinkan tim operasional dan manajemen untuk:
* Memantau ketersediaan stok barang beserta peringatan otomatis untuk stok menipis dan habis.
* Mencatat mutasi **Stok Masuk (Pembelian)** dengan harga modal aktual dan **Stok Keluar (Penjualan/Invoice)** dengan harga invoice aktual.
* Menghitung secara otomatis dan akurat **Nilai Modal Stok Tersedia** (aset gudang) serta **Total Harga Modal Barang Terjual (HPP)** dan **Profit Realisasi** berdasarkan *snapshot* harga modal saat transaksi terjadi.

### 1.3 Metrik Keberhasilan (Success Metrics)
* **Akurasi Data Stok (100% Atomic):** Tidak terjadi kondisi stok negatif (*race condition*) meskipun beberapa staf mencatat stok keluar secara bersamaan.
* **Akurasi Audit Keuangan:** 100% transaksi keluar menyimpan *snapshot* harga modal satuan dan harga invoice satuan secara permanen.
* **Efisiensi Operasional:** Waktu pencarian status stok, pembuatan catatan mutasi, dan pengunduhan laporan HPP/invoice berkurang hingga < 1 menit per aktivitas.

---

## 2. Target Pengguna & Manajemen Hak Akses (RBAC)

Sistem mendukung 3 peran pengguna (*Role-Based Access Control*):

| Peran (*Role*) | Deskripsi Tugas | Hak Akses Utama |
| :--- | :--- | :--- |
| **Admin / Owner** | Pemilik usaha atau manajer operasional yang memantau valuasi aset, HPP, dan profitabilitas. | Akses penuh ke seluruh modul, manajemen pengguna, edit master harga, lihat seluruh KPI finansial (Modal, HPP, Invoice, Profit), & export laporan. |
| **Staff Gudang** | Petugas penerimaan barang dan kontrol fisik gudang. | Kelola master produk, catat **Stok Masuk**, lihat status stok menipis/habis. *(Opsional: visibilitas profit penjualan dapat dibatasi).* |
| **Staff Sales / Finance** | Petugas administrasi penjualan dan penagihan invoice. | Lihat ketersediaan stok, catat **Stok Keluar (Invoice)**, kelola nomor invoice, lihat riwayat transaksi, & export laporan penjualan/HPP. |

---

## 3. Arsitektur Teknis & Tech Stack

### 3.1 Frontend — Next.js
* **Framework:** Next.js 14+ (App Router) dengan **TypeScript** untuk keamanan tipe data (*type-safety*).
* **Styling & UI:** Tailwind CSS + komponen aksesibel (misal: Shadcn UI / Radix UI) dengan dukungan format angka tabular (`tabular-nums`) untuk tabel finansial.
* **State & Data Fetching:** TanStack Query (React Query) untuk *caching*, invalidasi otomatis KPI setelah mutasi stok, dan manajemen status *loading/error*.
* **Validasi Form:** React Hook Form + Zod.

### 3.2 Backend — Python FastAPI
* **Framework:** Python 3.11+ dengan **FastAPI** (asynchronous REST API & dokumentasi otomatis OpenAPI/Swagger).
* **ORM & Migrasi:** SQLAlchemy 2.0 (Async) + Alembic untuk manajemen migrasi skema database.
* **Validasi & Serialisasi:** Pydantic v2 menggunakan tipe `Decimal` untuk seluruh kalkulasi mata uang (menghindari galat presisi *floating-point*).
* **Autentikasi:** OAuth2 dengan JWT (*Access Token* & *Refresh Token*) serta *password hashing* menggunakan Argon2 atau Bcrypt.

### 3.3 Database — PostgreSQL
* **Engine:** PostgreSQL 15+.
* **Integritas Transaksi:** Menggunakan transaksi database ACID dengan *row-level locking* (`SELECT ... FOR UPDATE`) pada tabel `products` saat memproses mutasi stok masuk/keluar agar mencegah *race condition*.
* **Presisi Numerik:** Tipe `NUMERIC(15, 2)` untuk menyimpan harga modal, harga invoice, total HPP, dan profit.

---

## 4. Spesifikasi Fungsional (Functional Requirements)

### FR-01: Autentikasi & Manajemen Pengguna
* Pengguna masuk menggunakan email dan kata sandi.
* Middleware backend memvalidasi token JWT dan memeriksa izin *role* pada setiap *endpoint*.
* Admin dapat menambah, menonaktifkan, atau mengubah peran pengguna.

### FR-02: Dashboard Ringkasan & KPI Real-Time
Dashboard terbagi menjadi dua kelompok indikator utama yang diperbarui setiap kali terjadi transaksi:

1. **Kelompok 1 — Kondisi Stok Aktif (Gudang Saat Ini):**
   * **Total Produk (SKU) & Total Unit Stok:** Jumlah jenis barang aktif beserta akumulasi seluruh unit fisik di gudang.
   * **Indikator Peringatan Stok:** Jumlah barang dengan status *Stok Menipis* ($0 < \text{stok} \le \text{min\_stok}$) dan *Stok Habis* ($\text{stok} = 0$), dilengkapi *banner* peringatan dan filter cepat.
   * **Nilai Modal Stok Tersedia:** Total valuasi aset stok yang masih ada di gudang:
     $$\text{Nilai Modal Tersedia} = \sum_{i=1}^{n} (\text{Stok Saat Ini}_i \times \text{Harga Modal Master}_i)$$
   * **Potensi Nilai Jual Stok Tersedia:** Estimasi pendapatan kotor jika seluruh stok tersisa terjual dengan harga jual default.

2. **Kelompok 2 — Rekap Penjualan Realisasi & HPP (Dapat difilter berdasarkan rentang tanggal):**
   * **Total Harga Modal Barang Terjual (HPP / COGS):** Akumulasi harga modal dari seluruh unit yang telah keluar/terjual berdasarkan *snapshot* harga modal pada saat transaksi terjadi:
     $$\text{Total HPP Terjual} = \sum (\text{Qty Keluar} \times \text{Harga Modal Snapshot})$$
   * **Total Unit Terjual:** Akumulasi kuantitas barang pada transaksi keluar.
   * **Total Pendapatan Invoice:** Akumulasi nilai penjualan berdasarkan harga invoice aktual:
     $$\text{Total Pendapatan Invoice} = \sum (\text{Qty Keluar} \times \text{Harga Invoice Tercatat})$$
   * **Total Profit Realisasi & Persentase Margin:**
     $$\text{Profit Realisasi} = \text{Total Pendapatan Invoice} - \text{Total HPP Terjual}$$
     $$\text{Margin (\%)} = \left( \frac{\text{Profit Realisasi}}{\text{Total Pendapatan Invoice}} \right) \times 100\%$$

### FR-03: Manajemen Master Produk (Data Inventori)
* **CRUD Produk:** Tambah, lihat, ubah, dan arsipkan (*soft delete*) produk dengan atribut: Kode SKU (unik), Nama Produk, Kategori, Satuan (`unit`, `pcs`, `box`, `rim`, dll.), Stok Awal/Saat Ini, Batas Minimum Stok, Harga Modal Default, dan Harga Jual/Invoice Default.
* **Pencarian & Penyaringan:** Pencarian instan berdasarkan SKU/nama barang, filter kategori, filter status stok (`Semua`, `Tersedia/Aman`, `Perlu Restock`, `Menipis`, `Habis`), serta paginasi *server-side*.
* **Kalkulasi Baris:** Menampilkan estimasi margin per unit (`Rp` dan `%`) serta total nilai modal per produk.

### FR-04: Pencatatan Mutasi Stok Masuk (Pembelian / Restock)
* Pengguna memilih produk, memasukkan **Jumlah Masuk** ($\ge 1$), **Harga Modal Tercatat** per unit, **Nomor PO / Referensi**, tanggal transaksi, dan catatan (*supplier*).
* **Opsi Pembaruan Harga Modal Master:** Pengguna dapat mencentang opsi *"Perbarui Harga Modal Master"* jika harga beli terbaru berbeda dari harga modal master sebelumnya (atau sistem dapat dikonfigurasi menggunakan *Last Purchase Cost* / *Weighted Average Cost*).
* Sistem menambah `current_stock` produk dan menyimpan log transaksi bertipe `IN`.

### FR-05: Pencatatan Mutasi Stok Keluar & Invoice (Penjualan)
* Pengguna memilih produk, memasukkan **Jumlah Keluar** ($\ge 1$), **Harga Invoice / Harga Jual Tercatat** per unit (terisi otomatis dari harga jual default produk, namun dapat diedit sesuai kesepakatan invoice), **Nomor Invoice**, tanggal transaksi, dan catatan pelanggan.
* **Validasi Stok Ketat:** Sistem menolak transaksi jika $\text{Qty Keluar} > \text{Stok Tersedia}$.
* **Mekanisme Snapshot HPP:** Saat transaksi disimpan, sistem menyalin `cost_price` produk saat itu ke kolom `unit_cost_snapshot` pada tabel transaksi. Perubahan harga modal master di kemudian hari tidak akan mengubah nilai HPP transaksi yang sudah tercatat.
* **Pratinjau Kalkulasi Langsung:** Sebelum tombol simpan ditekan, UI menampilkan stok awal $\rightarrow$ stok akhir, Total Harga Modal Terjual (HPP), Total Nilai Invoice, serta Estimasi Profit & Margin (%).

### FR-06: Riwayat Transaksi, Ringkasan Filter & Export Laporan
* Menampilkan log kronologis seluruh pergerakan `IN` dan `OUT` dengan kolom: Waktu, Jenis Mutasi, No. Referensi/Invoice, Produk (SKU & Nama), Qty, Harga Modal Satuan, Total Modal (HPP), Harga Invoice Satuan, Total Invoice, Profit Realisasi, Petugas Pencatat, dan Keterangan.
* **Bar Ringkasan Filter Aktif:** Menghitung total unit terjual, total HPP terjual, total nilai invoice, dan total profit realisasi sesuai kriteria pencarian/filter tanggal/jenis transaksi yang sedang aktif.
* **Export Laporan:** Unduh laporan riwayat transaksi dan rekap HPP ke format **CSV / Excel (`.xlsx`)**.

---

## 5. Rancangan Skema Database (PostgreSQL)

### 5.1 Struktur Tabel Utama

```sql
-- 1. Tabel Pengguna (Users)
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(30) NOT NULL CHECK (role IN ('ADMIN', 'WAREHOUSE', 'SALES')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Kategori Produk (Categories)
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) UNIQUE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Master Produk (Products)
CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sku VARCHAR(50) UNIQUE NOT NULL,
    name VARCHAR(200) NOT NULL,
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    unit VARCHAR(30) NOT NULL DEFAULT 'unit',
    current_stock INTEGER NOT NULL DEFAULT 0 CHECK (current_stock >= 0),
    min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0),
    cost_price NUMERIC(15, 2) NOT NULL DEFAULT 0.00 CHECK (cost_price >= 0),
    selling_price NUMERIC(15, 2) NOT NULL DEFAULT 0.00 CHECK (selling_price >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel Mutasi Stok & Snapshot HPP/Invoice (Stock Transactions)
CREATE TABLE stock_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_type VARCHAR(10) NOT NULL CHECK (transaction_type IN ('IN', 'OUT')),
    ref_number VARCHAR(80) NOT NULL,
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
    qty INTEGER NOT NULL CHECK (qty > 0),

    -- Snapshot Harga Modal (wajib terisi pada IN maupun OUT untuk perhitungan HPP)
    unit_cost_snapshot NUMERIC(15, 2) NOT NULL CHECK (unit_cost_snapshot >= 0),
    total_cost_amount NUMERIC(15, 2) NOT NULL CHECK (total_cost_amount >= 0),

    -- Harga & Total Invoice (terisi khusus pada transaksi OUT / penjualan)
    unit_invoice_price NUMERIC(15, 2) NULL CHECK (unit_invoice_price >= 0),
    total_invoice_amount NUMERIC(15, 2) NULL CHECK (total_invoice_amount >= 0),
    realized_profit NUMERIC(15, 2) NULL,

    notes TEXT NULL,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    transaction_date TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexing untuk performa pencarian dan agregasi laporan HPP
CREATE INDEX idx_products_sku ON products(sku);
CREATE INDEX idx_products_category ON products(category_id);
CREATE INDEX idx_trx_product_id ON stock_transactions(product_id);
CREATE INDEX idx_trx_type_date ON stock_transactions(transaction_type, transaction_date DESC);
CREATE INDEX idx_trx_ref_number ON stock_transactions(ref_number);
```

---

## 6. Spesifikasi API Utama (Python FastAPI)

Seluruh *endpoint* menggunakan prefix `/api/v1` dan mengembalikan respons JSON terstandar.

| Method | Endpoint | Deskripsi | Hak Akses |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/login` | Autentikasi pengguna dan penerbitan JWT Token. | Publik |
| `GET` | `/auth/me` | Mengambil profil & peran pengguna yang sedang login. | Semua Role |
| `GET` | `/dashboard/summary` | Mengambil KPI stok aktif serta rekap penjualan, **Total HPP Terjual**, & profit (mendukung query `?start_date=&end_date=`). | Semua Role |
| `GET` | `/products` | Daftar produk dengan pencarian (`?search=`), filter kategori (`?category_id=`), filter status stok (`?stock_status=`), & paginasi. | Semua Role |
| `POST` | `/products` | Menambahkan produk master baru (serta mencatat saldo awal jika `current_stock > 0`). | Admin, Gudang |
| `PUT` | `/products/{id}` | Memperbarui data master produk (nama, SKU, min stok, harga modal, harga jual). | Admin, Gudang |
| `DELETE` | `/products/{id}` | Menonaktifkan (*soft delete*) produk dari daftar aktif. | Admin |
| `POST` | `/transactions/stock-in` | Mencatat stok masuk (pembelian), menghitung total modal masuk, dan opsi update harga modal master. | Admin, Gudang |
| `POST` | `/transactions/stock-out` | Mencatat stok keluar (invoice), validasi stok dengan *row lock*, menyimpan `unit_cost_snapshot`, serta menghitung `total_cost_amount` (HPP) & `realized_profit`. | Admin, Sales |
| `GET` | `/transactions` | Riwayat mutasi stok lengkap beserta ringkasan agregat filter aktif (Total Unit Terjual, Total HPP, Total Invoice, Total Profit). | Semua Role |
| `GET` | `/transactions/export` | Mengunduh laporan riwayat transaksi & HPP dalam format CSV/Excel berdasarkan filter aktif. | Admin, Sales |

---

## 7. Kebutuhan Non-Fungsional (Non-Functional Requirements)

1. **Integritas Data & Concurrency:**
   * Setiap permintaan `POST /transactions/stock-out` wajib membungkus proses pembacaan stok, pengurangan stok, dan penyimpanan mutasi dalam satu blok `async with db.begin():` disertai `with_for_update()` pada baris produk terkait.
2. **Keamanan Aplikasi:**
   * Perlindungan terhadap *SQL Injection* melalui parameterized query ORM SQLAlchemy.
   * Validasi ketat seluruh input payload menggunakan schema Pydantic v2.
   * Konfigurasi CORS hanya mengizinkan domain frontend Next.js yang terdaftar.
3. **Performa & Responsivitas:**
   * Waktu respons rata-rata API `< 200ms` untuk operasi baca/tulis standar.
   * Antarmuka responsif dan nyaman digunakan di layar desktop maupun tablet gudang.
4. **Auditabilitas:**
   * Riwayat transaksi bersifat *immutable* (tidak dapat diubah sembarangan setelah tercatat); jika terjadi kesalahan input, koreksi dilakukan melalui mekanisme transaksi penyesuaian (*stock adjustment / void*) agar jejak audit HPP tetap terjaga.

---

## 8. Rencana Rilis & Tahapan Pengembangan (Roadmap)

* **Fase 1 — Fondasi & Master Data (Minggu 1):**
  * Setup repositori Next.js, FastAPI, dan PostgreSQL (Docker Compose).
  * Implementasi migrasi database Alembic, sistem login JWT + RBAC, dan CRUD Master Produk.
* **Fase 2 — Mesin Mutasi Stok & Snapshot HPP (Minggu 2):**
  * Implementasi API & UI untuk Stok Masuk dan Stok Keluar (Invoice).
  * Penerapan *row-level locking* pada pengurangan stok dan pencatatan *snapshot* harga modal untuk HPP.
* **Fase 3 — Dashboard KPI Finansial & Laporan (Minggu 3):**
  * Pembuatan kartu KPI (Stok Aktif, Nilai Modal Tersedia, **Total Harga Modal Terjual / HPP**, Pendapatan Invoice, Profit Realisasi) dengan filter tanggal.
  * Halaman Riwayat Transaksi lengkap dengan agregat dinamis dan fitur Export CSV/Excel.
* **Fase 4 — Pengujian (QA) & Deployment (Minggu 4):**
  * Pengujian skenario *concurrent stock-out*, validasi akurasi pembulatan Desimal Rupiah, UAT bersama pengguna, dan rilis ke server produksi.
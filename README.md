# StokKu Pro

Sistem manajemen inventori StokKu Pro: master produk, mutasi stok masuk/keluar dengan **snapshot HPP**, laporan finansial, dan RBAC tiga peran. Frontend Next.js sudah terhubung ke **backend FastAPI + PostgreSQL + JWT** — tidak ada lagi data di `localStorage`.

Fase 1 (fondasi & master data), Fase 2 (mesin mutasi & snapshot HPP), dan Fase 3 (KPI finansial & laporan) tetap utuh; sesi ini mengganti lapisan data prototipe dengan API sungguhan.

## Menjalankan

Butuh Docker Desktop (PostgreSQL 16) dan Python 3.11+.

```powershell
# 1. Database
docker compose up -d

# 2. Backend (sekali saja untuk dependensi)
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\alembic.exe upgrade head
cd ..

# 3. Frontend + API
npm install
npm run api      # FastAPI di http://127.0.0.1:8010
npm run dev      # Next.js di http://localhost:3000
```

Buka `http://localhost:3000`. Dokumentasi API: `http://127.0.0.1:8010/docs`.

```bash
npm run typecheck             # tsc --noEmit
npm run build                 # production build
npm run api:test              # 45 pemeriksaan alur API
npm run api:test:concurrency  # bukti anti-oversell serentak
npm run test:ui               # 19 pemeriksaan UI via browser
```

> API berjalan di port **8010** karena port 8000 dipakai relay Docker di mesin ini. Next.js mem-proxy `/api/v1/*` ke FastAPI lewat `rewrites` di `next.config.ts`, sehingga browser memanggil origin yang sama dan tidak ada preflight CORS. Ubah target dengan `API_PROXY_TARGET`, atau arahkan klien langsung dengan `NEXT_PUBLIC_API_URL`.

## Akun demo

Satu kata sandi untuk semua akun: **`stokku2026`**

| Peran | Email | Hak akses |
| --- | --- | --- |
| Admin / Owner | `rina@stokku.id` | Semua master data, kategori, tim & akses, arsip produk, stok masuk, dan stok keluar |
| Staff Gudang | `budi@stokku.id` | Tambah/ubah produk dan kategori, stok masuk; tidak dapat mencatat stok keluar, mengelola pengguna, atau mengarsipkan |
| Staff Sales | `sari@stokku.id` | Lihat produk, kategori, ringkasan, dan mutasi; catat stok keluar/invoice; tidak dapat mencatat stok masuk atau mengubah master |

Tombol akses cepat tersedia di halaman masuk. Untuk membuka peran tertentu langsung, tambahkan `?demo=admin`, `?demo=gudang`, atau `?demo=sales` pada URL. Parameter ini mengalahkan sesi tersimpan sehingga peran bisa diganti tanpa menghapus penyimpanan.

JWT access token berlaku 60 menit, refresh token 7 hari dan **dirotasi setiap kali dipakai**. Peran diperiksa di server pada setiap endpoint, bukan hanya di UI.

## Rute

| Rute | Isi |
| --- | --- |
| `/masuk` | Login, validasi, dan akses demo per peran |
| `/ringkasan` | KPI stok, kinerja penjualan (HPP/invoice/profit) dengan filter periode, antrean restock, valuasi, nilai per kategori, aktivitas |
| `/produk` | Daftar produk, filter status/kategori, pencarian, urutan, paginasi, detail/ubah, arsip & pulihkan, aksi stok masuk/keluar dari detail |
| `/mutasi` | Riwayat stok masuk/keluar, filter jenis, rentang tanggal & pencarian, ringkasan HPP/invoice/profit, ekspor CSV, detail transaksi immutable |
| `/laporan` | KPI finansial + persediaan, grafik pendapatan vs HPP, kontribusi kategori, kinerja produk, filter periode, ekspor CSV |
| `/kategori` | Statistik kategori, tabel porsi nilai modal, tambah/ubah kategori |
| `/pengguna` | Anggota ruang kerja, undang pengguna, ubah peran/status, panduan izin |

`/` mengarah ke `/masuk`. Semua rute aplikasi dijaga oleh lapisan autentikasi demo.

## Alur Fase 2

### Stok masuk

1. Pilih produk aktif, isi jumlah masuk, harga modal aktual per unit, nomor PO/referensi, tanggal, dan supplier/catatan.
2. Pratinjau menampilkan stok sebelum → sesudah, total modal masuk, modal master setelah simpan, dan stok akhir.
3. Opsi **Perbarui harga modal master** dapat dicentang bila harga beli terbaru berbeda. Tanpa centang, stok bertambah tetapi modal master tidak berubah.
4. Saat disimpan, sistem menambah stok dan menyimpan transaksi `IN` beserta `unitCostSnapshot` dan `totalCostAmount`.

### Stok keluar / invoice

1. Pilih produk aktif, isi jumlah keluar, harga invoice per unit (otomatis dari harga jual master, dapat diubah), nomor invoice, tanggal, dan pelanggan/catatan.
2. Pratinjau menampilkan stok sebelum → sesudah, HPP snapshot, total invoice, profit realisasi, dan margin.
3. **Validasi stok ketat:** transaksi ditolak bila jumlah keluar melebihi stok tersedia. Tidak ada stok negatif.
4. Saat disimpan, sistem menyalin `costPrice` master saat itu ke `unitCostSnapshot`, menghitung HPP, total invoice, dan profit realisasi, lalu mengurangi stok.

### Riwayat & detail transaksi

- `/mutasi` menampilkan log kronologis `IN` dan `OUT` dengan kolom waktu, jenis, referensi, produk (SKU & nama), qty, modal satuan, total modal/HPP, invoice satuan, total invoice, profit, petugas, dan catatan.
- Tab **Semua / Stok masuk / Stok keluar** serta pencarian berdasarkan referensi, produk, SKU, atau catatan.
- Bar ringkasan filter aktif menghitung unit keluar, HPP terjual, nilai invoice, profit, dan margin dari baris yang sedang tampil.
- Detail transaksi menampilkan snapshot modal, invoice, profit, dan perbandingan modal master saat ini vs snapshot. Transaksi bersifat **immutable** dari layar ini; tidak ada edit/hapus.
- Tabel berubah menjadi kartu bertumpuk di layar kecil. Detail transaksi dapat dibuka dari baris tabel maupun kartu mobile.

### Saldo awal & migrasi data

- Data Fase 1 (`stokku-pro:data:v1`) dimigrasikan otomatis saat pertama dibuka. Setiap produk aktif dengan stok > 0 mendapat transaksi `IN` bertipe `SALDO-AWAL` agar saldo bisa direkonsiliasi tanpa mengubah stok.
- Produk baru dengan stok awal > 0 juga otomatis membuat transaksi `SALDO-AWAL`.
- Data Fase 2 disimpan di kunci baru `stokku-pro:data:v2`. Data lama tetap dibiarkan; aplikasi menulis ke kunci v2.
- Semua commit stok memakai satu `dataRef` sinkron sebagai **single writer** di `store-provider`, sehingga dua stok keluar beruntun tidak dapat menjual melebihi stok. Ini simulasi row-level locking di klien, bukan transaksi database.

## Alur Fase 3

### Dashboard & filter tanggal

- `/ringkasan` menampilkan **Kinerja penjualan** untuk periode terpilih (7/30/90 hari atau rentang tanggal khusus): profit realisasi, pendapatan invoice, total HPP, grafik pendapatan vs HPP, dan tautan ke laporan lengkap.
- `/laporan` menggabungkan KPI finansial (profit, invoice, HPP) dengan KPI persediaan saat ini (SKU aktif, nilai modal tersedia), grafik periode, kontribusi kategori, dan tabel kinerja produk.
- Filter periode tersedia di `/ringkasan`, `/laporan`, dan `/mutasi`. Preset cepat 7/30/90 hari serta input **Dari–Sampai** khusus; semua angka rekap, grafik, dan ekspor mengikuti periode aktif.

### Ekspor CSV

- Tombol **Ekspor CSV** tersedia untuk Admin dan Sales di `/laporan` dan `/mutasi`.
- Ekspor transaksi memuat tanggal, jenis, referensi, SKU, produk, kategori, qty, modal satuan, total HPP, invoice, profit, margin, petugas, dan catatan, ditutup baris **TOTAL STOK KELUAR**.
- `/laporan` juga mengekspor tabel kinerja produk beserta baris total periode.
- Berkas memakai pemisah koma, BOM UTF-8, dan nilai angka asli agar langsung terbaca di Excel.

### Perhitungan

- Profit realisasi = total invoice − total HPP, dihitung dari snapshot modal per transaksi.
- Margin = profit ÷ pendapatan invoice.
- Rekap dan total tabel diturunkan dari baris transaksi pada periode aktif, bukan angka tetap.

## Model transaksi

```ts
interface StockTransaction {
  id: string;
  type: "IN" | "OUT";
  refNumber: string;              // nomor PO/referensi atau nomor invoice
  productId: string;
  qty: number;
  unitCostSnapshot: number;       // modal saat transaksi, bukan modal master terkini
  totalCostAmount: number;        // qty × unitCostSnapshot (HPP untuk OUT)
  unitInvoicePrice: number | null;   // hanya OUT
  totalInvoiceAmount: number | null; // hanya OUT
  realizedProfit: number | null;     // hanya OUT
  notes: string;
  actorId: string;
  transactionDate: string;        // tanggal transaksi yang dipilih pengguna
  createdAt: string;              // waktu pencatatan
}
```

`IN` menyimpan `unitInvoicePrice`, `totalInvoiceAmount`, dan `realizedProfit` sebagai `null`. `OUT` wajib memiliki ketiganya. Perubahan harga modal master setelah transaksi tidak mengubah snapshot transaksi lama.

## Data demo

- 17 SKU aktif, 5 kategori, 3 pengguna, 1 produk diarsipkan.
- 519 unit stok aktif, nilai modal **Rp 8.718.700**, potensi nilai jual **Rp 11.557.000**.
- 5 produk perlu restock: 3 menipis, 2 habis.
- 28 transaksi awal: 15 saldo awal produk aktif + 13 mutasi contoh (stok masuk dan stok keluar) yang direkonsiliasi ke stok saat ini.
- Angka rekap contoh (semua periode): invoice **Rp 1.075.000** − HPP **Rp 823.600** = profit **Rp 251.400**.
- Seed ada di `backend/app/seed.py` dan hanya dijalankan saat tabel `products` kosong. Semua angka tetap diturunkan dari baris produk dan transaksi, bukan diketik di komponen.

Data tersimpan di PostgreSQL, sehingga perubahan dari satu perangkat terlihat di perangkat lain yang memakai database yang sama. Untuk kembali ke data contoh, lihat **Reset data demo** di bawah.

## Reset data demo

```powershell
docker compose down -v      # hapus volume PostgreSQL
docker compose up -d
cd backend
.\.venv\Scripts\alembic.exe upgrade head
# mulai ulang API — seed berjalan otomatis karena tabel products kosong
```

## Batasan saat ini

- **Invoice satu baris.** Satu transaksi mewakili satu produk. Invoice multi-item, nomor invoice berulang, pajak, diskon per baris, dan pembayaran belum ada.
- **Belum ada void/koreksi transaksi.** Transaksi tidak dapat diedit/dihapus dari UI maupun API. Mekanisme stock adjustment/void adalah lingkup berikutnya.
- **Ekspor CSV, bukan Excel asli.** Berkas `.csv` kompatibel Excel; belum ada `.xlsx` multi-sheet atau laporan terjadwal. Penyusunan CSV dan agregasi laporan periode masih dihitung di peramban; belum ada endpoint laporan di server.
- **Belum ada refresh data otomatis.** Setelah mutasi, aplikasi memuat ulang seluruh dataset (produk, kategori, pengguna, transaksi, aktivitas) — cukup untuk skala demo, belum paginasi server di UI.
- **Belum ada unggah berkas atau email undangan.** Undangan pengguna langsung membuat akun aktif dengan kata sandi demo.
- **`JWT_SECRET` masih nilai dev** di `backend/.env`; ganti sebelum deploy.
- **Data contoh, bukan data pelanggan.**

## Catatan desain

Arah visual tetap **framed sheet**: bingkai stone bertona rendah, lembar kerja putih, sidebar dan top bar menyatu dengan ground. Satu hue data teal (`#166a5d`) dipakai pada gauge stok, bar nilai kategori, indikator stok masuk, dan sinyal status; chrome tetap netral. IBM Plex Sans untuk teks, IBM Plex Mono hanya untuk SKU dan ID.

Elemen tanda tangan tetap **gauge stok terhadap batas minimum**. Fase 2 menambahkan **movement pill** (`Masuk`/`Keluar`), ringkasan filter empat kolom, ledger bertab, kartu mobile, dan sheet transaksi dengan pratinjau live. Fase 3 menambahkan **grafik batang pendapatan vs HPP** (teal untuk data utama, abu netral untuk pembanding), segmented filter periode, bar kontribusi kategori, dan tabel kinerja produk. Warna teal hanya menandai data/status; tombol utama tetap near-black.

Integrasi backend menambahkan dua keadaan yang dulu tidak ada: **banner sinkronisasi** bergaya notice amber di atas konten bila API tidak terjangkau (dengan tombol *Coba lagi*), dan label tombol `Menyimpan…` pada form agar klik ganda tidak mengirim dua transaksi. Keduanya memakai token warna yang sudah ada, tanpa sistem visual baru.

Hasil pemeriksaan `design-taste-frontend` (desktop 1440, tablet 768, mobile 390): **0 FAIL** untuk `/masuk`, `/ringkasan`, `/produk`, `/mutasi`, `/laporan`, `/kategori`, dan `/pengguna`. WARN `tiny-text` tetap disengaja pada tabel padat: nilai utama 13px+, sedangkan SKU, kategori, timestamp, dan catatan memakai 11–12px sesuai aturan meta aplikasi. Tidak ada teks di bawah 11px.

## Struktur

```text
app/
  (app)/ringkasan|produk|mutasi|laporan|kategori|pengguna   layar aplikasi
  masuk/                                            login
  globals.css                                       sistem visual & responsif
components/
  app-shell.tsx        sidebar, topbar, search, mobile nav, guard, banner sinkron
  auth-provider.tsx    sesi JWT, login/logout, ?demo=
  store-provider.tsx   state dari API, aksi tulis + muat ulang
  product-sheet.tsx    form tambah/detail/ubah/arsip produk + aksi stok
  stock-sheet.tsx      form stok masuk/keluar, validasi, pratinjau live
  period-filter.tsx    preset 7/30/90 hari + rentang tanggal khusus
  finance-chart.tsx    grafik batang pendapatan vs HPP
  ui.tsx               Button, Sheet, PageHeader, StockGauge, MovementPill, dll.
lib/
  types.ts             tipe domain, peran, tipe transaksi
  api-client.ts        klien HTTP, penyimpanan sesi, refresh token otomatis
  inventory.ts         status stok, ringkasan, izin, rekap transaksi
  reporting.ts         periode, agregasi laporan, grafik, ekspor CSV
  format.ts            IDR, angka, persen, tanggal, input tanggal
backend/
  app/                 FastAPI: models, schemas, security, routers, seed
  alembic/             migrasi skema
  tests/               alur API + bukti konkurensi
tests/
  ui-flows.mjs         alur UI nyata via Chrome (login, CRUD, stok keluar, RBAC)
```

## Status integrasi

Backend sudah menangani seluruh lapisan tulis dan otorisasi:

- JWT access/refresh dengan rotasi token; `auth_provider` memperbarui sesi otomatis saat access token kedaluwarsa.
- `store-provider` tidak lagi menyimpan data di `localStorage`; ia memuat dari API dan memuat ulang setelah setiap aksi tulis berhasil.
- `POST /transactions/stock-out` memakai `SELECT ... FOR UPDATE` pada baris produk; `tests/test_concurrency.py` membuktikan permintaan serentak pada stok 3 menghasilkan tepat 3 transaksi dan stok akhir 0.
- `POST /transactions/stock-in` hanya memperbarui `cost_price` master bila `updateMasterCost` dikirim.
- RBAC diperiksa per endpoint (`require_roles`), bukan hanya menyembunyikan tombol.

Catatan performa yang sudah diperbaiki pada sesi ini:

- **Preflight CORS dihapus.** Memanggil FastAPI langsung dari `localhost:3000` memicu preflight untuk setiap request ber-`Authorization` (~150–450ms per request). Next.js kini mem-proxy `/api/v1/*`, jadi browser memanggil origin yang sama. Latensi halaman turun dari ~1,3–5,8s menjadi ~0,36–1,1s.
- **Satu login per sesi.** Demo link memakai ulang sesi tersimpan untuk peran yang sama, dan request login yang sedang berjalan dibagi (Strict Mode tidak lagi mengirim dua `POST /auth/login`).
- **Satu muat data per sesi.** `store-provider` men-dedupe pemuatan per access token; aksi tulis mengosongkan dedupe agar layar langsung menampilkan data terbaru.
- **Biaya bcrypt diturunkan ke 10 rounds** (batas bawah OWASP) agar verifikasi kata sandi tidak mendominasi waktu muat di Windows.

API sendiri merespons 24–33ms per endpoint pada dataset demo (target PRD <200ms).

Diverifikasi pada sesi ini: `npm run typecheck` lulus, `npm run build` lulus (10 halaman static), 45/45 tes alur API lulus, 5/5 tes konkurensi lulus, 19/19 tes UI browser lulus, dan `design-taste-frontend` **0 FAIL** di ketujuh halaman.

## Langkah berikutnya

1. **Fase 2 lanjutan:** invoice multi-item, void/stock adjustment dengan jejak audit.
2. **Server-side reporting:** endpoint agregasi laporan dan paginasi agar ekspor tidak lagi menyusun CSV di klien.
3. **Fase 4 — QA & deployment:** uji beban, pembulatan Rupiah end-to-end, hardening (`JWT_SECRET`, CORS produksi), dan deployment.

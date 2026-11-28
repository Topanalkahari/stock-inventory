# StokKu Pro — Compact Session Context

> Dokumen handoff untuk melanjutkan pekerjaan di sesi baru tanpa kehilangan konteks.
> Terakhir diperbarui: 27 November 2026.
> Status: **Fase 1 selesai** dan **Fase 2 selesai sebagai prototipe frontend** serta sudah diverifikasi.

---

## 0. Snapshot Sesi Terakhir (27 November 2026)

- **Fase 2 frontend selesai:** stok masuk, stok keluar/invoice, snapshot HPP, ledger `/mutasi`, migrasi v1 → v2, RBAC, dan responsif.
- **Perubahan terakhir:**
  - Pratinjau di `components/stock-sheet.tsx` dipindah sebelum bagian Catatan; Catatan sekarang berada setelah pratinjau agar HPP/invoice/profit terlihat lebih awal.
  - Tabel `/mutasi` memakai tabular numerals; ukuran teks utama dinaikkan ke 13px.
  - Copy login, footer, dan panel izin `/pengguna` diperbarui ke Fase 2.
  - `README.md` dan `compact.md` diperbarui.
- **Verifikasi terakhir:**
  - `npm run typecheck` lulus.
  - `npm run build` lulus, 9 halaman static.
  - Uji alur browser (CDP): **24/24 lolos**.
  - Design inspector: **0 FAIL** di `/masuk`, `/ringkasan`, `/produk`, `/mutasi`, dan `/pengguna`; WARN hanya `tiny-text`.
  - Lint skill: **0 FAIL, 11 WARN** defensible.
- **Dev server** aktif di `http://localhost:3000` saat handoff.
- **Aset QA:** `.taste-skill/inspect-masuk/`, `inspect-pengguna/`, `inspect-mutasi/`, `inspect-produk/`, `inspect-ringkasan/`, dan `inspect-stock/`.
- **Catatan terbuka:** topbar masih menampilkan 24 Nov 2026; backend, row lock nyata, invoice multi-item, void/adjustment, filter tanggal, dan ekspor belum ada.
- **Rekomendasi sesi berikutnya:** integrasi FastAPI + PostgreSQL + JWT untuk Fase 1–2, lalu lanjut Fase 3. Detail ada di bagian 12.

---

## 1. Misi & Status

Membangun aplikasi manajemen inventori **StokKu Pro** berbahasa Indonesia, mengikuti PRD `prd_sistem_manajemen_inventori.md`.

Sudah selesai:

- **Fase 1 — Fondasi & Master Data:** login demo, RBAC, produk, kategori, pengguna, ringkasan operasional.
- **Fase 2 — Mesin Mutasi Stok & Snapshot HPP:** stok masuk, stok keluar/invoice, validasi stok ketat, snapshot modal per transaksi, ledger mutasi, filter dan rekap HPP/invoice/profit, migrasi data v1 → v2.

Belum dikerjakan:

- Backend FastAPI/PostgreSQL/JWT.
- Invoice multi-item, void/adjustment, pembayaran.
- KPI finansial di dashboard, filter rentang tanggal, ekspor CSV/Excel (Fase 3).
- QA hardening dan deployment (Fase 4).

---

## 2. Kondisi Proyek

- Lokasi: `D:\stock-inventory`
- Bukan repositori git.
- Dev server: `http://localhost:3000` (aktif saat handoff; jalankan `npm run dev` bila belum aktif).
- Next.js 16.4.6 + React 19.3.1 + TypeScript 5.7.
- Data di `localStorage`; tidak ada backend.
- Build produksi dan typecheck lulus.
- Design inspector: **0 FAIL** untuk `/masuk`, `/ringkasan`, `/produk`, `/mutasi`, dan `/pengguna`.

Perintah:

```bash
npm run dev        # http://localhost:3000
npm run typecheck  # tsc --noEmit
npm run build      # next build
```

> `AGENTS.md` berisi aturan Next.js versi ini. Baca panduan di `node_modules/next/dist/docs/` sebelum menulis kode Next.js. Blok aturan itu ditulis otomatis oleh `next dev`; jangan menghapusnya dari diff.

---

## 3. Akun Demo & RBAC

Satu kata sandi: **`stokku2026`**

| Peran | Email | Hak akses |
| --- | --- | --- |
| `ADMIN` — Admin / Owner | `rina@stokku.id` | Semua master data, kategori, tim & akses, arsip/pulihkan, stok masuk, stok keluar |
| `WAREHOUSE` — Staff Gudang | `budi@stokku.id` | Tambah/ubah produk & kategori, stok masuk; tidak bisa stok keluar, mengelola pengguna, atau mengarsipkan |
| `SALES` — Staff Sales | `sari@stokku.id` | Lihat produk/kategori/ringkasan/mutasi, stok keluar; tidak bisa stok masuk atau mengubah master |

Aturan izin di `lib/inventory.ts`:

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
- Parameter `?demo=` **mengalahkan sesi tersimpan**, sehingga peran bisa diganti tanpa menghapus `localStorage`.
- Pembatasan tombol adalah RBAC sisi klien; otorisasi server belum ada.

---

## 4. Rute

| Rute | Isi |
| --- | --- |
| `/` | Redirect ke `/masuk` |
| `/masuk` | Login, validasi, tombol akses demo per peran |
| `/ringkasan` | KPI stok, antrean restock, valuasi, nilai per kategori, aktivitas |
| `/produk` | Daftar produk, tab status, pencarian, filter kategori, urutan, paginasi, detail/ubah, arsip & pulihkan, aksi stok dari detail |
| `/mutasi` | Ledger stok masuk/keluar, tab jenis, pencarian, rekap filter, detail transaksi immutable |
| `/kategori` | Statistik kategori, tabel porsi nilai modal, tambah/ubah kategori |
| `/pengguna` | Anggota ruang kerja, undang pengguna, ubah peran/status, panduan izin |

Semua rute aplikasi dijaga lapisan autentikasi demo di `components/app-shell.tsx`.

---

## 5. Data Demo & Penyimpanan

Sumber data: `lib/seed.ts`. Angka dashboard dan rekap dihitung dari baris produk/transaksi, bukan hardcode.

- 17 SKU aktif, 5 kategori, 3 pengguna, 1 produk diarsipkan.
- 519 unit stok aktif.
- Nilai modal: **Rp 8.718.700**.
- Potensi nilai jual: **Rp 11.557.000**.
- 5 produk perlu restock: 3 menipis, 2 habis.
- 28 transaksi awal: **15 saldo awal** produk aktif + **13 mutasi contoh** (`IN`/`OUT`) yang direkonsiliasi ke stok saat ini.

Kunci penyimpanan:

- Data Fase 2: `stokku-pro:data:v2`
- Data Fase 1 lama: `stokku-pro:data:v1` (dibaca sekali untuk migrasi, tidak ditimpa)
- Sesi: `stokku-pro:session:v1`

Data bersifat per-browser. Menghapus data situs mengembalikan seed awal. Semua nama, produk, pengguna, dan aktivitas adalah **data contoh**, bukan data pelanggan.

### Migrasi & saldo awal

- Saat v2 belum ada, `store-provider` membaca v1 lalu membuat transaksi `IN` bertipe `SALDO-AWAL` untuk setiap produk aktif dengan stok > 0.
- Produk baru dengan stok awal > 0 juga otomatis membuat transaksi `SALDO-AWAL`.
- Stok tidak diubah oleh migrasi; saldo awal hanya menjelaskan saldo berjalan.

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

Invarian:

- `IN`: `unitInvoicePrice`, `totalInvoiceAmount`, `realizedProfit` = `null`; `totalCostAmount = qty × unitCostSnapshot`.
- `OUT`: ketiga field invoice/profit wajib terisi; `unitCostSnapshot = product.costPrice` saat commit; `totalCostAmount = qty × unitCostSnapshot`; `totalInvoiceAmount = qty × unitInvoicePrice`; `realizedProfit = totalInvoiceAmount − totalCostAmount`.
- `OUT` ditolak bila `qty > product.stock`.
- `qty` harus bilangan bulat ≥ 1; harga tidak boleh negatif; referensi wajib; tanggal harus valid.
- Transaksi tidak diedit/dihapus dari UI. Perubahan modal master setelahnya tidak mengubah snapshot lama.

---

## 7. Keputusan Fase 2

- **LocalStorage v2, bukan backend dulu.** Fase 2 tetap prototipe frontend; model data dibuat mendekati skema PostgreSQL di PRD.
- **Ledger transaksi, bukan sekadar update stok.** Semua perubahan stok lewat `StockTransaction` agar HPP bisa diaudit.
- **Snapshot modal saat commit.** `createStockOut` menyalin `costPrice` ke `unitCostSnapshot`; `createStockIn` menyimpan harga beli aktual sebagai snapshot.
- **Single-writer sinkron.** `dataRef` di `store-provider` membaca dan menulis state terbaru dalam satu `commit()`, sehingga dua stok keluar beruntun tidak bisa oversell dalam satu tab. Ini simulasi `SELECT ... FOR UPDATE`, bukan jaminan ACID lintas tab.
- **Seed yang direkonsiliasi.** Saldo awal dihitung dari stok saat ini dikurangi net mutasi contoh, sehingga ledger dan master selalu cocok.
- **UI pratinjau live.** Sheet stok menampilkan stok sebelum → sesudah, HPP/total modal, invoice, profit, margin, dan gauge batas minimum. Catatan dipindah setelah pratinjau agar nilai utama terlihat lebih awal.
- **Riwayat immutable.** Detail transaksi hanya membaca snapshot; tidak ada tombol edit/hapus.
- **Fase 3 tetap terpisah.** Filter tanggal, KPI finansial dashboard, dan ekspor belum dikerjakan.

---

## 8. Struktur & Tanggung Jawab File

```text
app/
  layout.tsx                      root layout, font, metadata
  page.tsx                        redirect / -> /masuk
  globals.css                     design system, layout, komponen mutasi, responsif
  masuk/page.tsx                  login
  (app)/layout.tsx                layout aplikasi + auth guard
  (app)/ringkasan/page.tsx        dashboard
  (app)/produk/page.tsx           daftar & alur produk + stock sheet
  (app)/mutasi/page.tsx           ledger, filter, rekap, detail transaksi
  (app)/kategori/page.tsx         manajemen kategori
  (app)/pengguna/page.tsx         tim & RBAC
components/
  app-shell.tsx                   sidebar, topbar, search, mobile nav, guard
  auth-provider.tsx               sesi demo, login/logout, ?demo=
  store-provider.tsx              CRUD, ledger, migrasi v1 -> v2, commit stok atomik
  product-sheet.tsx               form produk + action bar mutasi stok
  stock-sheet.tsx                 form stok masuk/keluar + validasi + pratinjau
  ui.tsx                          Button, Sheet, PageHeader, StockGauge, MovementPill
  toast-provider.tsx              notifikasi
  providers.tsx                   komposisi provider
  icon.tsx                        ikon SVG (termasuk mutasi, stockIn, stockOut)
lib/
  types.ts                        tipe domain, peran, tipe transaksi
  seed.ts                         data demo, saldo awal, 13 mutasi contoh
  inventory.ts                    status stok, ringkasan, izin, rekap transaksi
  format.ts                       IDR, angka, persen, tanggal, input tanggal
```

Aset QA:

- `.taste-skill/direction.json` — arah desain.
- `.taste-skill/inspect-masuk/`, `inspect-pengguna/`, `inspect-mutasi/`, `inspect-produk/`, `inspect-ringkasan/` — screenshot + `report.json`.
- `.taste-skill/inspect-stock/` — screenshot sheet stok masuk/keluar, oversell, dan mobile.

---

## 9. Perilaku Penting

- **Auth:** sesi di `localStorage`; `?demo=` diprioritaskan. Login normal menghapus parameter demo.
- **Data:** semua mutasi lewat `store-provider` dan langsung dipersist ke v2.
- **Stok masuk:** menambah stok; opsional memperbarui `costPrice` master; snapshot modal masuk tetap tersimpan.
- **Stok keluar:** memotong stok; snapshot modal diambil dari master saat commit; harga invoice bisa berbeda dari harga jual master.
- **Oversell:** validasi di form dan engine; pesan `Stok tersedia hanya N unit.`; stok dan ledger tidak berubah.
- **Rekap filter:** mengikuti tab jenis + pencarian; unit keluar, HPP, invoice, profit, margin dihitung dari baris yang tampil.
- **Detail:** membandingkan modal master saat ini dengan snapshot transaksi; transaksi lama tetap memakai HPP lama.
- **Responsif:** tabel ledger menjadi kartu di ≤820px; filter summary 2×2; form dan preview menyesuaikan di ≤620px.
- **Client-rendered shell:** HTML awal menampilkan frame loading; inspector harus menunggu hidrasi. Ini bukan bug.
- **Tanggal UI:** topbar masih menampilkan 24 Nov 2026 dan `formatActivityTime` masih memakai acuan tetap; belum terhubung ke tanggal sistem.

---

## 10. QA yang Sudah Dilakukan

### Build & tipe

```bash
npm run typecheck   # lulus
npm run build       # lulus, 9 halaman static
```

### Uji alur browser (CDP)

Hasil terakhir: **24/24 lolos**.

- Seed v2: 17 produk aktif, 519 unit, 28 transaksi.
- Pratinjau stok keluar: 42 → 40 rim, HPP Rp 104.000, invoice Rp 60.000, profit −Rp 44.000, margin −73,3%.
- Simpan stok keluar: stok 42 → 40; snapshot modal = Rp 52.000; total HPP = Rp 104.000; invoice = Rp 60.000; profit = −Rp 44.000.
- Oversell qty 41 dari stok 40: ditolak, tidak ada transaksi/stok berubah, pesan stok tampil.
- Stok masuk qty 5 @ Rp 20.000 + centang master: stok 40 → 45; modal master menjadi Rp 20.000; snapshot dan total modal benar.
- Snapshot transaksi `OUT` lama tetap Rp 52.000 setelah modal master berubah menjadi Rp 20.000.
- Reload: transaksi tetap ada; tidak ada exception halaman.
- RBAC: gudang hanya melihat stok masuk; sales hanya melihat stok keluar.
- Detail produk membuka sheet stok dengan produk terpilih.
- Mobile 390px: sheet, pratinjau, dan kartu ledger tampil.

### Design inspector

```bash
node "C:\Users\ASUS\.agents\skills\design-taste-frontend\scripts\inspect.mjs" \
  "http://localhost:3000/mutasi?demo=admin" --app --out .taste-skill/inspect-mutasi
```

Hasil pada 1440 / 768 / 390:

- `/mutasi` — 0 FAIL; WARN `tiny-text` (tabel padat).
- `/produk` — 0 FAIL; WARN `tiny-text` di tablet/mobile.
- `/ringkasan` — 0 FAIL; WARN `tiny-text`.
- `/masuk` — 0 FAIL; WARN `tiny-text`.
- `/pengguna` — 0 FAIL; WARN `tiny-text`.

WARN `tiny-text` dianggap **disengaja**: nilai utama 13px+, SKU/kategori/timestamp/catatan 11–12px. Tidak ada teks di bawah 11px. Setelah penyesuaian, angka ledger memakai tabular numerals.

### Lint skill

- 0 FAIL, 11 WARN pada seluruh proyek.
- WARN terutama token monospace dan shadow overlay yang memang dipakai untuk sheet/toast; sebagian besar defensible.

---

## 11. Batasan & Utang Teknis

- **Tidak ada backend.** Tidak ada FastAPI, PostgreSQL, Alembic, JWT, atau API.
- **Auth & RBAC demo.** Password dibagikan dan dicek di klien.
- **Row lock simulasi.** Hanya single-writer dalam satu tab; bukan ACID lintas tab/perangkat.
- **Invoice satu baris.** Belum ada multi-item, pajak, diskon per baris, pembayaran, atau nomor invoice berulang.
- **Belum ada void/adjustment.** Koreksi transaksi belum tersedia; ledger immutable dari UI.
- **Belum ada filter tanggal, ekspor CSV/Excel, atau KPI finansial dashboard.** Rekap HPP/invoice/profit ada di `/mutasi`; laporan masuk Fase 3.
- **Belum ada email undangan/unggah berkas.**
- Data hanya di `localStorage`; tidak sinkron antar-perangkat.
- Seed dan angka demo harus tetap disebut sebagai data contoh.
- Topbar dan beberapa label waktu masih memakai tanggal demo tetap.

---

## 12. Langkah Berikutnya

1. **Integrasi backend Fase 1–2**
   - Scaffold FastAPI + PostgreSQL + Docker Compose.
   - Migrasi Alembic untuk users, categories, products, stock_transactions.
   - Endpoint CRUD + `POST /transactions/stock-in` dan `/transactions/stock-out`.
   - Transaksi ACID + `SELECT ... FOR UPDATE` pada baris produk.
   - JWT access/refresh + RBAC server.
   - Ganti `store-provider` dengan klien API; pertahankan bentuk `lib/types.ts`.
2. **Penyempurnaan Fase 2**
   - Invoice multi-item.
   - Void/stock adjustment dengan jejak audit.
   - Filter rentang tanggal pada ledger.
3. **Fase 3**
   - KPI finansial di dashboard: HPP terjual, pendapatan invoice, profit realisasi.
   - Laporan HPP/invoice, filter tanggal, ekspor CSV/Excel.
4. **Fase 4**
   - QA, hardening, deployment.

---

## 13. Cara Memulai Sesi Baru

Tempel prompt berikut:

> Lanjutkan proyek StokKu Pro di `D:\stock-inventory`. Baca `compact.md` dan `README.md` terlebih dahulu. Fase 1 dan Fase 2 frontend sudah selesai dan terverifikasi; dev server berjalan di `http://localhost:3000`. Jangan mengulang pekerjaan yang sudah ada. Tugas berikutnya: [tulis tugas spesifik, mis. integrasi FastAPI/PostgreSQL/JWT, invoice multi-item, atau Fase 3]. Ikuti aturan `AGENTS.md` dan skill `design-taste-frontend` untuk perubahan UI.

---

## 14. Perintah Referensi Cepat

```bash
# Dev
npm run dev

# Cek tipe & build
npm run typecheck
npm run build

# Inspector (contoh)
node "C:\Users\ASUS\.agents\skills\design-taste-frontend\scripts\inspect.mjs" \
  "http://localhost:3000/mutasi?demo=admin" --app --out .taste-skill/inspect-mutasi

# Lint style
node "C:\Users\ASUS\.agents\skills\design-taste-frontend\scripts\lint.mjs" \
  --app app components lib
```

Jika port 3000 sudah dipakai:

```powershell
$conn = Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue
if ($conn) { $conn.OwningProcess | Select-Object -Unique | ForEach-Object { Stop-Process -Id $_ -Force } }
```

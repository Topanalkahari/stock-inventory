# StokKu Pro — Compact Session Context

> Dokumen handoff untuk melanjutkan pekerjaan di sesi baru tanpa kehilangan konteks.
> Terakhir diperbarui: 28 November 2026.
> Status: **Fase 1, Fase 2, dan Fase 3 selesai sebagai prototipe frontend** serta sudah diverifikasi.

---

## 0. Snapshot Sesi Terakhir (28 November 2026)

- **Fase 3 frontend selesai:** KPI finansial dengan filter periode, halaman `/laporan`, grafik pendapatan vs HPP, kontribusi kategori, kinerja produk, filter tanggal di `/mutasi`, dan ekspor CSV untuk Admin/Sales.
- **Status Fase sebelumnya:** Fase 1 (master data, RBAC, ringkasan) dan Fase 2 (stok masuk/keluar, snapshot HPP, ledger, migrasi v1 → v2) tetap utuh dan terverifikasi.
- **Perubahan terakhir (file):**
  - `app/globals.css` — menambahkan seluruh styling Fase 3: `period-bar`/`period-presets`/`period-date`, `finance-chart` (grid, sumbu, batang berpasangan), `sales-panel`/`sales-kpi`, `kpi-row-5`/`kpi-cell-lead`, `report-filter`, `report-grid`, `report-category-*`, `report-table`/`report-mobile-*`, `report-export-note`, plus responsif 1180/1100/820/620px. Sebelumnya halaman/komponen Fase 3 sudah ada tetapi belum ter-style sama sekali.
  - `app/(app)/mutasi/page.tsx` — `PeriodFilter` kini benar-benar dirender di toolbar; `hasPeriod` dipakai untuk menampilkan periode aktif di meta daftar. Sebelumnya filter tidak tampil dan `hasPeriod` tidak terpakai.
  - `README.md` dan `compact.md` diperbarui ke Fase 3.
- **Arah desain yang dipertahankan:** sistem **framed sheet** yang sudah ada (border tipis, tanpa shadow/gradien, radius kontrol 4–6px). Teal `#166a5d` hanya untuk data utama (pendapatan, profit, selisih, fokus); HPP memakai abu netral `#c3beb4` sebagai pembanding. Angka memakai tabular numerals; grafik tanpa tooltip dekoratif. KPI profit menjadi angka pemimpin (lead) di laporan.
- **Catatan repositori:** `tsconfig.json` berubah format otomatis karena `next dev` (menambah `.next/dev/dev/types/**/*.ts`), bukan perubahan manual. `.commandcode/settings.json` belum dilacak git. Belum ada commit untuk Fase 3.
- **Verifikasi terakhir:**
  - `npm run typecheck` lulus.
  - `npm run build` lulus, 10 halaman static (termasuk `/laporan`).
  - Design inspector: **0 FAIL** di `/ringkasan`, `/mutasi`, dan `/laporan`; WARN hanya `tiny-text` (11–12px meta, disengaja).
  - Lint skill: **0 FAIL, 12 WARN** defensible (mono ID, shadow overlay, zero-padding tanggal, em dash).
- **Dev server:** dihentikan setelah build; jalankan `npm run dev` untuk `http://localhost:3000`.
- **Aset QA:** `.taste-skill/inspect-ringkasan/`, `inspect-mutasi/`, `inspect-laporan/`, plus aset Fase 1–2.
- **Catatan terbuka:** topbar sudah memakai tanggal sistem; backend, row lock nyata, invoice multi-item, void/adjustment, dan ekspor `.xlsx` belum ada.
- **Rekomendasi sesi berikutnya:** integrasi FastAPI + PostgreSQL + JWT, lalu Fase 4 (QA & deployment). Detail ada di bagian 12.

---

## 1. Misi & Status

Membangun aplikasi manajemen inventori **StokKu Pro** berbahasa Indonesia, mengikuti PRD `prd_sistem_manajemen_inventori.md`.

Sudah selesai:

- **Fase 1 — Fondasi & Master Data:** login demo, RBAC, produk, kategori, pengguna, ringkasan operasional.
- **Fase 2 — Mesin Mutasi Stok & Snapshot HPP:** stok masuk, stok keluar/invoice, validasi stok ketat, snapshot modal per transaksi, ledger mutasi, filter dan rekap HPP/invoice/profit, migrasi data v1 → v2.
- **Fase 3 — Dashboard KPI Finansial & Laporan:** KPI profit/invoice/HPP dengan filter periode, kinerja penjualan di ringkasan, halaman laporan, grafik pendapatan vs HPP, kontribusi kategori, kinerja produk, filter tanggal di mutasi, ekspor CSV (Admin/Sales).

Belum dikerjakan:

- Backend FastAPI/PostgreSQL/JWT.
- Invoice multi-item, void/adjustment, pembayaran.
- Ekspor `.xlsx` asli dan laporan terjadwal.
- QA hardening dan deployment (Fase 4).

---

## 2. Kondisi Proyek

- Lokasi: `D:\stock-inventory`
- Repositori git lokal (commit awal `ab1d107`).
- Dev server: `http://localhost:3000` (jalankan `npm run dev`; hentikan setelah selesai).
- Next.js 16.4.6 + React 19.3.1 + TypeScript 5.7.
- Data di `localStorage`; tidak ada backend.
- Build produksi dan typecheck lulus.
- Design inspector: **0 FAIL** untuk `/masuk`, `/ringkasan`, `/produk`, `/mutasi`, `/laporan`, dan `/pengguna`.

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
| `/ringkasan` | KPI stok, kinerja penjualan (HPP/invoice/profit) dengan filter periode, antrean restock, valuasi, nilai per kategori, aktivitas |
| `/produk` | Daftar produk, tab status, pencarian, filter kategori, urutan, paginasi, detail/ubah, arsip & pulihkan, aksi stok dari detail |
| `/mutasi` | Ledger stok masuk/keluar, tab jenis, filter periode & pencarian, rekap filter, ekspor CSV, detail transaksi immutable |
| `/laporan` | KPI finansial + persediaan, grafik pendapatan vs HPP, kontribusi kategori, kinerja produk, filter periode, ekspor CSV |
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

## 7. Keputusan Teknis Fase 2–3

- **LocalStorage v2, bukan backend dulu.** Fase 2 tetap prototipe frontend; model data dibuat mendekati skema PostgreSQL di PRD.
- **Ledger transaksi, bukan sekadar update stok.** Semua perubahan stok lewat `StockTransaction` agar HPP bisa diaudit.
- **Snapshot modal saat commit.** `createStockOut` menyalin `costPrice` ke `unitCostSnapshot`; `createStockIn` menyimpan harga beli aktual sebagai snapshot.
- **Single-writer sinkron.** `dataRef` di `store-provider` membaca dan menulis state terbaru dalam satu `commit()`, sehingga dua stok keluar beruntun tidak bisa oversell dalam satu tab. Ini simulasi `SELECT ... FOR UPDATE`, bukan jaminan ACID lintas tab.
- **Seed yang direkonsiliasi.** Saldo awal dihitung dari stok saat ini dikurangi net mutasi contoh, sehingga ledger dan master selalu cocok.
- **UI pratinjau live.** Sheet stok menampilkan stok sebelum → sesudah, HPP/total modal, invoice, profit, margin, dan gauge batas minimum. Catatan dipindah setelah pratinjau agar nilai utama terlihat lebih awal.
- **Riwayat immutable.** Detail transaksi hanya membaca snapshot; tidak ada tombol edit/hapus.
- **Fase 3 terpisah di `lib/reporting.ts`.** Periode (`PeriodFilter`: 7/30/90 hari + custom), agregasi laporan, grafik, dan CSV adalah fungsi murni yang menerima data dari store; tidak mengubah model transaksi Fase 2.
- **Satu sumber agregasi.** Ringkasan, laporan, rekap mutasi, grafik, dan ekspor memakai `filterByPeriod` + `summarizeTransactions` yang sama, sehingga invoice − HPP = profit konsisten di semua layar.
- **CSS Fase 3 baru ditambahkan sesi ini.** Komponen sudah ada tetapi belum punya gaya; desain mengikuti framed sheet Fase 1–2, bukan sistem baru.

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
  (app)/mutasi/page.tsx           ledger, filter periode & jenis, rekap, ekspor, detail
  (app)/laporan/page.tsx          KPI finansial, grafik, kategori, kinerja produk, ekspor
  (app)/kategori/page.tsx         manajemen kategori
  (app)/pengguna/page.tsx         tim & RBAC
components/
  app-shell.tsx                   sidebar, topbar, search, mobile nav, guard
  auth-provider.tsx               sesi demo, login/logout, ?demo=
  store-provider.tsx              CRUD, ledger, migrasi v1 -> v2, commit stok atomik
  product-sheet.tsx               form produk + action bar mutasi stok
  stock-sheet.tsx                 form stok masuk/keluar + validasi + pratinjau
  period-filter.tsx               preset 7/30/90 hari + rentang tanggal khusus
  finance-chart.tsx               grafik batang pendapatan vs HPP
  ui.tsx                          Button, Sheet, PageHeader, StockGauge, MovementPill
  toast-provider.tsx              notifikasi
  providers.tsx                   komposisi provider
  icon.tsx                        ikon SVG (termasuk mutasi, stockIn, stockOut, laporan)
lib/
  types.ts                        tipe domain, peran, tipe transaksi
  seed.ts                         data demo, saldo awal, 13 mutasi contoh
  inventory.ts                    status stok, ringkasan, izin, rekap transaksi
  reporting.ts                    periode, agregasi laporan, grafik, ekspor CSV
  format.ts                       IDR, angka, persen, tanggal, input tanggal
```

Aset QA:

- `.taste-skill/direction.json` — arah desain.
- `.taste-skill/inspect-masuk/`, `inspect-pengguna/`, `inspect-mutasi/`, `inspect-produk/`, `inspect-ringkasan/`, `inspect-laporan/` — screenshot + `report.json`.
- `.taste-skill/inspect-stock/` — screenshot sheet stok masuk/keluar, oversell, dan mobile.

---

## 9. Perilaku Penting

- **Auth:** sesi di `localStorage`; `?demo=` diprioritaskan. Login normal menghapus parameter demo.
- **Data:** semua mutasi lewat `store-provider` dan langsung dipersist ke v2.
- **Stok masuk:** menambah stok; opsional memperbarui `costPrice` master; snapshot modal masuk tetap tersimpan.
- **Stok keluar:** memotong stok; snapshot modal diambil dari master saat commit; harga invoice bisa berbeda dari harga jual master.
- **Oversell:** validasi di form dan engine; pesan `Stok tersedia hanya N unit.`; stok dan ledger tidak berubah.
- **Rekap filter:** mengikuti tab jenis + periode + pencarian; unit keluar, HPP, invoice, profit, margin dihitung dari baris yang tampil.
- **Periode:** preset 7/30/90 hari dihitung dari tanggal sistem; input Dari–Sampai menjadi preset `custom`; semua rekap, grafik, dan ekspor mengikuti periode.
- **Laporan:** profit = invoice − HPP; margin = profit ÷ invoice; total tabel diturunkan dari baris, bukan angka tetap.
- **Ekspor:** CSV dengan BOM UTF-8, pemisah koma, angka asli; ekspor transaksi ditutup baris total stok keluar.
- **Detail:** membandingkan modal master saat ini dengan snapshot transaksi; transaksi lama tetap memakai HPP lama.
- **Responsif:** tabel ledger menjadi kartu di ≤820px; filter summary 2×2; tabel laporan menjadi kartu di ≤820px; form dan preview menyesuaikan di ≤620px.
- **Grafik:** batang berpasangan per bucket (harian ≤14 hari, mingguan ≤120, bulanan di atasnya); revenue teal, HPP abu netral; label sumbu menyesuaikan lebar.
- **Client-rendered shell:** HTML awal menampilkan frame loading; inspector harus menunggu hidrasi. Ini bukan bug.
- **Tanggal UI:** topbar memakai tanggal sistem; `formatActivityTime` masih memakai acuan tetap.

---

## 10. QA yang Sudah Dilakukan

### Build & tipe

```bash
npm run typecheck   # lulus
npm run build       # lulus, 10 halaman static (termasuk /laporan)
```

### Uji alur browser (CDP) — alur Fase 2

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

### Verifikasi Fase 3 (sesi 28 Nov 2026)

- Typecheck dan production build lulus; `/laporan` ikut ter-render (10 halaman static).
- Sanity angka: laporan 30 hari invoice **Rp 1.075.000** − HPP **Rp 823.600** = profit **Rp 251.400** (margin 23,4%); ringkasan 7 hari Rp 404.000 − Rp 295.600 = Rp 108.400 (margin 26,8%).
- Filter periode (preset + custom) mengubah KPI, grafik, tabel, dan ekspor secara konsisten di `/ringkasan`, `/laporan`, dan `/mutasi`.
- CSV memakai BOM UTF-8 dan baris total; tombol ekspor hanya tampil untuk Admin/Sales (`canExportReports`).
- Grafik: bucket harian (≤14 hari), mingguan (≤120), bulanan (>120); dua bucket data muncul benar pada transaksi 18–24 Nov (bucket 13 Nov dan 20 Nov).
- Responsif diverifikasi 1440/768/390: KPI 5 kolom → 2 kolom dengan sel ke-5 melebar penuh; tabel laporan → kartu di ≤820px.

### Design inspector

```bash
node "C:\Users\ASUS\.agents\skills\design-taste-frontend\scripts\inspect.mjs" \
  "http://localhost:3000/mutasi?demo=admin" --app --out .taste-skill/inspect-mutasi
```

Hasil pada 1440 / 768 / 390:

- `/mutasi` — 0 FAIL; WARN `tiny-text` (tabel padat).
- `/ringkasan` — 0 FAIL; WARN `tiny-text`.
- `/laporan` — 0 FAIL; WARN `tiny-text`.
- `/produk` — 0 FAIL; WARN `tiny-text` di tablet/mobile.
- `/masuk` — 0 FAIL; WARN `tiny-text`.
- `/pengguna` — 0 FAIL; WARN `tiny-text`.

WARN `tiny-text` dianggap **disengaja**: nilai utama 13px+, SKU/kategori/timestamp/catatan/sumbu grafik 10.5–12px. Tidak ada teks di bawah 10px. Angka ledger dan laporan memakai tabular numerals.

### Lint skill

- 0 FAIL, 12 WARN pada seluruh proyek.
- WARN terutama token monospace, shadow overlay sheet/toast, zero-padding tanggal, dan em dash; semuanya defensible.

---

## 11. Batasan & Utang Teknis

- **Tidak ada backend.** Tidak ada FastAPI, PostgreSQL, Alembic, JWT, atau API.
- **Auth & RBAC demo.** Password dibagikan dan dicek di klien.
- **Row lock simulasi.** Hanya single-writer dalam satu tab; bukan ACID lintas tab/perangkat.
- **Invoice satu baris.** Belum ada multi-item, pajak, diskon per baris, pembayaran, atau nomor invoice berulang.
- **Belum ada void/adjustment.** Koreksi transaksi belum tersedia; ledger immutable dari UI.
- **Ekspor CSV, bukan Excel asli.** Belum ada `.xlsx` multi-sheet atau laporan terjadwal.
- **Laporan dihitung di klien.** Belum ada agregasi server, paginasi server, atau otorisasi ekspor di server.
- **Belum ada email undangan/unggah berkas.**
- Data hanya di `localStorage`; tidak sinkron antar-perangkat.
- Seed dan angka demo harus tetap disebut sebagai data contoh.
- `formatActivityTime` masih memakai acuan tetap; topbar sudah memakai tanggal sistem.

---

## 12. Langkah Berikutnya

1. **Integrasi backend Fase 1–2**
   - Scaffold FastAPI + PostgreSQL + Docker Compose.
   - Migrasi Alembic untuk users, categories, products, stock_transactions.
   - Endpoint CRUD + `POST /transactions/stock-in` dan `/transactions/stock-out`.
   - Transaksi ACID + `SELECT ... FOR UPDATE` pada baris produk.
   - JWT access/refresh + RBAC server.
   - Ganti `store-provider` dengan klien API; pertahankan bentuk `lib/types.ts`.
2. **Penyempurnaan Fase 2–3**
   - Invoice multi-item.
   - Void/stock adjustment dengan jejak audit.
   - Ekspor `.xlsx` asli dan laporan terjadwal.
3. **Fase 4**
   - QA (concurrent stock-out, pembulatan Rupiah), hardening, deployment.

---

## 13. Cara Memulai Sesi Baru

Tempel prompt berikut:

> Lanjutkan proyek StokKu Pro di `D:\stock-inventory`. Baca `compact.md` dan `README.md` terlebih dahulu. Fase 1, Fase 2, dan Fase 3 frontend sudah selesai dan terverifikasi; jalankan `npm run dev` untuk `http://localhost:3000`. Jangan mengulang pekerjaan yang sudah ada. Tugas berikutnya: [tulis tugas spesifik, mis. integrasi FastAPI/PostgreSQL/JWT, invoice multi-item, atau Fase 4]. Ikuti aturan `AGENTS.md` dan skill `design-taste-frontend` untuk perubahan UI.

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

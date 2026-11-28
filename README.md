# StokKu Pro — Fase 3

Prototipe antarmuka **Fase 3: Dashboard KPI Finansial & Laporan** untuk sistem manajemen inventori StokKu Pro. Fase 1 (fondasi & master data) dan Fase 2 (stok masuk, stok keluar/invoice, snapshot HPP, ledger mutasi) sudah selesai; Fase 3 menambahkan KPI finansial dengan filter tanggal, laporan HPP/invoice, kinerja produk & kategori, serta ekspor CSV.

Aplikasi berjalan sepenuhnya di browser dengan data demo deterministik dan penyimpanan `localStorage`. Backend FastAPI, PostgreSQL, dan JWT **belum** diintegrasikan.

## Menjalankan

```bash
npm install
npm run dev
```

Buka `http://localhost:3000`.

```bash
npm run typecheck   # tsc --noEmit
npm run build       # production build
```

## Akun demo

Satu kata sandi untuk semua akun: **`stokku2026`**

| Peran | Email | Hak akses |
| --- | --- | --- |
| Admin / Owner | `rina@stokku.id` | Semua master data, kategori, tim & akses, arsip produk, stok masuk, dan stok keluar |
| Staff Gudang | `budi@stokku.id` | Tambah/ubah produk dan kategori, stok masuk; tidak dapat mencatat stok keluar, mengelola pengguna, atau mengarsipkan |
| Staff Sales | `sari@stokku.id` | Lihat produk, kategori, ringkasan, dan mutasi; catat stok keluar/invoice; tidak dapat mencatat stok masuk atau mengubah master |

Tombol akses cepat tersedia di halaman masuk. Untuk membuka peran tertentu langsung, tambahkan `?demo=admin`, `?demo=gudang`, atau `?demo=sales` pada URL. Parameter ini mengalahkan sesi tersimpan sehingga peran bisa diganti tanpa menghapus `localStorage`.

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
- Seluruh angka dihitung dari baris produk dan transaksi di `lib/seed.ts`, bukan angka statis di komponen.

Data tersimpan di `localStorage` per browser. Mengubah, menambah, mengarsipkan, mencatat mutasi, atau mengundang pengguna tidak memengaruhi mesin lain. Hapus data situs untuk kembali ke seed awal.

## Batasan Fase 3

- **Belum ada backend.** Tidak ada FastAPI, PostgreSQL, migrasi Alembic, JWT, atau API sungguhan; laporan dan ekspor dihitung di klien dari `localStorage`.
- **Row-level locking masih simulasi klien.** `dataRef` mencegah oversell dalam satu tab, tetapi bukan jaminan ACID lintas tab/perangkat.
- **Autentikasi dan RBAC demo.** Kata sandi dibagikan dan diperiksa di klien; pembatasan tombol bukan pengganti otorisasi server.
- **Invoice satu baris.** Satu transaksi mewakili satu produk. Invoice multi-item, nomor invoice berulang, pajak, diskon per baris, dan pembayaran belum ada.
- **Belum ada void/koreksi transaksi.** Transaksi tidak dapat diedit/dihapus dari UI. Mekanisme stock adjustment/void adalah lingkup berikutnya.
- **Ekspor CSV, bukan Excel asli.** Berkas `.csv` kompatibel Excel; belum ada `.xlsx` multi-sheet atau laporan terjadwal.
- **Belum ada unggah berkas atau email undangan.** Data contoh, bukan data pelanggan.

## Catatan desain

Arah visual tetap **framed sheet**: bingkai stone bertona rendah, lembar kerja putih, sidebar dan top bar menyatu dengan ground. Satu hue data teal (`#166a5d`) dipakai pada gauge stok, bar nilai kategori, indikator stok masuk, dan sinyal status; chrome tetap netral. IBM Plex Sans untuk teks, IBM Plex Mono hanya untuk SKU dan ID.

Elemen tanda tangan tetap **gauge stok terhadap batas minimum**. Fase 2 menambahkan **movement pill** (`Masuk`/`Keluar`), ringkasan filter empat kolom, ledger bertab, kartu mobile, dan sheet transaksi dengan pratinjau live. Fase 3 menambahkan **grafik batang pendapatan vs HPP** (teal untuk data utama, abu netral untuk pembanding), segmented filter periode, bar kontribusi kategori, dan tabel kinerja produk. Warna teal hanya menandai data/status; tombol utama tetap near-black.

Hasil pemeriksaan `design-taste-frontend` (desktop 1440, tablet 768, mobile 390): **0 FAIL** untuk `/masuk`, `/ringkasan`, `/produk`, `/mutasi`, `/laporan`, dan `/pengguna`. WARN `tiny-text` tetap disengaja pada tabel padat: nilai utama 13px+, sedangkan SKU, kategori, timestamp, dan catatan memakai 11–12px sesuai aturan meta aplikasi. Tidak ada teks di bawah 11px.

## Struktur

```text
app/
  (app)/ringkasan|produk|mutasi|laporan|kategori|pengguna   layar aplikasi
  masuk/                                            login
  globals.css                                       sistem visual & responsif
components/
  app-shell.tsx        sidebar, topbar, search, mobile nav, guard
  auth-provider.tsx    sesi demo, login/logout, ?demo=
  store-provider.tsx   CRUD localStorage, ledger, migrasi v1 → v2, commit stok
  product-sheet.tsx    form tambah/detail/ubah/arsip produk + aksi stok
  stock-sheet.tsx      form stok masuk/keluar, validasi, pratinjau live
  period-filter.tsx    preset 7/30/90 hari + rentang tanggal khusus
  finance-chart.tsx    grafik batang pendapatan vs HPP
  ui.tsx               Button, Sheet, PageHeader, StockGauge, MovementPill, dll.
lib/
  types.ts             tipe domain, peran, tipe transaksi
  seed.ts              data demo, saldo awal, 13 mutasi contoh
  inventory.ts         status stok, ringkasan, izin, rekap transaksi
  reporting.ts         periode, agregasi laporan, grafik, ekspor CSV
  format.ts            IDR, angka, persen, tanggal, input tanggal
```

## Langkah integrasi berikutnya

1. Ganti `store-provider` dengan klien API dan pertahankan bentuk data `lib/types.ts`.
2. Tambahkan FastAPI + PostgreSQL + Alembic; pindahkan aturan stok, snapshot HPP, laporan, dan RBAC ke server.
3. Implementasikan transaksi ACID dengan `SELECT ... FOR UPDATE` pada baris produk untuk stok keluar.
4. Ganti login demo dengan JWT, refresh token, dan otorisasi per endpoint.
5. Fase 4: QA (concurrent stock-out, pembulatan Rupiah), hardening, dan deployment.

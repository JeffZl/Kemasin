# Kemasin - Sistem Manajemen Distributor Plastik

## Deskripsi

Aplikasi web untuk distributor plastik di Indonesia. Mengelola produk (PP, PE, HD, OPP, kresek, standing pouch, roll, dll), stok multi-gudang, preorder, penjualan, pembelian, customer/toko, supplier/pabrik, sales team, pengiriman, invoice, pembayaran, piutang, retur, dan laporan.

**Status: Fase 0 (tooling, CI/CD Vercel) dan Fase 1 selesai. Fase 2 selesai: Supabase staging (region eu-west-1) sudah dimigrasi dan di-seed. Production nanti di Singapura. Fase 3 selesai (auth, RBAC, kelola staff, e2e Playwright). Fase 4 selesai (produk, customer, supplier, stok & gudang). Fase 5 selesai (penjualan, preorder, pembelian, pengiriman, invoice/pembayaran/piutang, retur). Fase 6 selesai (dashboard, laporan, sales team, pengaturan). Fase 7 selesai (foto produk, bukti pembayaran). Fase 8 selesai (PDF invoice/surat jalan, export Excel, PWA, notifikasi in-app). Commit & merge dilakukan sendiri oleh user.**

## Cara Kerja

- Kerjakan satu fase per satu waktu, sesuai urutan di bawah.
- Sebelum mulai satu fase, jelaskan rencananya singkat dan tunggu persetujuan.
- Fase selesai jika `npx tsc --noEmit` dan `npm run build` lolos serta fiturnya sudah dicoba. Setelah itu centang checklist di file ini.
- Cek dokumentasi versi yang terpasang sebelum memakai API Next.js, Prisma, atau Supabase.

## Tech Stack

| Layer     | Teknologi                                       |
| --------- | ----------------------------------------------- |
| Framework | Next.js 16 (App Router)                         |
| Bahasa    | TypeScript (strict)                             |
| Styling   | Tailwind CSS 4 + design system di `globals.css` |
| Database  | Supabase (PostgreSQL)                           |
| ORM       | Prisma 7 dengan `@prisma/adapter-pg`            |
| Auth      | Supabase Auth (`@supabase/ssr`)                 |
| Icons     | Lucide React                                    |

Catatan versi:

- Next.js 16 memakai `proxy.ts`, bukan `middleware.ts`.
- Prisma 7: koneksi CLI diatur di `prisma.config.ts` (pakai `DIRECT_URL`), sedangkan runtime memakai adapter dengan `DATABASE_URL`.

## Struktur Folder (target)

```
app/
  (auth)/login/
  (dashboard)/        # layout Sidebar + Navbar, satu folder per modul
  actions/            # server actions per modul
components/{layout,ui}/
lib/                  # utils.ts, permissions.ts, db.ts, supabase/
prisma/               # schema.prisma, migrations/, seed
proxy.ts
prisma.config.ts
```

## Konvensi

- Semua teks UI dalam **Bahasa Indonesia**.
- Default **Server Component**. `'use client'` hanya untuk bagian yang interaktif.
- Mutasi lewat server actions, dengan validasi input dan cek permission di server.
- Page component tetap sinkron: header statis langsung, data/sesi di komponen anak dalam `<Suspense>` (instant navigation). Cek akses dengan `checkPageAccess()`, action dengan `runAction()` + `authorize()`.
- List memakai server-side search, filter, dan pagination lewat URL query params.
- Tidak memakai data mock atau fallback demo. Tampilkan empty state atau error state.
- Uang dan qty memakai `Decimal`, bukan `Float`.
- Helper di `lib/utils.ts`: `cn()`, `formatCurrency()`, `formatNumber()`, `formatDate()`.
- Mendukung light/dark mode. Warna hanya lewat token semantik (`bg-surface`, `bg-surface-muted`, `text-foreground`, `text-muted`, `border-border`, `bg-*-soft` + `text-*-text`). Jangan pakai `gray-*`, `white`, atau `black` langsung.
- Class design system:
  - Layout: `.card`, `.card-stat`, `.page-header`, `.page-title`, `.page-subtitle`
  - Button: `.btn`, `.btn-primary`, `.btn-secondary`, `.btn-danger`, `.btn-ghost`, `.btn-sm`, `.btn-lg`
  - Form: `.form-input`, `.form-label`
  - Table: `.data-table` (dibungkus `overflow-x-auto`)
  - Badge: `.badge`, `.badge-success`, `.badge-warning`, `.badge-danger`, `.badge-info`, `.badge-secondary`
  - Sidebar: `.sidebar-link`, `.sidebar-link.active`

## Roles & Permissions

- Role: `owner`, `admin`, `gudang`, `sales`, `finance`, `purchasing`, `driver`
- Modul: `dashboard`, `produk`, `customer`, `stok`, `preorder`, `penjualan`, `invoice`, `pembayaran`, `piutang`, `pembelian`, `supplier`, `pengiriman`, `sales_team`, `retur`, `laporan`, `pengaturan`
- Aksi: `view`, `create`, `edit`, `delete`, `export`
- Definisi di `lib/permissions.ts`.

## Halaman

| Modul      | Isi                                                                                       |
| ---------- | ----------------------------------------------------------------------------------------- |
| Dashboard  | Ringkasan penjualan, piutang, pembelian aktif, stok rendah, preorder, top produk/customer |
| Produk     | List, tambah, edit, detail (tab Detail/Stok/Harga), kalkulasi margin, foto                |
| Customer   | List per segmen, tambah, edit, detail (Profil/Transaksi/Piutang)                          |
| Supplier   | List, tambah, edit, detail + riwayat PO                                                   |
| Stok       | Stok multi-gudang, pergerakan, penyesuaian                                                |
| Preorder   | List (DP, ETA), buat, detail, alokasi, konversi ke SO                                     |
| Penjualan  | List, buat SO (toggle PPN, line items), detail                                            |
| Invoice    | List, detail + riwayat pembayaran                                                         |
| Pembayaran | List, catat + upload bukti, detail                                                        |
| Piutang    | Aging summary dan per customer                                                            |
| Pembelian  | List, buat PO, detail, penerimaan barang                                                  |
| Pengiriman | Tracking surat jalan, driver, kendaraan, ETA                                              |
| Sales Team | Target, performa, ranking                                                                 |
| Retur      | Retur customer dan supplier, detail                                                       |
| Laporan    | Tren penjualan/pembelian, top produk/customer/sales                                       |
| Pengaturan | Umum, Perusahaan, Pajak, Notifikasi, Akun, kelola staff                                   |

## Aturan Bisnis

- SO berstatus `shipping`: stok berkurang dan `StockMovement` dibuat.
- SO berstatus `completed`: invoice dibuat jika belum ada invoice aktif.
- PO berstatus `received`/`completed`: stok bertambah di gudang tujuan (`PurchaseOrder.warehouseId` wajib).
- Perubahan status tidak boleh menggandakan stok atau invoice. Jalankan dalam satu transaksi database.
- Credit limit customer dicek saat membuat SO.
- Aging piutang dihitung dari due date dan sisa tagihan.
- PPN dihitung di backend untuk SO, PO, dan preorder.
- Nomor dokumen otomatis lewat `DocumentCounter`, aman dari request bersamaan.

## Keamanan

- Aktifkan RLS di semua tabel schema `public`.
- `SUPABASE_SERVICE_ROLE_KEY` hanya dipakai di server.
- Bucket `product-photos` boleh public. Bucket `payment-proofs` harus **private** dan diakses lewat signed URL.
- Bucket dibuat/diperbarui dengan `npm run storage:setup` (sekali per project Supabase). Upload hanya lewat server action (service role) setelah cek permission; tipe file dicek dari isi file, maks 4 MB.
- File `.env` tidak boleh di-commit.

## Environment Variables

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
DATABASE_URL=   # Supabase transaction pooler (port 6543), untuk runtime
DIRECT_URL=     # Supabase session pooler (port 5432), untuk migration
```

## Fase Pengerjaan

### 1. Fondasi

- [x] Init Next.js, TypeScript, Tailwind
- [x] Design system di `globals.css`
- [x] Layout Sidebar (difilter per role) + Navbar

### 2. Database

- [x] Setup project Supabase dan `.env`
- [x] Schema Prisma (user/role, produk, gudang/stok, customer, supplier, preorder, SO, PO, invoice, pembayaran, pengiriman, retur, target sales, settings, counter)
- [x] Migration lewat `prisma migrate` (jangan manual di SQL Editor)
- [x] RLS
- [x] Seed: roles, permissions, staff tiap role, 8 kategori, 20+ produk, 15 customer, 8 supplier, 2 gudang, contoh transaksi

### 3. Auth & Permission

- [x] Login/logout Supabase Auth
- [x] Redirect di `proxy.ts`
- [x] RBAC di server
- [x] Owner/admin membuat akun staff dengan password sementara

### 4. Master Data

- [x] Produk
- [x] Customer
- [x] Supplier
- [x] Gudang dan stok

### 5. Transaksi

- [x] Penjualan
- [x] Preorder
- [x] Pembelian
- [x] Pengiriman
- [x] Invoice, pembayaran, piutang
- [x] Retur

### 6. Analitik & Pengaturan

- [x] Dashboard
- [x] Laporan
- [x] Sales Team
- [x] Pengaturan

### 7. Upload File

- [x] Foto produk
- [x] Bukti pembayaran

### 8. Lanjutan

- [x] Cetak invoice dan surat jalan (PDF)
- [x] Export Excel
- [x] PWA
- [x] Notifikasi in-app (tanpa WhatsApp dan email)

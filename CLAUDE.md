# CLAUDE.md — Monorepo Méra OS

Ini adalah referensi utama pengembangan AI untuk proyek ini.
Baca dokumen ini secara penuh di awal setiap sesi sebelum mengubah kode apa pun.

---

## 1. Gambaran Proyek & Konteks Bisnis

**Méra SelfStudio** adalah self-photo studio di Mojokerto, Indonesia. Pelanggan memesan sesi, datang ke studio, memotret diri mereka sendiri, dan menerima file digital yang telah diedit melalui Instagram DM.

Monorepo ini (`mera-os`) adalah sistem operasi v2 yang menggerakkan dua antarmuka utama:
- **Customer Portal (Portal Pelanggan)** — website publik untuk pemesanan, halaman tiket live (`/tiket/[id]`), check-in mandiri, dan photobooth online gratis (`PhoneBooth`)
- **POS Dashboard** — alat internal staf untuk manajemen pemesanan, tambah customer manual (walk-in tanpa jam), kasir (POS), absensi, penggajian, dan keuangan

Domain produksi: `meraselfstudio.com` | Instagram: `@mera.selfstudio`

### Alur Bisnis
1. Pelanggan memesan via portal pelanggan → baris `registrations` ditulis ke Supabase
2. Staf memverifikasi pemesanan via papan pemesanan POS → mengubah status registrasi
3. Pelanggan tiba → staf membuat baris `transactions`, memproses pembayaran
4. Sesi foto berjalan di Mac Mini (Capture One) dengan file disimpan ke folder yang dinamai sesuai `session_id`
5. Google Drive Desktop Sync mengekspor foto → staf membagikan tautan unduhan via IG DM
6. Kru melakukan clock-in/out via papan absensi POS (dengan verifikasi foto webcam)
7. Pemilik meninjau penggajian via panel keuangan backoffice

---

## 2. Stack Teknologi & Dependensi

### Runtime & Build
| Alat | Versi | Tujuan |
|------|---------|---------|
| pnpm | 9.15.4 | Package manager, orkestrasi workspace |
| Node | ≥ 18 | Persyaratan runtime |
| Turborepo | ^2.3.3 | Pipeline tugas monorepo |
| TypeScript | ^5.7.2 | Strict mode, semua package |

### Aplikasi
| Aplikasi | Framework | Port Default | Deployment |
|-----|-----------|-------------|------------|
| `customer-portal` | Next.js 15 + React 19 | 3000 | Vercel via `deploy.sh` (`.deploy-portal` → `meraselfstudio.com`) |
| `pos-dashboard` | Vite 6 + React 19 | 5173 | Vercel via `deploy.sh` (`pos-dashboard`) |

### Pustaka Kunci Per Aplikasi

**customer-portal**
- Next.js App Router (file-based routing)
- `react-qr-code` — pembuatan kode QR (tiket booking, QRIS dinamis, QR check-in di `/admin/qr`)
- Tanpa pustaka manajemen state — hanya state lokal React

**pos-dashboard**
- `zustand` 4 — state global (`usePOSStore`)
- `lucide-react` — set ikon
- `html2canvas` — menghasilkan JPEG struk & slip gaji untuk pencetakan/unduhan
- `date-fns` — aritmetika tanggal
- `@supabase/supabase-js` v2 (via `createPOSClient()` dengan header `x-mera-pos-key`)

### Package Bersama
| Package | Isi |
|---------|---------|
| `@mera/supabase` | Singleton client anon (`client.ts`) + POS client (`pos-client.ts` dengan `x-mera-pos-key`) + SEMUA tipe DB kanonikal + fungsi harga bersama |
| `@mera/ui` | Primitif UI Button, Card, Modal, Badge (diadopsi sebagian) |
| `@mera/config` | Konfigurasi TypeScript (`base.json`, `next.json`, `react.json`) + ESLint (`base.js`) |

### Backend
- **Supabase** (hosted, PostgreSQL 17): database, realtime, storage, RLS (hardened via `014` & `029`), RPC (`self_checkin`, `self_reschedule`), edge functions
- **Supabase Storage buckets**: `attendance-photos` (foto kru — write khusus POS/service_role), `phonebooth` (publik)
- **Supabase Edge Function**: `calculate-payroll` (Deno runtime, service_role key, dilindungi `POS_SECRET` / Supabase Auth JWT)
- **Google Apps Script**: menerima unggahan strip photobooth (`POST /api/upload-strip`) dan foto absensi kru (`POST /api/upload` dengan proteksi `x-mera-pos-key`)
- **Google Drive Desktop Sync**: berjalan di Mac Mini, menyinkronkan ekspor Capture One ke Google Drive

---

## 3. Struktur Folder

```
mera-os/
├── apps/
│   ├── customer-portal/            # Next.js 15 — website publik
│   │   ├── vercel.json             # Konfigurasi deployment Vercel
│   │   └── src/
│   │       ├── app/                # Next.js App Router
│   │       │   ├── page.tsx        # Landing page (/)
│   │       │   ├── booking/page.tsx          # Alur pemesanan multi-langkah (/booking)
│   │       │   ├── tiket/[id]/page.tsx       # Halaman tiket live & reschedule (/tiket/[id])
│   │       │   ├── photobooth/page.tsx       # Photobooth online gratis (/photobooth)
│   │       │   ├── checkin/page.tsx          # Check-in mandiri pelanggan (/checkin?sid=...)
│   │       │   ├── pricelist/page.tsx        # Daftar harga dinamis dari Supabase
│   │       │   ├── cara-booking/page.tsx     # Panduan cara memesan (statis)
│   │       │   ├── admin/qr/page.tsx         # Printer kode QR staf (/admin/qr)
│   │       │   └── api/
│   │       │       └── upload-strip/route.ts # Proxy tervalidasi → Google Apps Script
│   │       ├── components/
│   │       │   ├── LandingPage.tsx           # Beranda (hero, sections, CTA)
│   │       │   ├── BookingFlow.tsx           # State machine pemesanan + konfirmasi tiket
│   │       │   ├── PhotoboothPage.tsx        # PhoneBooth WebGL live view & efek
│   │       │   ├── CheckinPage.tsx           # Formulir check-in mandiri (via RPC self_checkin)
│   │       │   └── PhotoStrip.tsx            # Renderer/compositor strip photobooth
│   │       └── lib/
│   │           └── sanitize.ts               # KRITIS: sanitizer session_id
│   │
│   └── pos-dashboard/              # Vite React — alat internal staf
│       ├── api/
│       │   └── upload.js           # Vercel serverless proxy foto absensi (wajib x-mera-pos-key)
│       ├── index.html
│       └── src/
│           ├── index.css           # Token desain CSS + animasi + utilitas tata letak
│           ├── App.tsx             # Routing view-state, gerbang PIN auth, Schedule, Booking & POS, Recap
│           └── components/
│               ├── AttendanceBoard.tsx          # Clock-in/out, foto webcam, unggahan ganda
│               └── CrewAttendanceDetailModal.tsx # Detail absensi kru per periode
│
├── packages/
│   ├── supabase/                   # Klien Supabase bersama + tipe DB kanonikal
│   │   └── src/
│   │       ├── client.ts           # Singleton anon createClient() (customer-portal)
│   │       ├── pos-client.ts       # Singleton createPOSClient() + header x-mera-pos-key (pos-dashboard)
│   │       ├── index.ts            # Ekspor publik
│   │       └── types/
│   │           └── database.types.ts   # SUMBER KEBENARAN untuk SEMUA tipe + logika harga
│   ├── ui/                         # Primitif UI bersama
│   │   └── src/
│   │       └── components/         # Button, Card, Modal, Badge
│   └── config/
│       ├── typescript/             # base.json, next.json, react.json
│       └── eslint/                 # base.js
│
├── supabase/
│   ├── config.toml
│   ├── migrations/                 # 001_*.sql → 029_security_hardening.sql
│   └── functions/
│       └── calculate-payroll/      # Edge function Deno (terproteksi POS_SECRET / JWT)
│           └── index.ts
│
├── docs/                           # Dokumen arsitektur & SOP
├── scripts/                        # File .mjs pengujian e2e, runner migrasi
├── deploy.sh                       # Deploy dua langkah: POS langsung, portal via isolasi (.deploy-portal)
├── turbo.json
├── pnpm-workspace.yaml
└── package.json
```

---

## 4. Fitur yang Ada

### Customer Portal (`customer-portal`)
- **Landing page** (`/`) — hero, tentang, galeri, CTA harga, tautan ke pemesanan (termasuk perbaikan peta)
- **Booking flow** (`/booking`) — wizard multi-langkah: pemilihan ruangan → paket → pax → addon (dengan harga kuantitas) → tanggal/waktu (dengan pemblokiran slot per studio dan studio bersama) → kirim. Menulis ke `registrations`. Mendukung ONLINE_QRIS dan ONLINE_KEEPSLOT (penahanan 6 jam). Mengambil data produk langsung dari Supabase. Opsi OTS (On The Spot) dihapus.
- **Booking ticket** — halaman/tampilan tiket khusus yang baru
- **Reschedule modal** — ditambahkan untuk memungkinkan pelanggan/staf menjadwalkan ulang pemesanan
- **Free photobooth** (`/photobooth`) — 100% sisi klien, tidak ada unggahan selama sesi; kamera browser → strip dikomposisikan pada kanvas → unduhan lokal. Unggahan Google Apps Script bersifat opsional (opt-in) pasca-sesi.
- **Self check-in** (`/checkin?sid=...`) — pelanggan memindai QR di studio; mengatur `checked_in_at` pada registrasi mereka (perbaikan tabrakan session_id)
- **Price list** (`/pricelist`) — Halaman **STATIS, HARDCODED**; TIDAK disinkronkan dengan tabel `products`. Divergensi yang diketahui.
- **Panduan cara memesan** (`/cara-booking`) — halaman informasi statis
- **Printer kode QR** (`/admin/qr`) — utilitas untuk staf mencetak QR check-in mandiri yang mengarah ke `meraselfstudio.com/checkin`
- **Proxy unggahan strip** (`/api/upload-strip`) — proxy untuk permintaan POST strip photobooth ke Google Apps Script

### POS Dashboard (`pos-dashboard`)
Semua fitur berada di `App.tsx` atau sub-komponen (`AttendanceBoard.tsx`, `CrewAttendanceDetailModal.tsx`). Navigasi adalah peralihan state view-key (`schedule`, `booking`, `finance`, `monthly`, `attendance`). **Menggunakan UI Mobile-First.** *(Kiosk, Capture Engine, dan Cafe POS sudah dihapus dari monorepo.)*

- **Otentikasi PIN** — PIN Pemilik (`VITE_OWNER_PIN_HASH`, tersimpan ke `localStorage`), PIN Kru via `pin_hash` per-kru.
- **Booking & POS Board** (`view: 'booking'`) — langganan Supabase Realtime langsung pada `registrations` & `transactions`. Kolom `Pending`, `Verified`, `In Studio`, `Active TXs`, dan `Paid Today`. Booking yang sudah `COMPLETED` atau `PAID` otomatis hilang dari kolom kiri dan hanya muncul di `Paid Today`.
- **Tambah Customer Manual (Walk-in / Tanpa Jam)** — tombol di tab Booking & POS untuk memasukkan tamu di luar jam slot (`preferred_time: null`) langsung ke `In Studio` (dengan transaksi `ACTIVE`) atau `Verified`.
- **POS / Payment Modal** — mengambil `products` terbaru dari Supabase → membangun item baris menggunakan fungsi bersama `calcBookingLineItems()` → menerima CASH/TRANSFER/QRIS/ONLINE_QRIS (termasuk split payment) → menulis ke `transactions` dan menandai registrasi `COMPLETED`.
- **Pembuatan Struk & Slip Gaji** — `html2canvas` merender struk & slip gaji (dengan `escapeHtml` anti-XSS) sebagai PNG/JPEG.
- **Attendance Board** — clock-in/out kru dengan tangkapan foto webcam. Unggahan ganda: Supabase Storage (bucket `attendance-photos`) + Google Drive via serverless proxy `/api/upload` (terproteksi `x-mera-pos-key`).
- **Finance / Today Recap & Monthly Recap** — membaca transaksi PAID, pengeluaran, dan absensi kru dengan filter siklus bulanan (tanggal 26–25 WIB), mingguan, atau rentang manual.
- **Payroll** — Edge Function `calculate-payroll` (terproteksi `POS_SECRET` / JWT, filter `COMPLETED`, WIB `+07:00`, termasuk `bonus_amount`). Penggajian `INTERN` mengabaikan semua penalti/bonus.

### Package Bersama: `@mera/supabase`
- Singleton klien Supabase
- Semua definisi tipe DB kanonikal
- `hitungHargaBertingkat(product, jumlahOrang)` — kalkulator harga bertingkat
- `calcBookingLineItems(products, addons)` — **fungsi harga bersama kanonikal** yang digunakan OLEH BookingFlow (customer portal) DAN modal pembayaran POS. Sumber kebenaran tunggal untuk rincian item baris.
- Antarmuka `BookingAddons`, `BookingLineItem`

---

## 5. Skema Database

Semua tipe TypeScript berada di `packages/supabase/src/types/database.types.ts`.

### `crew`
| Kolom | Tipe | Catatan |
|--------|------|-------|
| id | UUID PK | |
| nama | string | |
| role | `'Admin' \| 'Crew' \| 'Intern'` | |
| status_gaji | `'PRO' \| 'INTERN'` | Mengontrol logika penalti/bonus penggajian |
| pin_hash | string \| null | SHA-256 dari 4-digit PIN |
| is_active | boolean | |
| created_at | timestamp | |

### `attendance`
| Kolom | Tipe | Catatan |
|--------|------|-------|
| id | UUID PK | |
| crew_id | UUID FK → crew | |
| clock_in | timestamp | Terkunci saat clock-in |
| clock_out | timestamp \| null | |
| shift_type | string | `'Weekday Full Time' \| 'Weekend Shift 1' \| 'Weekend Shift 2' \| 'Weekend Full Time'` |
| base_rate | number | **Terkunci saat clock-in** — tidak pernah diperbarui secara retroaktif |
| late_minutes | number | Dihitung otomatis dibandingkan awal shift yang dijadwalkan |
| penalty_amount | number | `late_minutes / 10 * 5000 IDR` — selalu 0 untuk INTERN |
| bonus_amount | number | Dihitung saat clock-out — selalu 0 untuk INTERN |
| photo_in_url | string \| null | URL Supabase Storage |
| photo_out_url | string \| null | URL Supabase Storage |
| status | `'ACTIVE' \| 'COMPLETED'` | |
| created_at | timestamp | |

**KRITIS: JANGAN LAKUKAN JOIN tabel attendance dengan registrations atau transactions. Ini adalah tabel khusus HR.**

### `products`
| Kolom | Tipe | Catatan |
|--------|------|-------|
| id | integer PK (SERIAL) | **BUKAN UUID** |
| nama | string | |
| kategori | string | |
| tipe_harga | `'normal' \| 'bertingkat'` | |
| harga_dasar | number | Digunakan saat `tipe_harga = 'normal'`; juga merupakan harga add-on |
| tier_1 | number \| null | Harga untuk orang pertama |
| tier_2 | number \| null | Harga untuk orang ke-2 |
| tier_3 | number \| null | Harga untuk orang ke-3 |
| tier_lebih | number \| null | Harga per orang melebihi semua tier |
| is_active | boolean | |
| max_orang | number | Peserta maksimal per sesi |
| default_bw | boolean | TRUE = B&W secara default |
| is_addon | boolean | TRUE = add-on yang dapat dipilih, bukan paket utama |
| deskripsi | string \| null | Deskripsi detail paket & fasilitas untuk UI |
| pricing_basis | `'flat' \| 'qty'` | Dasar perhitungan kuantitas add-on |
| metadata | JSONB | Digunakan oleh overlay frame kiosk (frame_url, thumbnail_url, type, slots) |

### `studios`
| Kolom | Tipe | Catatan |
|--------|------|-------|
| id | string PK | Contoh: `'Basic Studio'`, `'Close Up Room'`, `'Pas Photo'` |
| name | string | |
| emoji | string | Emoji ikon studio (misal 🖤, ✨, 🎩) |
| description | string | Ringkasan keunggulan studio |
| image_url | string | URL gambar thumbnail studio |
| sort_order | integer | Urutan tampilan di UI |
| allowed_categories | JSONB | Array kategori produk yang diizinkan |
| shared_slots_group | string \| null | Grouping studio yang berbagi slot fisik yang sama (misal `'shared_closeup'`) |
| is_active | boolean | |

### `registrations`
| Kolom | Tipe | Catatan |
|--------|------|-------|
| id | UUID PK | |
| customer_name | string | |
| instagram_handle | string | Format `@username` — digunakan untuk pengiriman file via IG DM |
| booking_type | `'ONLINE_QRIS' \| 'ONLINE_KEEPSLOT'` | |
| status | `'PENDING' \| 'VERIFIED' \| 'PROCESSED' \| 'EXPIRED'` | |
| session_id | string \| null | **DD-SANITIZEDNAME-CODE**, aman untuk folder macOS |
| preferred_date | string \| null | YYYY-MM-DD |
| preferred_time | string \| null | HH:MM |
| addons | JSON \| null | Lihat antarmuka `BookingAddons` di bawah |
| expires_at | string \| null | Hanya KEEPSLOT: `created_at + 6h` |
| checked_in_at | string \| null | Diatur via scan QR check-in mandiri di studio |
| created_at | timestamp | |

**Bentuk JSON `addons` (Antarmuka `BookingAddons`):**
```typescript
{
  room?: string | null           // contoh 'Basic Studio', 'Elevator Studio'
  variant?: string | null        // tidak digunakan/untuk masa depan
  selected_addons?: string[]     // contoh ['EDITED_COLORED']
  pax?: number                   // jumlah orang
  product_id?: number | null     // id produk utama — disimpan sejak v2.1; tidak ada di pemesanan lama
  computed_price?: number        // snapshot harga saat pemesanan (fallback untuk data lama)
}
```

### `transactions`
| Kolom | Tipe | Catatan |
|--------|------|-------|
| id | UUID PK | |
| session_id | string | Format DD-NAME-CODE — sama dengan folder Capture One macOS |
| registration_id | UUID FK \| null | Menautkan ke registrations |
| processed_by | UUID \| null | crew.id (jejak audit kasir) |
| selection_start_time | string \| null | Waktu mulai timer 5 menit pemilihan foto |
| total_amount | number | |
| discount_amount | number | Default 0 |
| discount_reason | string \| null | **DIBUTUHKAN jika discount_amount > 0** |
| payment_method | `'CASH' \| 'TRANSFER' \| 'QRIS' \| 'ONLINE_QRIS'` \| null | |
| status | `'ACTIVE' \| 'PAID' \| 'REFUNDED' \| 'VOID'` | |
| created_at | timestamp | |

### `expenses`
| Kolom | Tipe |
|--------|------|
| id | UUID PK |
| tanggal | string (YYYY-MM-DD) |
| keterangan | string |
| kategori | string |
| jumlah | number (IDR) |
| metode_bayar | string | `'CASH' \| 'QRIS'` (Ditambahkan via migrasi 011) |
| created_at | timestamp |

### `phonebooth_photos`
| Kolom | Tipe |
|--------|------|
| id | UUID PK |
| strip_url | string |
| filter | string |
| photo_count | number |
| promo_consent | boolean |
| created_at | timestamp |

### Postur RLS (Row Level Security)
- **Klien Anon** (tanpa Supabase Auth): SELECT + INSERT secara luas di sebagian besar tabel; UPDATE pada `registrations`, `transactions`, `attendance`
- **Penulisan `crew`**: hanya kunci `service_role` — tidak pernah dapat ditulis oleh klien anon
- Dashboard POS berjalan sebagai **anon**. Autentikasi PIN hanya di sisi klien. Auth Supabase TIDAK digunakan.

---

## 6. Integrasi API

### Supabase (Backend Utama)
- Baca/tulis DB publik melalui `@mera/supabase/client` (anon) dan POS melalui `createPOSClient()` (dengan header `x-mera-pos-key`)
- **Realtime**: tabel `registrations`, `transactions`, `attendance`, `expenses`
- **RPC `SECURITY DEFINER`** (Migrasi `029`):
  - `public.self_checkin(p_session_id)` — check-in mandiri pelanggan (hanya update `checked_in_at`, menolak `EXPIRED`/`COMPLETED`)
  - `public.self_reschedule(p_id, p_session_id, p_preferred_date, p_preferred_time)` — reschedule mandiri pelanggan (menolak `PROCESSED`/`COMPLETED`/`EXPIRED`)
- **Storage buckets**:
  - `attendance-photos` — tangkapan webcam clock-in/out kru (INSERT/UPDATE khusus `service_role` / `is_pos_client()`)
  - `phonebooth` — strip photobooth pelanggan (publik)
- **Edge function**: `calculate-payroll` — Deno, menggunakan `SUPABASE_SERVICE_ROLE_KEY`, wajib header `x-mera-pos-key` (`POS_SECRET`) atau Supabase Auth JWT

### Google Apps Script (Proxy Unggahan Foto Absensi & Photobooth)
- Endpoint di `customer-portal`: `POST /api/upload-strip` (validasi MIME PNG/JPEG, maks 10MB, `folderId` server-side)
- Endpoint di `pos-dashboard`: `POST /api/upload` (`apps/pos-dashboard/api/upload.js`, wajib header `x-mera-pos-key`, validasi MIME & ukuran maks 10MB, `folderId` server-side)
- URL Apps Script dikonfigurasi melalui `APPS_SCRIPT_URL` (server-side) / `NEXT_PUBLIC_APPS_SCRIPT_URL` / `VITE_APPS_SCRIPT_URL`.

### Google Drive
- Mac Mini menjalankan Google Drive Desktop Sync di latar belakang
- Ekspor Capture One masuk ke folder macOS yang dinamai berdasarkan `session_id` → disinkronkan otomatis ke Google Drive
- Tautan unduhan dibagikan ke pelanggan melalui Instagram DM
- Foto absensi kru juga disimpan ke Google Drive via proxy `/api/upload`

### Instagram (Operasional, bukan teknis)
- Tidak ada integrasi API — IG DM adalah bagian dari alur kerja operasional manual
- Konfirmasi pemesanan, struk pembayaran, dan pengiriman file dilakukan melalui IG DM

---

## 7. Konvensi Kode & Pola (Patterns)

### Penataan Gaya (Styling)
- **Objek gaya inline (inline style) adalah pola dominan** — Tailwind TIDAK digunakan
- Perubahan visual hidup langsung di dalam file komponen, bukan dalam file CSS/class terpisah
- `apps/pos-dashboard/src/index.css` mendefinisikan sistem token desain CSS yang komprehensif:
  - Properti kustom CSS: `--color-bg-primary`, `--color-accent`, `--color-text-primary`, dll.
  - System font stack: `-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', sans-serif`
  - Bahasa desain terinspirasi Apple HIG: off-white `#F5F5F7`, teks gelap, krom minimal
  - Animasi: `realtime-pulse` (titik pembaruan langsung pemesanan), `slide-in-left`, `pin-shake`, `pin-dot-pop`
  - Utilitas tata letak: `.app-container`, `.main-content`, `.sidebar`, dll.
- Latar belakang customer portal: `#000000` (hitam) dengan teks putih/terang
- Primitif `@mera/ui` (Button, Card, Modal, Badge) tersedia tetapi adopsinya sebagian

### TypeScript
- `strict: true` di semua package
- `skipLibCheck: true` untuk menghindari masalah dengan Supabase TS
- `// eslint-disable-next-line @typescript-eslint/no-explicit-any` dapat diterima untuk pemanggilan klien Supabase langsung yang memerlukan type casting

### Manajemen State
- **Zustand** di pos-dashboard (`usePOSStore`)
- **State lokal React** di customer-portal — tanpa Zustand
- POS: sebagian besar state berada di `App.tsx` dengan pemanggilan `useState`; Zustand untuk state lintas-komponen

### Navigasi / Routing
- **customer-portal**: Next.js App Router (file-based routing)
- **pos-dashboard**: Peralihan state view-key di dalam `App.tsx` (`schedule`, `booking`, `finance`, `monthly`, `attendance`).

### Waktu (Waktu Indonesia, WIB UTC+7)
- **SELALU gunakan WIB (UTC+7)** untuk semua logika tanggal/waktu
- Pola: `new Date(Date.now() + 7 * 3600 * 1000).toISOString().slice(0, 10)` untuk kunci tanggal hari ini
- Waktu mulai shift dihitung sebagai WIB — penalti keterlambatan dihitung terhadap jadwal mulai shift dalam WIB

### Bahasa Indonesia
- Teks UI, beberapa nama variabel, dan semua nama kolom DB mencampur bahasa Indonesia dan Inggris
- Mata uang: IDR, diformat sebagai `Rp ${n.toLocaleString('id-ID')}` atau melalui helper `formatIDR()`

### Harga Bersama (Pola Kritis)
- **Jangan pernah menduplikasi logika harga di dalam kode aplikasi**
- Selalu gunakan `calcBookingLineItems(products, addons)` dari `@mera/supabase`
- Selalu ambil `products` segar dari Supabase sebelum tampilan harga apa pun — jangan pernah gunakan harga hardcoded di POS atau alur pemesanan
- `products.id` adalah integer (SERIAL), bukan UUID

---

## 8. Variabel Lingkungan (Environment Variables)

### `customer-portal` — `apps/customer-portal/.env.local`
```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
APPS_SCRIPT_URL=                    # URL Google Apps Script (server-side proxy /api/upload-strip)
NEXT_PUBLIC_APPS_SCRIPT_URL=        # Fallback env untuk proxy
```

### `pos-dashboard` — `apps/pos-dashboard/.env.local`
```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
VITE_PORTAL_URL=                    # Origin portal pelanggan (https://meraselfstudio.com)
VITE_POS_SECRET=                    # Secret x-mera-pos-key (wajib sama dengan public.is_pos_client() di Supabase)
POS_SECRET=                         # Secret x-mera-pos-key untuk Vercel serverless route /api/upload
VITE_OWNER_PIN_HASH=                # SHA-256 hash 4-digit PIN Owner
APPS_SCRIPT_URL=                    # URL Google Apps Script untuk /api/upload
VITE_APPS_SCRIPT_URL=               # URL Google Apps Script untuk dev proxy Vite
```

### Supabase Edge Functions
```
SUPABASE_URL=                       # Diinjeksikan otomatis
SUPABASE_SERVICE_ROLE_KEY=          # Diinjeksikan otomatis
POS_SECRET=                         # Wajib diset di Supabase Edge Function Secrets (sama dengan is_pos_client())
```

---

## 9. Fitur Dalam Pengembangan atau Direncanakan

Ini adalah fitur yang belum selesai ditemukan melalui inspeksi kode — dikonfirmasi dari status kode, bukan asumsi.

| Fitur | Lokasi | Status | Bukti |
|---------|---------|--------|---------|
| Katalog Produk & Studio Dinamis (Migrasi 019) | `supabase/migrations/019_*.sql` | SELESAI | Produk (Basic Studio, Close Up Room, Pas Photo, Granma's Closet, Add-ons) & studio sharing slot (`shared_closeup`) disinkronkan ke Supabase |
| Proxy Unggahan GDrive | `apps/customer-portal/src/app/api/upload-strip/route.ts` & `apps/pos-dashboard/api/upload.js` | SELESAI | Sudah terhubung, tervalidasi, dan memproses unggahan strip photobooth serta absensi kru ke Google Drive. |
| Hardening RLS & Scoped RPC (Migrasi 029) | `supabase/migrations/029_security_hardening.sql` | SELESAI | RPC `self_checkin` & `self_reschedule`, proteksi `x-mera-pos-key`, serta Edge Function `calculate-payroll` terautentikasi |
| `product_id` di addons (v2.1) | `packages/supabase/src/types/database.types.ts` | Dirilis; pemesanan yang lebih lama tidak memiliki field ini | `addons.product_id` ditandai opsional; logika inferensi fallback dalam `calcBookingLineItems` menangani ketiadaannya |

---

## 10. Aturan Kritis — JANGAN Ubah Tanpa Konfirmasi

### Aturan 1: Sanitasi ID Sesi
**File:** `apps/customer-portal/src/lib/sanitize.ts`

ID Sesi adalah **nama folder macOS** yang digunakan di Capture One pada Mac Mini.
Karakter yang tidak didukung akan merusak sistem file atau membuat folder tidak cocok.
**Selalu** panggil `sanitizeSessionId()` sebelum menulis `session_id` ke Supabase.

Format: `DD-SANITIZEDNAME-CODE` (mis. `27-AYU-MR`). Hanya karakter `[a-zA-Z0-9-]`.

### Aturan 2: Harga Bersama — Jangan Pernah Berubah
**File:** `packages/supabase/src/types/database.types.ts`

`calcBookingLineItems(products, addons)` adalah sumber kebenaran tunggal untuk perhitungan harga.
Ini harus digunakan di KEDUA sisi: `BookingFlow.tsx` (customer-portal) DAN pemrosesan pembayaran POS (pos-dashboard).
`hitungHargaBertingkat(product, pax)` adalah kalkulator harga bertingkat — juga berada di sini.

**Jangan pernah melakukan hardcode harga atau menduplikasi perhitungan matematika harga dalam file komponen.**

### Aturan 3: Keuangan Hanya Menghitung Transaksi PAID
Omzet/pendapatan hanya menghitung `transactions.status === 'PAID'`.
Jangan mengubah state machine transaksi tanpa meninjau agregasi keuangan.

### Aturan 4: Bypass Penggajian INTERN
Di `supabase/functions/calculate-payroll/index.ts`:
Saat `status_gaji === 'INTERN'`: `penalty_amount = 0`, `bonus_amount = 0`, `net_pay = 0`.
Ini disengaja — status INTERN hanya untuk pencatatan operasional, bukan pemrosesan gaji.

### Aturan 5: Isolasi Absensi
**Jangan pernah melakukan JOIN `attendance` dengan `registrations` atau `transactions`.**
Absensi adalah data khusus HR. `base_rate` pada catatan absensi dikunci saat clock-in dan tidak boleh diperbarui secara retroaktif, bahkan jika data gaji kru berubah.

### Aturan 6: Photobooth 100% Sisi Klien
**File:** `apps/customer-portal/src/components/PhotoboothPage.tsx`

Selama pengambilan gambar: **nol pemanggilan jaringan** — tidak ada Supabase, tidak ada unggahan, tidak ada API eksternal.
Output hanya berupa unduhan lokal browser. Unggahan Google Apps Script adalah tindakan opt-in (pilihan) pasca-sesi.
Jangan tambahkan panggilan jaringan ke `PhotoboothPage.tsx` tanpa keputusan produk yang eksplisit.

### Aturan 7: Array Slot Waktu Harus Tetap Sinkron
Array slot waktu pemesanan ada di KEDUA file:
- `apps/customer-portal/src/components/BookingFlow.tsx`
- `apps/pos-dashboard/src/App.tsx`

Jika Anda menambah, menghapus, atau mengubah slot waktu: **perbarui kedua file tersebut.**

### Aturan 8: Alasan Diskon Diperlukan
`discount_reason` harus non-null ketika `discount_amount > 0` pada suatu transaksi.
Ini adalah persyaratan audit pemilik yang keras (mutlak).

### Aturan 9: Kedaluwarsa KEEPSLOT adalah 6 Jam
Registrasi `ONLINE_KEEPSLOT` kedaluwarsa tepat 6 jam setelah `created_at`.
Papan POS otomatis menetapkan kedaluwarsa saat dimuat. Alur pemesanan mengatur `expires_at = now + 6h`.
Jangan ubah ini tanpa keputusan produk/bisnis.

### Aturan 10: PIN Pemilik di-Hardcode
`OWNER_PIN = '1609'` di-hardcode dalam `apps/pos-dashboard/src/App.tsx`.
Dapat diterima untuk penggunaan internal saat ini. Jangan pindahkan ke `.env` tanpa menambahkan manajemen rahasia yang tepat.
Jangan me-log atau mengeksposnya dalam error atau output konsol.

### Aturan 11: Tarif Shift dan Target Bonus Hardcoded (Konstanta yang Diketahui)
Di `apps/pos-dashboard/src/components/AttendanceBoard.tsx`:
- Tarif Weekday Full Time: **75.000 IDR**
- Tarif Weekend Shift 1 / Shift 2: **35.000 IDR**
- Tarif Weekend Full Time: **100.000 IDR**
- Target bonus weekday: omzet **1.000.000 IDR**
- Target bonus weekend: omzet **1.500.000 IDR**

Ini adalah konstanta bisnis. Jangan ubah tanpa instruksi pemilik yang eksplisit.

### Aturan 12: `products.id` adalah Integer, Bukan UUID
Tabel `products` menggunakan primary key integer SERIAL. Jangan pernah memperlakukan `Product.id` sebagai UUID.
Saat menyimpan `product_id` di dalam JSON `addons`, nilainya adalah `number`.

### Aturan 13: RLS Terbuka Lebar untuk Anon — Tidak Ada Data Rahasia di Tabel yang Dapat Diakses Anon
Klien Supabase anon dapat melakukan SELECT ke semua tabel publik. Jangan simpan data sensitif (PIN, info kontak pribadi, kredensial pembayaran) di tabel yang dapat dibaca oleh anon.
Hash PIN Kru disimpan — pastikan mereka tetap ter-hash (tidak pernah berupa plaintext).

---

## 11. Perintah Kunci

```bash
# Install
pnpm install

# Dev (semua aplikasi)
pnpm dev

# Per-app dev
pnpm --filter customer-portal dev      # localhost:3000
pnpm --filter pos-dashboard dev        # localhost:5173

# Build
pnpm build
pnpm --filter customer-portal build
pnpm --filter pos-dashboard build

# Pengecekan tipe (Type check) — SELALU jalankan setelah menyentuh tipe bersama di @mera/supabase
pnpm --filter customer-portal exec tsc --noEmit
pnpm --filter pos-dashboard exec tsc --noEmit

# Lint
pnpm lint

# Clean
pnpm clean
```

---

## 12. Deployment

### Customer Portal → Vercel
- Auto-deploys dari branch `main`
- Konfigurasi: `apps/customer-portal/vercel.json`
- **Deploy dua langkah via `deploy.sh`**: customer portal menggunakan `pnpm deploy --filter customer-portal` ke direktori sementara `.deploy-portal/` untuk menghindari masalah symlink monorepo dengan Vercel
- Konfigurasi Next.js (`next.config.ts`) men-transpile package workspace `@mera/ui` dan `@mera/supabase`

### POS Dashboard → Vercel
- Deploy via `deploy.sh` (`apps/pos-dashboard`, `vercel build --prod` + `vercel deploy --prebuilt --prod`)
- `sourcemap: false` di `vite.config.ts` untuk produksi
- Endpoint serverless `/api/upload` berada di `apps/pos-dashboard/api/upload.js`

### Supabase
- Edge functions: `supabase functions deploy calculate-payroll` (atau deploy via Supabase Dashboard bila keychain macOS menolak sertifikat CLI)
- Migrasi: `supabase/migrations/` (`001` → `029_security_hardening.sql`)

---

## 13. Peta File — Referensi Cepat

| Apa | Di Mana |
|------|-------|
| Semua tipe DB + harga bersama | `packages/supabase/src/types/database.types.ts` |
| Singleton klien Supabase | `packages/supabase/src/client.ts` |
| Ekspor publik package | `packages/supabase/src/index.ts` |
| Sanitizer ID Sesi | `apps/customer-portal/src/lib/sanitize.ts` |
| Alur pemesanan (pelanggan) | `apps/customer-portal/src/components/BookingFlow.tsx` |
| Landing page | `apps/customer-portal/src/components/LandingPage.tsx` |
| Photobooth gratis | `apps/customer-portal/src/components/PhotoboothPage.tsx` |
| Check-in mandiri | `apps/customer-portal/src/components/CheckinPage.tsx` |
| Proxy unggahan strip | `apps/customer-portal/src/app/api/upload-strip/route.ts` |
| Printer QR admin | `apps/customer-portal/src/app/admin/qr/page.tsx` |
| POS dashboard (semua logika) | `apps/pos-dashboard/src/App.tsx` |
| Papan absensi | `apps/pos-dashboard/src/components/AttendanceBoard.tsx` |
| Proxy upload foto absensi | `apps/pos-dashboard/api/upload.js` |
| Token desain CSS POS | `apps/pos-dashboard/src/index.css` |
| Halaman tiket customer | `apps/customer-portal/src/app/tiket/[id]/page.tsx` |
| POS Supabase client (`x-mera-pos-key`) | `packages/supabase/src/pos-client.ts` |
| Edge function penggajian | `supabase/functions/calculate-payroll/index.ts` |
| Migrasi DB | `supabase/migrations/` (`001` → `029`) |
| Skrip deployment | `deploy.sh` |
| Dokumen arsitektur (mulai dari sini) | `docs/9-current-project-context.md` |

---

## 14. Gotchas yang Diketahui (Masalah yang Sering Terjadi)

1. **Inline styles di mana-mana** — perubahan visual mengharuskan pengeditan file komponen secara langsung; tidak ada Tailwind atau sistem class CSS global.

2. **`App.tsx` di POS bersifat monolitik** — sebagian besar logika POS berada dalam satu file besar. Navigasi adalah peralihan state `view` (`useState('booking-management')`), bukan React Router, terlepas dari adanya dependensi router.

3. **RLS Hardening (`014` & `029`)** — Operasi tulis sensitif (`transactions`, `attendance`, `expenses`, `registrations UPDATE/DELETE`, storage `attendance-photos`) wajib memakai header `x-mera-pos-key` yang cocok dengan `public.is_pos_client()`. Check-in & reschedule mandiri pelanggan menggunakan RPC `SECURITY DEFINER` (`self_checkin` & `self_reschedule`).

4. **`products.id` adalah integer SERIAL** — bukan UUID. Jangan perlakukan sebagai UUID.

5. **Pemesanan lama tidak memiliki `product_id`** — `addons.product_id` ditambahkan pada v2.1. `calcBookingLineItems()` menggunakan fallback inferensi label kamar → kategori untuk data lama. Produk bertingkat (`tipe_harga = 'bertingkat'`) tidak menambahkan `Add Person` ganda.

6. **Slot waktu diduplikasi** — array slot waktu weekday (`12:00–21:00`) dan weekend (`09:00–21:00`) ada di `BookingFlow.tsx`, `tiket/[id]/page.tsx`, dan `App.tsx`. Ubah satu → pastikan semuanya sinkron.

7. **Penyimpangan (drift) dokumen lama** — file `docs/` 1–8 mereferensikan keputusan teknologi dan penamaan yang lebih lama. Percayai `CLAUDE.md` dan kode terbaru.

8. **Harga di-snapshot saat pemesanan** — `registration.addons.computed_price` menangkap harga saat pengiriman. Mengubah harga produk dalam DB tidak secara retroaktif memperbarui harga perhitungan pada pemesanan lama.

---

## 15. Changelog Terkini & Pembaruan Sistem (Juli 2026)

### 1. Pricelist & Produk Dinamis (Customer Portal)
- Halaman Pricelist dan alur pemesanan (Booking Flow) kini langsung mengambil data paket, addons, dan harga dari tabel `products` di database Supabase (bukan lagi *hardcode*). 
- Hal ini menjadikan database sebagai *single source of truth* untuk mencegah kesalahan rekapan dan harga.

### 2. Perubahan Studio & Katalog Produk
- Menghapus studio usang ("Majestic Studio" & "Elevator Studio").
- Menambahkan paket baru ke database (Basic Studio, Close Up Room, Pas Photo) dan mengatur slot *sharing* (*Close Up* & *Pas Photo* menggunakan slot fisik yang sama).
- Mengganti aset warna *background* (menghapus Brown, Dusty Pink, Blue, lalu menambahkan Soft Pink, Choco, Olive Green).

### 3. Otomasi Capture Engine
- Menambahkan endpoint `POST /api/sessions/create` dan `GET /api/sessions/:sessionId/stats` di `server.js` Mac Mini untuk otomatisasi pembuatan *folder* sesi Capture One.

### 4. Integrasi GDrive via Google Apps Script Proxy
- Script Google Apps Script telah disempurnakan (mendukung `doGet` dan `doPost`) sebagai proxy *serverless* tanpa batas CORS.
- Berfungsi penuh untuk menyimpan *strip photobooth* (gratis) dan *foto absensi kru* (wajib) langsung ke Google Drive studio secara otomatis di *background*.

### 5. Pembaruan Manajemen Kru & Magang (POS Dashboard)
- Menambahkan jenis status gaji baru: `INTERN` (anak magang).
- Akun berstatus *Intern* dapat menggunakan mesin absensi, namun diblokir dari akses masuk ke dasbor POS utama.
- Fitur eksport laporan (PDF) terpisah untuk rekap absen khusus anak magang.

### 6. Perbaikan UI & Fitur POS Dashboard
- **Fitur Laci Kasir & Pembayaran**: Menambahkan indikator saldo laci kas, perhitungan uang kembalian (*change*) untuk nota cetak termal, serta melabeli pembayaran `Online QRIS` vs `Keep Slot` dengan warna di Ringkasan Booking.
- **Edit Package**: Kru kini bisa langsung mengubah Paket (Package) tamu pada saat di studio dari rincian booking.
- **Stuck Login Crew PRO (Bugfix)**: Memperbaiki zona waktu (*timezone WIB to UTC mismatch*) yang menyebabkan sistem gagal membaca absen kru di pagi hari.
- **Optimistic UI & Realtime**: Memberikan *optimistic state update* pada `attendance` di POS sehingga dasbor terbuka instan sesaat setelah kru clock-in (tidak perlu lagi klik "Back" / menunggu *fetch* 15 detik).

---

## 16. Pembaruan Sistem & Hardening (Desember 2026)

### 1. Penyederhanaan Monorepo
- Menghapus penuh `apps/kiosk`, `apps/capture-engine`, `Méra Studio.app`, `start-studio.command`, `.vercel-kiosk-project.json`, dan seluruh modul **Cafe POS** (`apps/pos-dashboard/src/components/cafe/`).
- Monorepo kini fokus pada 2 aplikasi produksi di Vercel: `customer-portal` dan `pos-dashboard`.

### 2. Perbaikan Bug Fungsional (Batch A)
- **PhoneBooth (`PhotoboothPage.tsx`)**: Memperbaiki bug layar hitam saat Start/Retake dan shot 2–3 dengan memasang `streamRef` saat `<video>` mount dan mempertahankan `<canvas>` selama fase `reviewing`.
- **Booking Date Picker (`BookingFlow.tsx`)**: Menyamakan kalkulasi tanggal ke WIB (`UTC+7`) untuk menghilangkan bug geser -1 hari pada pukul 00:00–06:59 WIB.
- **POS Transaksi & Rekap (`App.tsx`)**: `advanceBooking` kini memakai `.insert(...).select('*').single()` agar UUID transaksi sesuai DB; navigasi Monthly Recap WIB diperbaiki; auto-load dipindah ke `useEffect` agar mode Manual tidak rusak dan `crewList` tidak terhapus.
- **Harga Bertingkat (`database.types.ts`)**: Memperbaiki double-charge `Add Person` pada produk bertipe `bertingkat`.
- **Sistem Tiket (`/tiket/[id]` & `BookingFlow.tsx`)**: Menghapus tombol mati ke Kiosk, menyamakan slot reschedule (`12:00–21:00` weekday / `09:00–21:00` weekend), memperbaiki `localStorage` reset saat buat booking baru, menambah tombol langsung ke halaman tiket live, dan memblokir reschedule saat status `PROCESSED` / slot lewat.
- **Customer Manual Walk-in (POS)**: Menambahkan modal `+ Tambah Customer Manual (Tanpa Jam)` (`preferred_time: null`) dan memastikan booking `COMPLETED`/`PAID` langsung hilang dari kolom kiri (`Pending`, `Verified`, `In Studio`) menuju `Paid Today`.

### 3. Keamanan & RLS Hardening (Batch B)
- **Migrasi `029_security_hardening.sql`**: Menghapus `registrations_anon_update`, menambahkan RPC `self_checkin` & `self_reschedule`, serta memperketat RLS storage `attendance-photos` dan tabel inventori.
- **Rotasi Secret & Source Maps**: Menghapus fallback `x-mera-pos-key` hardcoded dari `pos-client.ts`, menghapus `insert_interns.mjs`, menonaktifkan `sourcemap` produksi Vite, dan merotasi `POS_SECRET` di Supabase & Vercel.
- **Edge Function `calculate-payroll`**: Mewajibkan autentikasi `x-mera-pos-key` / JWT, filter `COMPLETED`, timezone WIB (`+07:00`), dan kalkulasi `bonus_amount`.
- **Upload Proxies & XSS**: Memperketat `/api/upload-strip` dan `/api/upload` (validasi MIME, ukuran 10MB, cek `res.ok`, `folderId` server-side, `x-mera-pos-key` pada `/api/upload`), serta menambahkan `escapeHtml` pada export slip gaji POS.

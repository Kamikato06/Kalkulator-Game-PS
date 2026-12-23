# KazuGames — PS4 Game Catalog & External HDD Size Calculator

Aplikasi web **full-stack serverless** berbasis **[Laravel for Rust](https://crates.io/crates/laravel-rust) + PostgreSQL** untuk mengeksplorasi katalog **3.000+ game PS4**, menghitung kapasitas efektif **Harddisk External** (`500 GB` & `1 TB`) secara *real-time*, menghasilkan **ID Order unik (`KZ-YYMMDD-XXXX`)**, serta mengelola katalog & pesanan melalui **Admin Dashboard** yang telah diperkeras keamanannya.

🔗 **Live Production:** [https://kazugame.my.id](https://kazugame.my.id)

---

## Fitur Utama

- **Katalog 3.000+ Game PS4 Interaktif** — Pencarian instan berdasarkan judul/nomor urut, filter genre, penyortiran ukuran (`GB`/`MB`), paginasi responsif, dan *lazy-loaded cover art* dari CDN.
- **Kalkulator Kapasitas Efektif Real-Time** — Menghitung total ukuran (`GB` & `TB`), persentase pemakaian *progress bar* dengan indikator peringatan kapasitas, serta sisa memori Harddisk External secara langsung.
- **PiP-Safe Single-Page Navigation & Custom Video.js Player** — Navigasi mulus antara halaman *Landing* dan *Kalkulator* tanpa memutus *Picture-in-Picture (PiP)* video tutorial, lengkap dengan gestur *double-tap ±5s* dan *long-press 2× speed*.
- **Sistem Pemesanan & Notifikasi Otomatis** — Menghasilkan ID Order unik (`KZ-YYMMDD-XXXX`), mencatat riwayat order di **PostgreSQL**, dan mengirim detail pesanan otomatis ke email seller melalui **Gmail SMTP (`lettre` Rust TLS)**.
- **Admin Dashboard & Mode Maintenance** — CRUD katalog game *single-row* SQL (dengan *optimistic UI queue* & upload gambar sampul ke Supabase Storage), CRUD preset Harddisk External, riwayat order pelanggan, konfigurasi SMTP, serta sakelar *Maintenance Mode* dengan *server-verified admin bypass*.

---

## 🏗️ Arsitektur & Tech Stack

```mermaid
flowchart LR
    User["Browser (Desktop / Mobile)"] --> CF["Cloudflare Edge (WAF, DDoS, SSL, Cache)"]
    CF --> VercelStatic["Vercel CDN (Static Web UI)"]
    CF --> RustAPI["Vercel Serverless Function (Laravel for Rust — api/index.rs)"]
    RustAPI --> PG["Supabase PostgreSQL 17 (PgBouncer Pooler + RLS + RAM Cache)"]
    RustAPI --> Supabase["Supabase Storage CDN (Game Covers & Tutorial Video)"]
    RustAPI --> SMTP["Gmail SMTP TLS (Order Notifications)"]
```

| Layer | Teknologi |
| :--- | :--- |
| **Backend** | **Laravel for Rust 0.5** (Rust Edition 2024, `rustc` ≥ 1.99) di atas `vercel_runtime` + `tokio` |
| **Database** | **PostgreSQL 17 (Supabase)** dengan PgBouncer Transaction Pooler (`ap-southeast-1`), model & query builder Laravel, indexes, & Row-Level Security (RLS) |
| **Email & Kriptografi** | `lettre` (Async SMTP Rustls), `scrypt`, `hmac` + `sha2` (HMAC-SHA256), `subtle` (*constant-time comparison*) |
| **Frontend** | Vanilla HTML5, CSS3 (gaya neo-brutalism, tema gelap & terang; semua warna di awal `base.css`), Vanilla JS (*ES modules*, tanpa bundler), Video.js |
| **Media & Edge** | **Supabase Storage CDN** + **Cloudflare** (Full Strict SSL, WAF, Edge Rate Limiting) + **Vercel** (`sin1` Singapore) |

---

## 🔐 Keamanan (Security Hardening)

- **Database-Level Isolation (RLS + Least Privilege):** Seluruh 7 tabel PostgreSQL (`games`, `harddisks`, `orders`, `admin_config`, `smtp_config`, `app_settings`, `rate_limits`) mengaktifkan **Row-Level Security (RLS)** dengan pencabutan hak akses `anon`/`authenticated`, sehingga akses data hanya melalui backend Rust dengan parameterized query.
- **Password Hashing Kuat:** Password admin di-*hash* menggunakan `scrypt` (`N=16384, r=8, p=1`) dengan *random 128-bit salt* dan diverifikasi secara *constant-time* (`subtle::ConstantTimeEq`).
- **Sesi `HttpOnly` Bertanda Tangan HMAC:** Token sesi ditandatangani dengan `HMAC-SHA256` (`ADMIN_SESSION_SECRET`), disimpan di cookie `HttpOnly; Secure; SameSite=Strict`, serta mendukung pencabutan sesi instan (*token version revocation*) saat logout atau ganti password.
- **Proteksi Brute-Force & Rate Limiting:** Pembatasan percobaan login per-IP & global (otomatis *lockout* 15 menit + *delay* anti-*timing*) tersimpan di tabel `rate_limits` PostgreSQL, menggunakan IP asli dari header terpercaya (`CF-Connecting-IP` / `X-Vercel-Forwarded-For`).
- **Proteksi CSRF & Hidden Admin Route:** Validasi `Origin` / `Referer` ketat pada seluruh endpoint mutasi, header `HSTS` / `X-Frame-Options` / `X-Content-Type-Options`, serta kompilasi halaman admin ke *custom slug* rahasia (`ADMIN_PANEL_SLUG`) saat *build*.

---

## 📂 Struktur Proyek

```text
kazugames-ps4-calculator/
├── api/index.rs              # Entry point Vercel: hanya menjalankan aplikasi di src/
├── src/                      # Backend (struktur standar Laravel)
│   ├── app.rs                # Konfigurasi aplikasi: route, middleware, mailer, format error
│   ├── main.rs               # Perintah CLI: `cargo run -- migrate`, `route:list`, ...
│   ├── config/               # Koneksi database & variabel environment
│   ├── routes/api.rs         # Daftar seluruh endpoint /api/*
│   ├── http/
│   │   ├── handlers/         # Satu file per resource (admin/ untuk endpoint khusus admin)
│   │   └── middleware/       # Sesi admin, CSRF (same-origin), batas order, Cache-Control
│   ├── models/               # Model per tabel
│   ├── services/             # Logika bisnis: sesi, password, rate limit, order, gambar, cache
│   ├── mail/                 # Email order & transport Gmail
│   └── testing.rs            # Konfigurasi aplikasi untuk tes
├── tests/api/                # Tes setiap endpoint lewat HTTP
├── database/
│   ├── schema.sql            # Skema PostgreSQL, index, & Row-Level Security (RLS)
│   └── migrations/           # Migrasi; yang pertama menjalankan schema.sql
├── web/
│   ├── index.html            # Landing page: sampul game, langkah pesan, video, & FAQ
│   ├── calculator.html       # Katalog & kalkulator (/kalkulator)
│   ├── admin.html            # Admin dashboard (di-build ke /<ADMIN_PANEL_SLUG>)
│   ├── css/                  # base, icons, & motion (semua halaman), catalog, calculator, admin, landing
│   ├── js/
│   │   ├── theme-boot.js     # Memasang tema gelap/terang sebelum halaman tampil
│   │   ├── shared/           # Dipakai lebih dari satu halaman: API, katalog, tab, validasi, fokus, ...
│   │   ├── motion/           # Animasi: background, tilt, konfeti, hitung angka, ...
│   │   ├── landing/          # Landing page; entry: main.js
│   │   ├── calculator/       # Kalkulator; entry: page.js
│   │   └── admin/            # Admin dashboard; entry: main.js
│   └── img/                  # Logo
├── data/*.seed.json          # Katalog & preset cadangan saat API tidak tersedia
├── scripts/
│   ├── build.js              # web/ + data/ → public/ (CSS & JS di folder ber-hash)
│   ├── dev.js                # Server lokal
│   └── dev/                  # Bagian server lokal: file statis & proses Rust API
├── Cargo.toml
├── package.json
└── vercel.json               # Routing & HTTP headers
```

**Menambah endpoint:** buat handler di `src/http/handlers/`, daftarkan di `src/routes/api.rs`, lalu tambahkan tesnya di `tests/api/`.

---

## ⚙️ Konfigurasi Environment Variables

Salin [`.env.example`](./.env.example) atau tambahkan variabel berikut pada **Vercel Project Settings → Environment Variables**:

| Variabel | Tipe | Keterangan |
| :--- | :--- | :--- |
| `DATABASE_URL` | `Sensitive` | Connection string **PostgreSQL** (disarankan Supabase Transaction Pooler `:6543`). |
| `ADMIN_SESSION_SECRET` | `Sensitive` | Secret acak 256-bit (64 karakter hex) untuk menandatangani cookie sesi admin. |
| `ADMIN_PANEL_SLUG` | `Sensitive` | Slug URL rahasia untuk mengakses halaman Admin Dashboard. |
| `SUPABASE_URL` | `Plain` | Base URL proyek Supabase (`https://<project-ref>.supabase.co`). |
| `SUPABASE_BUCKET` | `Plain` | Nama bucket publik Supabase Storage (default: `game-images`). |
| `SUPABASE_ANON_KEY` | `Sensitive` | API key Supabase untuk mengunggah sampul game dari Admin Dashboard. |
| `ORDER_RECIPIENT_EMAIL` | `Sensitive` | Alamat email tujuan penerima notifikasi pesanan pelanggan. |

---

## 🚀 Setup Database, Build & Deployment

1. **Siapkan `.env` & skema PostgreSQL:**
   ```bash
   cp .env.example .env   # isi DATABASE_URL, ADMIN_SESSION_SECRET, dll.
   cargo run -- migrate
   ```
   Migrasi aman dijalankan di database yang sudah berisi data. Alternatifnya, jalankan [`database/schema.sql`](./database/schema.sql) di Supabase SQL Editor.

2. **Tes & lint backend:**
   ```bash
   TEST_DATABASE_URL=postgres://postgres@127.0.0.1/kazugames_test cargo test
   cargo clippy --all-targets
   cargo fmt --check
   ```
   Tes butuh server PostgreSQL lokal dengan user yang boleh membuat database, dan **tidak pernah** memakai `DATABASE_URL`. Nilai di atas adalah default-nya. Setelah mengubah `schema.sql`, jalankan `touch src/app.rs` supaya database tes dibuat ulang.

3. **Jalankan di localhost:**
   ```bash
   npm run dev            # web + Rust API  → http://localhost:3000
   npm run dev:static     # tanpa Rust/DB, katalog memakai data/*.json
   ```
   `scripts/dev.js` mem-build `web/` ke `public/` (otomatis rebuild saat file berubah), melayani clean URL seperti Vercel (`/kalkulator`, `/<ADMIN_PANEL_SLUG>`), dan meneruskan `/api/*` ke binary Rust (`cargo run`, port `API_PORT`, default `3001`). Port web bisa diubah via `PORT`.

4. **Deploy ke Vercel:**
   Hubungkan repositori GitHub ke **Vercel** dengan pengaturan:
   - **Build Command:** `node scripts/build.js`
   - **Output Directory:** `public`
   - Pastikan seluruh Environment Variables di atas sudah diisi pada dashboard Vercel.
   - Versi Rust untuk build diatur oleh `RUSTUP_TOOLCHAIN` di [`vercel.json`](./vercel.json), karena versi bawaan Vercel lebih lama dari yang dibutuhkan `Cargo.toml`.

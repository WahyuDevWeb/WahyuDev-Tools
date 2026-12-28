<div align="center">

# VORTEX MOTION

**Studio Web Template CapCut & Preset Alight Motion Real-Time, Render MP4 Hingga 1440p QHD (30–120 FPS) Langsung Dari Browser, PWA Installable, dan Sistem VIP Per-Platform dalam Tema Manga Jepang Penuh.**

[![React 19](https://img.shields.io/badge/React-19-0A0A0A?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-0A0A0A?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Express](https://img.shields.io/badge/Express-Server-0A0A0A?style=flat-square&logo=express&logoColor=white)](https://expressjs.com)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite_Database-D61F26?style=flat-square&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0A0A0A?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Firebase Auth](https://img.shields.io/badge/Firebase-Auth-0A0A0A?style=flat-square&logo=firebase&logoColor=white)](https://firebase.google.com)
[![PWA Ready](https://img.shields.io/badge/PWA-WebAPK_Ready-D61F26?style=flat-square&logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)

<br />

**Template CapCut & Preset Alight Motion** &nbsp;&middot;&nbsp; **540p – 1440p QHD · 30–120 FPS** &nbsp;&middot;&nbsp; **Sync Creator TikTok Real-Time** &nbsp;&middot;&nbsp; **OTP Gmail SMTP Gratis** &nbsp;&middot;&nbsp; **PWA / WebAPK**

[Fitur Utama](#fitur-utama) &nbsp;&middot;&nbsp; [Paket VIP Mingguan](#paket-vip-mingguan--auto-hapus) &nbsp;&middot;&nbsp; [Panduan `.env`](#panduan-environment-variables) &nbsp;&middot;&nbsp; [Arsitektur](#arsitektur-sistem) &nbsp;&middot;&nbsp; [API Backend](#referensi-api-backend) &nbsp;&middot;&nbsp; [Lokal](#menjalankan-secara-lokal) &nbsp;&middot;&nbsp; [Deploy Vercel](#deploy-ke-github--vercel)

</div>

---

## Tentang Vortex Motion

**Vortex Motion** adalah studio web pembuat video viral bertema **komik Manga Jepang penuh** untuk mengedit **Template CapCut** dan **Preset Alight Motion** langsung dari browser — **tanpa perlu membuka aplikasi CapCut maupun Alight Motion**.

Pengguna cukup memilih template/preset dari katalog creator TikTok (atau menempelkan tautan TikTok/YouTube/CapCut/Alight Motion), mengunggah 2–8 foto pribadi, menyesuaikan teks, efek beat/BPM, filter, serta musik MP3 kustom, lalu mengekspor langsung menjadi video **MP4** dengan pilihan resolusi **540p (SD Gratis)** hingga **1440p (QHD VIP)** dan frame rate **30 FPS hingga 120 FPS** yang adaptif di semua perangkat HP.

Seluruh penyimpanan data permanen (akun user, daftar creator, katalog template/preset, status VIP mingguan, pesanan TopUp, Live Chat, dan notifikasi) tersimpan aman di **Cloudflare D1** (dengan dukungan fallback **PostgreSQL**). Dibangun dan dirawat oleh **Wahyu Ramadhan** ([@WahyuDevWeb](https://t.me/WahyuDevWeb)).

---

## Fitur Utama

| Modul | Ringkasan |
| :--- | :--- |
| **Tema Manga Jepang Penuh & 120fps Smooth UI** | Panel tinta `#0A0A0A`, bayangan komik tegas, pola halftone klasik, aksen crimson `#D61F26`, wordmark **VORTEX MOTION** yang lantang, serta animasi antarmuka ringan di layar HP maupun desktop. |
| **Katalog Creator TikTok Real-Time** | Admin dapat menambahkan username creator TikTok kategori **Template CapCut** atau **Preset Alight Motion**. Sistem otomatis memindai proyek lama & terbaru dari creator tersebut, lengkap dengan tombol **`Cek Update Template / Preset`** dan **`Update Sekarang`** di web untuk menarik rilisan baru secara real-time. |
| **Filter Bersih & Tanpa Bawaan** | Katalog difokuskan khusus pada hasil creator & tautan publik (`Semua`, `CapCut`, `Alight Motion`) tanpa template bawaan statis. Semua pengguna baru otomatis melihat seluruh katalog yang sudah tersinkron. |
| **Editor Foto → MP4 Langsung di Web** | Tanpa perlu pindah ke aplikasi CapCut atau Alight Motion: ganti foto slot, atur durasi/BPM, rasio video (`9:16`, `1:1`, `16:9`), stiker/teks, audio MP3, preview 60–120fps, lalu render langsung menjadi file **`.mp4`** privat di browser (`mp4-muxer` + WebCodecs / Canvas fallback adaptif anti-error di semua HP). |
| **Pilihan Resolusi & FPS Lengkap** | Bebas pilih **540p (SD — Gratis)**, **720p (HD — VIP)**, **1080p (FHD — VIP)**, dan **1440p (QHD — VIP)** dengan opsi **30 FPS, 60 FPS, 90 FPS, dan 120 FPS** (otomatis menyesuaikan kemampuan hardware codec HP saat render agar tidak gagal/blank). |
| **Tempel Link Video / Preset** | Mendukung resolusi tautan TikTok, YouTube Shorts/Video, CapCut, dan Alight Motion langsung ke dalam editor web. |
| **PWA / WebAPK Android & Pull-to-Refresh** | Bisa langsung dipasang sebagai aplikasi di layar utama HP (`vite-plugin-pwa`, Service Worker `autoUpdate`, ikon adaptif *maskable*, indikator mode offline) serta tarik ke bawah (**Pull-to-Refresh**) untuk mengecek pembaruan. |
| **Pendaftaran Ketat & OTP Gmail SMTP Gratis** | Pendaftaran akun baru lewat **Email maupun Google** wajib menggunakan akun **`@gmail.com` asli** (tanpa alias `+`) dan verifikasi **kode OTP 6 digit** via **Gmail SMTP + App Password** (tanpa perlu beli domain). |
| **Penghapusan Akun & Data Aman** | Data akun & progres user tetap tersimpan permanen lintas sesi. Jika user menghapus akun permanen atau Admin menghapus user/creator, seluruh datanya dibersihkan total tanpa sisa. |
| **Live Chat & Notifikasi Global** | Live Chat 24 jam dengan AI Auto-Reply saat Admin offline, notifikasi personal, serta Broadcast global oleh Admin dari Panel Admin. |

---

## Paket VIP Mingguan & Auto-Hapus

Hak akses ekspor VIP (**720p HD**, **1080p FHD**, **1440p QHD**) dipisahkan secara ketat per platform agar user bisa memilih sesuai kebutuhan, atau langsung membuka keduanya dengan paket Combo:

| Nama Paket | Durasi | Harga | Cakupan Akses Ekspor VIP |
| :--- | :---: | :---: | :--- |
| **Paket VIP Alight Motion** | `7 Hari Aktif` | **Rp 10.850** | Khusus membuka ekspor HD/FHD/QHD pada **Preset Alight Motion** saja (Template CapCut tetap 540p gratis). |
| **Paket VIP Template CapCut** | `7 Hari Aktif` | **Rp 15.850** | Khusus membuka ekspor HD/FHD/QHD pada **Template CapCut** saja (Preset Alight Motion tetap 540p gratis). |
| **Paket VIP Combo (AM + CapCut)** | `7 Hari Aktif` | **Rp 20.850** | Membuka penuh ekspor HD/FHD/QHD pada **Alight Motion sekaligus Template CapCut**. |

### Pembayaran & Keamanan Masa Aktif VIP
- **Metode Pembayaran:** Transfer manual **SeaBank** (`901590547224` a.n. `Wahyu Ramadhan`) dengan unggah bukti transfer & tombol konfirmasi langsung via Live Chat / Telegram. Fitur **QRIS Otomatis** berstatus *Maintenance*.
- **Auto-Hapus VIP Saat Masa Aktif Habis:** Timestamp kedaluwarsa (`alightMotionExpiresAt` & `capcutExpiresAt`) disimpan terpisah dan diperiksa pada setiap sesi (`/api/auth/me`, login, admin overview, serta background sweep berkala). Begitu durasi **7 hari habis (`<= Date.now()`)**, hak akses VIP yang kedaluwarsa otomatis dihapus bersih dan tersimpan ulang ke database, sementara **akun utama user dan data lainnya tetap aman terjaga**.
- **Kontrol Panel Admin:** Admin dapat menyetujui/menolak order pembayaran serta mengubah paket VIP user secara langsung (`Gratis (540p)`, `VIP Alight Motion`, `VIP Template CapCut`, `VIP Combo AM + CapCut`).

---

## Panduan Environment Variables

Tambahkan variabel berikut di **Vercel → Settings → Environment Variables** (atau salin `.env.example` menjadi `.env` saat menjalankan secara lokal).

> **Peringatan Keamanan:** JANGAN PERNAH menaruh API key, password, token, atau secret asli di `.env.example` maupun repository GitHub!

| Variabel | Wajib | Fungsi & Sumber |
| :--- | :---: | :--- |
| `SESSION_SECRET` | **Ya** | Kunci acak minimal 32 karakter ([generate-secret.vercel.app/32](https://generate-secret.vercel.app/32)) untuk mengamankan cookie sesi, hash OTP 6 digit, dan enkripsi AES-256-GCM. |
| `ADMIN_EMAIL` | **Ya** | Alamat Gmail pribadi pemilik website (akses penuh Panel Admin & VIP Owner). |
| `ADMIN_PASSWORD` | **Ya** | Password login khusus Admin (minimal 6 karakter). |
| `CLOUDFLARE_ACCOUNT_ID` | **Ya** | Account ID dari **[dash.cloudflare.com](https://dash.cloudflare.com)** → Workers & Pages → D1. |
| `CLOUDFLARE_D1_DATABASE_ID` | **Ya** | Database ID dari database Cloudflare D1 Anda. |
| `CLOUDFLARE_API_TOKEN` | **Ya** | Custom Token izin **Account \| D1 \| Edit** dari **[dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens)**. |
| `GMAIL_APP_PASSWORD` | **Ya** | Sandi Aplikasi Google 16 karakter dari **[myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)** untuk kirim OTP 6 digit gratis ke semua user. |
| `GMAIL_USER` | Opsional | Email pengirim OTP (jika dikosongkan, otomatis memakai `ADMIN_EMAIL`). |
| `FIREBASE_API_KEY` | **Ya** | Nilai `apiKey` dari Firebase Console → Project settings → Web App Config. |
| `FIREBASE_AUTH_DOMAIN` | **Ya** | Nilai `authDomain` dari Firebase Console. |
| `FIREBASE_PROJECT_ID` | **Ya** | Nilai `projectId` dari Firebase Console. |
| `FIREBASE_STORAGE_BUCKET` | **Ya** | Nilai `storageBucket` dari Firebase Console. |
| `FIREBASE_MESSAGING_SENDER_ID` | **Ya** | Nilai `messagingSenderId` dari Firebase Console. |
| `FIREBASE_APP_ID` | **Ya** | Nilai `appId` dari Firebase Console. |

> **Catatan Firebase Console:** Aktifkan **Authentication → Sign-in method → Google**, lalu tambahkan domain Vercel Anda ke **Authentication → Settings → Authorized domains**.
> **Fallback PostgreSQL:** Jika tidak memakai Cloudflare D1 di lingkungan tertentu, aplikasi juga mendukung variabel `SQL_HOST`, `SQL_USER`, `SQL_PASSWORD`, dan `SQL_DB_NAME`.

---

## Arsitektur Sistem

```text
+-------------------------------------------------------------------+
|                 Browser Client (React 19 · WebCodecs)             |
|   AuthGate | Katalog Creator | Tempel Link | Editor MP4 | VIP     |
|   Notifikasi | Live Chat | About | Panel Admin                    |
+-------------------------------+-----------------------------------+
                                | HTTPS / HttpOnly Cookie / Bearer
                                v
+-------------------------------------------------------------------+
|                 Express Backend (server/app.ts)                   |
|  • Vercel Entry (api/index.ts)      • Creator Sync & Auto-Detect  |
|  • Strict Per-Platform VIP + Expiry • Gmail SMTP OTP 6 Digit      |
|  • Link Resolver (TT/YT/CC/AM)      • Live Chat & Admin Controls  |
+-------------------+---------------------------+-------------------+
                    |                           |
                    v                           v
+-----------------------------------+ +-----------------------------+
|    Cloudflare D1 / PostgreSQL     | |       Firebase Auth         |
|  • users          • chat_messages | |  (Google Sign-In Verifier)  |
|  • notifications  • app_settings  | |                             |
|    (vip_memberships, creators,    | |                             |
|     custom_templates, orders)     | |                             |
+-----------------------------------+ +-----------------------------+
```

---

## Referensi API Backend

### Autentikasi, Akun & Presensi
| Method & Path | Akses | Deskripsi |
| :--- | :---: | :--- |
| `GET /api/auth/status` | Publik | Cek status database, provider OTP (`gmail-smtp`), Firebase Auth, & konfigurasi Admin |
| `POST /api/auth/send-otp` | Publik | Kirim kode OTP 6 digit ke email `@gmail.com` asli (daftar Email, Google, & reset password) |
| `POST /api/auth/verify-otp` | Publik | Verifikasi OTP 6 digit, buat akun baru dengan `scrypt`, & terbitkan sesi |
| `POST /api/auth/register` | Publik | Pendaftaran akun baru `@gmail.com` |
| `POST /api/auth/login` | Publik | Login email + password + hitung status VIP aktif per platform |
| `POST /api/auth/google` | Publik | Verifikasi token Google Firebase & sinkron status VIP |
| `POST /api/auth/admin-claim` | Satu Kali | Aktivasi password Admin pertama kali bila belum diset |
| `GET /api/auth/me` | Wajib | Profil akun aktif, status VIP per platform (`vipAlightMotion`, `vipCapcut`, expiry), & auto-bersih VIP kedaluwarsa |
| `POST /api/auth/logout` | Sesi | Keluar sesi tanpa menghapus data akun |
| `DELETE /api/auth/account` | Wajib | Hapus akun pribadi permanen beserta seluruh data & VIP (`confirm: "HAPUS"`) |
| `POST /api/presence/heartbeat` | Wajib | Sinkron jumlah pengguna aktif gabungan (**User + Admin**) |

### Creator TikTok, Template CapCut & Preset Alight Motion
| Method & Path | Akses | Deskripsi |
| :--- | :---: | :--- |
| `GET /api/creators` | Publik | Daftar creator TikTok terpantau (`capcut` / `alight-motion`) beserta jumlah item |
| `GET /api/creators/check-updates` | Wajib | Cek pembaruan real-time proyek creator lama maupun baru |
| `POST /api/creators/sync-updates` | Wajib | Terapkan (**Update Sekarang**) seluruh template & preset baru ke katalog aktif |
| `POST /api/admin/creators` | **Admin** | Tambah username creator TikTok (`capcut` atau `alight-motion`) & tarik seluruh proyeknya |
| `POST /api/admin/creators/:id/sync-links` | **Admin** | Sinkron ulang tautan proyek milik creator tertentu |
| `DELETE /api/admin/creators/:id` | **Admin** | Hapus creator beserta seluruh template/preset miliknya secara bersih |
| `GET /api/templates/custom` | Publik | Ambil seluruh katalog Template CapCut & Preset Alight Motion aktif |
| `POST /api/templates/resolve-link` | Publik | Parsing tautan TikTok, YouTube, CapCut, atau Alight Motion ke proyek editor web |
| `POST /api/templates/submit-public` | Wajib | Simpan/bagikan preset atau template ke katalog publik |

### Pembayaran VIP, Live Chat, Notifikasi & Panel Admin
| Method & Path | Akses | Deskripsi |
| :--- | :---: | :--- |
| `GET /api/topup/orders` | Wajib | Riwayat pesanan pembelian paket VIP milik user |
| `POST /api/topup/orders` | Wajib | Kirim konfirmasi pembayaran SeaBank untuk `am-weekly`, `capcut-weekly`, atau `combo-weekly` |
| `POST /api/admin/topup/:id/approve` | **Admin** | Setujui pesanan & aktifkan masa VIP 7 hari sesuai paket yang dibeli |
| `POST /api/admin/topup/:id/reject` | **Admin** | Tolak pesanan pembelian VIP |
| `POST /api/admin/users/vip` | **Admin** | Atur paket VIP user secara langsung (`none`, `am-weekly`, `capcut-weekly`, `combo-weekly`) |
| `GET /api/admin/overview` | **Admin** | Statistik online, status DB, daftar order pending, & manajemen user (sekaligus membersihkan VIP kedaluwarsa) |
| `DELETE /api/admin/users/:email` | **Admin** | Hapus akun user non-admin & seluruh datanya permanen |
| `GET/POST /api/chat/messages` | Wajib | Riwayat & kirim pesan Live Chat (+ AI Auto-Reply saat Admin offline) |
| `GET /api/chat/threads` | **Admin** | Daftar percakapan user di Panel Admin |
| `POST /api/admin/live-status` | **Admin** | Toggle status Admin Online 24 Jam & AI Auto-Reply |
| `GET /api/notifications` | Wajib | Daftar notifikasi & unread counter |
| `POST /api/notifications/read` | Wajib | Tandai notifikasi sudah dibaca |
| `POST /api/admin/users/notify` | **Admin** | Kirim notifikasi personal atau broadcast (`"all"`) |
| `DELETE /api/admin/notifications` | **Admin** | Hapus semua notifikasi global |

---

## Menjalankan Secara Lokal

```bash
# 1. Clone repository
git clone https://github.com/WahyuDevWeb/Vortex-Motion.git
cd Vortex-Motion

# 2. Pasang dependensi
npm install

# 3. Salin template environment variables lalu isi nilainya
cp .env.example .env

# 4. Jalankan server development (port 3000)
npm run dev

# 5. Verifikasi tipe TypeScript & build produksi
npm run lint
npm run build
npm start
```

---

## Deploy ke GitHub & Vercel

1. Push kode terbaru ke branch `main` repository GitHub Anda.
2. Import repository di **[vercel.com](https://vercel.com)** dengan Framework Preset **Vite** (`api/index.ts` otomatis menangani seluruh rute `/api/*`).
3. Tambahkan Environment Variables yang diperlukan di **Vercel → Settings → Environment Variables** (centang *Production, Preview, Development*), lalu klik **Save** dan **Redeploy**.
4. Pastikan domain Vercel Anda sudah didaftarkan di **Firebase Console → Authentication → Settings → Authorized domains** dan **Google** aktif di **Sign-in method**.
5. Buka `https://<domain-vercel-kamu>/api/auth/status` untuk memverifikasi `databaseConnected: true`, `emailProviderConfigured: true`, `firebaseEnabled: true`, dan `adminPasswordConfigured: true`.

---

<div align="center">

### Developer & Kontak

**Wahyu Ramadhan** (`@WahyuDevWeb`) · *Full-Stack Web Developer*

[![Telegram](https://img.shields.io/badge/Telegram-@WahyuDevWeb-0A0A0A?style=flat-square&logo=telegram&logoColor=white)](https://t.me/WahyuDevWeb)
[![GitHub](https://img.shields.io/badge/GitHub-@WahyuDevWeb-0A0A0A?style=flat-square&logo=github&logoColor=white)](https://github.com/WahyuDevWeb)
[![YouTube](https://img.shields.io/badge/YouTube-@wahyudevweb-D61F26?style=flat-square&logo=youtube&logoColor=white)](https://youtube.com/@wahyudevweb)
[![TikTok](https://img.shields.io/badge/TikTok-@wahyudevweb-0A0A0A?style=flat-square&logo=tiktok&logoColor=white)](https://www.tiktok.com/@wahyudevweb)
[![Email](https://img.shields.io/badge/Email-wahyuramadhandev@gmail.com-0A0A0A?style=flat-square&logo=gmail&logoColor=white)](mailto:wahyuramadhandev@gmail.com)

[Gabung Saluran WhatsApp Resmi](https://whatsapp.com/channel/0029VbAJ93DBA1f2iYxqQ42c)

<sub>&copy; 2026 Wahyu Ramadhan &middot; Vortex Motion</sub>

</div>

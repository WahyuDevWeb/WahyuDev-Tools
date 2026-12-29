<div align="center">

# WAHYUDEV TOOLS

**Koleksi 96 Tools Web Siap Pakai di Browser dalam Tema Manga Jepang Penuh — Generator, Downloader, Stalker, AI Chat, Al-Quran Audio, Jadwal Sholat, Doa Harian, Komiku Reader, Hiburan, & Utilitas Harian.**

[![React 19](https://img.shields.io/badge/React-19-0A0A0A?style=flat-square&logo=react&logoColor=white)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-0A0A0A?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Express](https://img.shields.io/badge/Express-Server-0A0A0A?style=flat-square&logo=express&logoColor=white)](https://expressjs.com)
[![NexaDev API](https://img.shields.io/badge/NexaDev-REST_API-D61F26?style=flat-square)](https://api.nexadev.my.id)
[![Cloudflare D1](https://img.shields.io/badge/Cloudflare_D1-SQLite_Database-0A0A0A?style=flat-square&logo=cloudflare&logoColor=white)](https://developers.cloudflare.com/d1/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-0A0A0A?style=flat-square&logo=tailwindcss&logoColor=white)](https://tailwindcss.com)
[![Firebase Auth](https://img.shields.io/badge/Firebase-Auth-0A0A0A?style=flat-square&logo=firebase&logoColor=white)](https://firebase.google.com)
[![PWA Ready](https://img.shields.io/badge/PWA-Auto_Update-D61F26?style=flat-square&logo=pwa&logoColor=white)](https://web.dev/progressive-web-apps/)

<br />

**96 Tools Aktif · 8 Chapter** &nbsp;&middot;&nbsp; **Langsung di Browser** &nbsp;&middot;&nbsp; **Proxy API Aman (`/api/nexa`)** &nbsp;&middot;&nbsp; **OTP Gmail SMTP Gratis** &nbsp;&middot;&nbsp; **PWA Auto-Update**

[Koleksi Tools](#koleksi-73-tools--8-chapter) &nbsp;&middot;&nbsp; [Sistem VIP](#paket-vip-mingguan--auto-hapus) &nbsp;&middot;&nbsp; [Panduan `.env`](#panduan-environment-variables) &nbsp;&middot;&nbsp; [Arsitektur](#arsitektur-sistem) &nbsp;&middot;&nbsp; [API Backend](#referensi-api-backend) &nbsp;&middot;&nbsp; [Lokal](#menjalankan-secara-lokal) &nbsp;&middot;&nbsp; [Deploy Vercel](#deploy-ke-github--vercel)

</div>

---

## Tentang WahyuDev Tools

**WahyuDev Tools** adalah aplikasi web all-in-one bertema **komik Manga Jepang penuh** yang menghadirkan **96 tools siap pakai langsung dari browser**. Seluruh permintaan ke REST API **`https://api.nexadev.my.id`** disalurkan melalui **server-side proxy `/api/nexa`** sehingga kunci API (`NEXA_API_KEY`) tetap aman di server.

Dilengkapi sistem **login & auto-login**, **verifikasi OTP 6 digit via Gmail SMTP**, **Google Sign-In**, **Channel Gate**, **Live Chat + AI Auto-Reply**, **notifikasi global/personal**, **Panel Admin**, **manajemen VIP 7 hari otomatis**, serta **PWA installable dengan auto-update**. Dibangun dan dirawat oleh **Wahyu Ramadhan** ([@WahyuDevWeb](https://t.me/WahyuDevWeb)).

---

## Koleksi 73 Tools · 8 Chapter

| Chapter | Jumlah | Contoh Fitur Utama |
| :--- | :---: | :--- |
| **Generator** | `19` | Brat / Stiker Teks, Fake FF & ML Lobby, iPhone Quote, QR Code, dan generator media kreatif |
| **Info & Utilitas** | `14` | Bypass Link*, informasi umum, dan utilitas web praktis |
| **Downloader** | `12` | Unduh konten publik TikTok, Instagram, YouTube, Spotify, MediaFire, dan lainnya |
| **Stalker** | `11` | Cek profil Free Fire, Roblox, Mobile Legends*, Instagram, TikTok, dan GitHub |
| **AI Chat** | `7` | ChatGPT Pro, DeepSeek, GPT-4, Suno AI Music*, Text-to-Music*, dan layanan AI lainnya |
| **Hiburan** | `6` | Konten hiburan acak dan utilitas santai |
| **Islami** | `3` | **Al-Quran Audio (114 Surah)**, **Jadwal Sholat**, dan **50 Doa Harian** |
| **Komik** | `1` | **Komiku Reader** — cari & baca chapter manga/manhwa/manhua langsung di browser |

> \* Beberapa endpoint bertanda kunci memerlukan `NEXA_API_KEY` yang diambil dari [`https://api.nexadev.my.id/home/dashboard.php`](https://api.nexadev.my.id/home/dashboard.php) dan dipasang di environment variable server (bukan di frontend). Endpoint publik tetap langsung berjalan tanpa API key.

---

## Fitur Utama Sistem

| Modul | Ringkasan |
| :--- | :--- |
| **Tema Manga Jepang Penuh** | Panel tinta `#0A0A0A`, bayangan tegas, screentone klasik (`VideoBackground` statis per-resize), aksen crimson `#D61F26`, tipografi `Dela Gothic One` + `Amiri` untuk teks Arab. |
| **Proxy REST API Aman** | Endpoint `/api/nexa` menggunakan strict allowlist path (`NEXA_ALLOWED_PATHS` & `NEXA_KEYED_PATHS`), verifikasi origin, streaming media biner aman (`nosniff`, `no-store`), dan **Auto-Inject API Key** dari sesi Auto-Login NexaDev (`login.php` → `dashboard.php`) atau `NEXA_API_KEY`. |
| **Tools Tersimpan** | Bookmark tools favorit per akun untuk akses cepat dari menu **Tersimpan**. |
| **Auth, Auto-Login & OTP** | Pendaftaran wajib `@gmail.com` asli + **OTP 6 digit Gmail SMTP**, **Google Sign-In (Firebase)**, auto-login sesi tersimpan, dan hapus akun permanen. |
| **PWA Installable & Auto-Update** | Build produksi otomatis menghasilkan `sw.js` dan `site.webmanifest` (`vite-plugin-pwa`, `registerType: 'autoUpdate'`), *maskable icon*, indikator offline, serta **Pull-to-Refresh**. *(Catatan: `devOptions.enabled` dimatikan agar tidak bentrok dengan lingkungan HMR non-aktif.)* |
| **Live Chat & AI Auto-Reply** | Chat 24 jam ke Admin dengan balasan otomatis AI khusus panduan **WahyuDev Tools** (`server/aiReply.ts`) ketika Admin offline. |
| **Panel Admin Terpadu** | Toggle status Admin Online & AI Auto-Reply, pantau jumlah user & 96 tools aktif, verifikasi order VIP, kelola status VIP/password/hapus user, broadcast notifikasi, **Auto-Login & Monitor Limit Real-Time NexaDev (`login.php` → `dashboard.php`)** terenkripsi `AES-256-GCM`, serta **Scanner Update Manual (`Chek Update` & `Salin Update`)** untuk `https://api.nexadev.my.id`. |

---

## Standar Desain Permanen: Anti-AI Slop & Tema Manga

Seluruh pengembangan dan pembaruan UI pada proyek ini **selalu** mengikuti standar berikut tanpa perlu diminta ulang:

- **Tema Manga Jepang Penuh (Terang & Gelap):** Washi paper `#FAF8F3` / tinta `#0A0A0A` / crimson `#D61F26` (Terang) dan obsidian ink nyaman di mata `#0B0D10` / panel `#12151B` / kertas lembut `#E6E9EF` / garis slate `#2E3646` / crimson `#E5484D` (Gelap, tanpa silau OLED maupun abu-abu kusam), tanpa trik `!important` inversion dan tanpa warna pastel/ungu klise AI.
- **Anti-AI Slop Ketat:** Tanpa garis tepi kiri tebal (`border-l-4`/`border-l-2`), tanpa titik berkedip dekoratif (`animate-pulse`), tanpa tumpukan badge/pill statis (gunakan teks rapi berpemisah `·`), tanpa ikon klise `Sparkles`, tanpa prefix komentar mekanis (`//`, `>_`), tanpa skor/telemetri palsu, dan selalu gunakan `tabular-nums` pada angka metrik.
- **Header & Kontrol Konsisten:** Logo `WAHYUDEV TOOLS` proporsional, seluruh tombol ikon header berukuran sama dan berjarak lega, serta fitur pemindaian update NexaDev berjalan manual (hanya saat diklik).

---

## Paket VIP Mingguan & Auto-Hapus

| Nama Paket | Durasi | Harga | Cakupan Akses |
| :--- | :---: | :---: | :--- |
| **VIP Paket A (Tools & Media)** | `7 Hari Aktif` | **Rp 10.850** | Akses prioritas tools Generator & Media WahyuDev Tools |
| **VIP Paket B (Pro & API)** | `7 Hari Aktif` | **Rp 15.850** | Akses prioritas tools Downloader, Stalker & AI Chat |
| **VIP Full Combo WahyuDev Tools** | `7 Hari Aktif` | **Rp 20.850** | Membuka penuh VIP Paket A + VIP Paket B untuk seluruh **73 tools** |

- **Pembayaran:** Transfer manual **SeaBank** (`901590547224` a.n. `Wahyu Ramadhan`) dengan unggah bukti transfer & konfirmasi via Live Chat / Telegram. Fitur **QRIS Otomatis** berstatus *Maintenance*.
- **Auto-Hapus VIP:** Saat masa aktif 7 hari habis, status VIP otomatis dibersihkan kembali ke paket Gratis tanpa menghapus akun atau data utama user.

---

## Panduan Environment Variables

Salin `.env.example` menjadi `.env` (untuk lokal) atau masukkan di **Vercel → Settings → Environment Variables** (centang *Production, Preview, Development*, lalu **Redeploy**).

> **Keamanan:** JANGAN PERNAH menyimpan secret, password, atau API key asli di `.env.example` maupun repository GitHub!

| Variabel | Wajib | Fungsi & Sumber |
| :--- | :---: | :--- |
| `SESSION_SECRET` | **Ya** | Kunci acak 32+ karakter ([generate-secret.vercel.app/32](https://generate-secret.vercel.app/32)) untuk cookie sesi & hash OTP. |
| `ADMIN_EMAIL` | **Ya** | Alamat Gmail pemilik website (akses penuh Panel Admin & VIP Owner). |
| `ADMIN_PASSWORD` | **Ya** | Password login khusus Admin (minimal 6 karakter). |
| `CLOUDFLARE_ACCOUNT_ID` | **Ya** | Account ID dari **[dash.cloudflare.com](https://dash.cloudflare.com)** → Workers & Pages → D1. |
| `CLOUDFLARE_D1_DATABASE_ID` | **Ya** | Database ID dari database Cloudflare D1 Anda. |
| `CLOUDFLARE_API_TOKEN` | **Ya** | Custom Token izin **Account \| D1 \| Edit** dari **[dash.cloudflare.com/profile/api-tokens](https://dash.cloudflare.com/profile/api-tokens)**. |
| `GMAIL_APP_PASSWORD` | **Ya** | Sandi Aplikasi Google 16 karakter dari **[myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)** untuk kirim OTP 6 digit. |
| `GMAIL_USER` | Opsional | Email pengirim OTP (default otomatis memakai `ADMIN_EMAIL`). |
| `FIREBASE_API_KEY` | **Ya** | `apiKey` dari Firebase Console → Project settings → Web App Config. |
| `FIREBASE_AUTH_DOMAIN` | **Ya** | `authDomain` dari Firebase Console. |
| `FIREBASE_PROJECT_ID` | **Ya** | `projectId` dari Firebase Console. |
| `FIREBASE_STORAGE_BUCKET` | **Ya** | `storageBucket` dari Firebase Console. |
| `FIREBASE_MESSAGING_SENDER_ID` | **Ya** | `messagingSenderId` dari Firebase Console. |
| `FIREBASE_APP_ID` | **Ya** | `appId` dari Firebase Console. |
| `NEXA_API_KEY` | Opsional | API key dari **[api.nexadev.my.id/home/dashboard.php](https://api.nexadev.my.id/home/dashboard.php)** untuk membuka endpoint berkunci via `/api/nexa`. |
| `SQL_HOST`, `SQL_PORT`, `SQL_DB_NAME`, `SQL_USER`, `SQL_PASSWORD` | Opsional | Fallback PostgreSQL bila tidak memakai Cloudflare D1. |

> **Catatan Firebase Console:** Aktifkan **Authentication → Sign-in method → Google**, lalu tambahkan domain Vercel Anda (misal `wahyudev-tools.vercel.app`) di **Authentication → Settings → Authorized domains**.

---

## Arsitektur Sistem

```text
+-------------------------------------------------------------------+
|              Browser Client (React 19 · Vite · PWA)               |
|  Beranda | 73 Tools (8 Chapter) | Tersimpan | VIP | Tentang       |
|  AuthGate | ChannelGate | Live Chat | Notifikasi | Panel Admin    |
+-------------------------------+-----------------------------------+
                                | HTTPS / HttpOnly Cookie / Bearer
                                v
+-------------------------------------------------------------------+
|                 Express Backend (server/app.ts)                   |
|  • Vercel Entry (api/index.ts)     • Proxy /api/nexa (Allowlist)  |
|  • Auth, Auto-Login & Gmail OTP    • AI Auto-Reply (aiReply.ts)   |
|  • VIP 7 Hari + Auto-Expiry        • Live Chat & Admin Controls   |
+-----------+---------------------------+---------------------------+
            |                           |
            v                           v
+-------------------------+ +-------------------------+ +-----------+
| Cloudflare D1 / Postgres| |     Firebase Auth       | |  NexaDev  |
| • users • chat_messages | |  (Google Sign-In Verif) | | REST API  |
| • notifications         | |                         | |  (Proxy)  |
| • app_settings          | |                         | |           |
+-------------------------+ +-------------------------+ +-----------+
```

---

## Referensi API Backend

### NexaDev REST API Proxy
| Method & Path | Akses | Deskripsi |
| :--- | :---: | :--- |
| `GET /api/nexa/health` | Publik | Cek koneksi upstream `https://api.nexadev.my.id` dan status `apiKeyConfigured` |
| `GET /api/nexa?path=...` | Publik | Proxy terfilter (`NEXA_ALLOWED_PATHS`) ke NexaDev REST API; otomatis menyisipkan `NEXA_API_KEY` di server untuk endpoint berkunci |

### Autentikasi, Akun & Presensi
| Method & Path | Akses | Deskripsi |
| :--- | :---: | :--- |
| `GET /api/auth/status` | Publik | Cek status DB, provider OTP, Firebase Auth, & konfigurasi Admin |
| `POST /api/auth/send-otp` | Publik | Kirim OTP 6 digit ke `@gmail.com` asli |
| `POST /api/auth/verify-otp` | Publik | Verifikasi OTP, buat akun (`scrypt`), & terbitkan sesi |
| `POST /api/auth/register` | Publik | Daftar akun baru `@gmail.com` |
| `POST /api/auth/login` | Publik | Login email + password + hitung status VIP |
| `POST /api/auth/google` | Publik | Verifikasi token Google Firebase & sinkron status VIP |
| `POST /api/auth/admin-claim` | Satu Kali | Aktivasi password Admin pertama kali bila belum diset |
| `GET /api/auth/me` | Wajib | Profil akun aktif, status VIP, & auto-bersih VIP kedaluwarsa |
| `POST /api/auth/logout` | Sesi | Keluar sesi tanpa menghapus data akun |
| `DELETE /api/auth/account` | Wajib | Hapus akun pribadi permanen (`confirm: "HAPUS"`) |
| `POST /api/presence/heartbeat` | Wajib | Sinkron jumlah pengguna online (**User + Admin**) |

### VIP, Live Chat, Notifikasi & Panel Admin
| Method & Path | Akses | Deskripsi |
| :--- | :---: | :--- |
| `GET /api/topup/orders` | Wajib | Riwayat pesanan Upgrade VIP |
| `POST /api/topup/orders` | Wajib | Kirim konfirmasi transfer SeaBank + bukti foto |
| `POST /api/admin/topup/:id/approve` | **Admin** | Setujui order & aktifkan VIP 7 hari |
| `POST /api/admin/topup/:id/reject` | **Admin** | Tolak order VIP |
| `POST /api/admin/users/vip` | **Admin** | Ubah paket VIP user secara langsung |
| `GET /api/admin/overview` | **Admin** | Statistik online, status DB, & manajemen user |
| `DELETE /api/admin/users/:email` | **Admin** | Hapus akun user non-admin permanen |
| `GET/POST /api/chat/messages` | Wajib | Riwayat & kirim pesan Live Chat (+ AI Auto-Reply) |
| `GET /api/chat/threads` | **Admin** | Daftar thread chat user |
| `POST /api/admin/live-status` | **Admin** | Toggle status Admin Online & AI Auto-Reply |
| `GET /api/notifications` | Wajib | Daftar notifikasi & unread counter |
| `POST /api/notifications/read` | Wajib | Tandai notifikasi dibaca |
| `POST /api/admin/users/notify` | **Admin** | Kirim notifikasi personal atau broadcast (`"all"`) |
| `DELETE /api/admin/notifications` | **Admin** | Hapus semua notifikasi global |
| `GET/POST /api/admin/nexa-updates/check` | **Admin** | Pindai real-time perubahan endpoint, parameter, API key, kategori, & skrip dari `https://api.nexadev.my.id` (tombol **Chek Update** & **Salin Update** otomatis bila ada update) |
| `POST /api/admin/nexa-updates/acknowledge` | **Admin** | Simpan snapshot `https://api.nexadev.my.id` terbaru sebagai baseline yang sudah tersinkron |
| `GET /api/admin/nexa-account/status` | **Admin** | Ambil status sesi Auto-Login & detail real-time (limit, API key masked, paket, total req) dari `dashboard.php` |
| `POST /api/admin/nexa-account/config` | **Admin** | Simpan Username, Password & Cookie/Cache Login terenkripsi (`AES-256-GCM`), langsung login ke `login.php` lalu sinkron `dashboard.php` |
| `POST /api/admin/nexa-account/sync` | **Admin** | Sinkronisasi real-time `dashboard.php` atau paksa login ulang via `login.php` (`forceLogin: true`) |
| `POST /api/admin/nexa-account/reveal-key` | **Admin** | Tampilkan / salin API Key aktif hasil ekstraksi dashboard NexaDev secara aman khusus Admin |
| `DELETE /api/admin/nexa-account/config` | **Admin** | Hapus kredensial & cookie sesi Auto-Login NexaDev tersimpan |

---

## Menjalankan Secara Lokal

```bash
# 1. Clone repository
git clone https://github.com/WahyuDevWeb/WahyuDev-Tools.git
cd WahyuDev-Tools

# 2. Pasang dependensi
npm install

# 3. Salin template environment variables lalu isi nilainya
cp .env.example .env

# 4. Jalankan server development (port 3000)
npm run dev

# 5. Verifikasi TypeScript & build produksi
npm run lint
npm run build
npm start
```

---

## Deploy ke GitHub & Vercel

1. Push kode terbaru ke branch `main` repository **`WahyuDevWeb/WahyuDev-Tools`**.
2. Import repository di **[vercel.com](https://vercel.com)** dengan Framework Preset **Vite** (`api/index.ts` otomatis menangani seluruh rute `/api/*`).
3. Tambahkan Environment Variables dari tabel di atas pada **Vercel → Settings → Environment Variables** (termasuk `NEXA_API_KEY` jika ingin membuka endpoint berkunci), lalu klik **Save** dan **Redeploy**.
4. Pastikan domain Vercel Anda (`wahyudev-tools.vercel.app`) sudah terdaftar di **Firebase Console → Authentication → Settings → Authorized domains**.
5. Verifikasi live status di:
   - `https://<domain-vercel-kamu>/api/auth/status`
   - `https://<domain-vercel-kamu>/api/nexa/health`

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

<sub>&copy; 2026 Wahyu Ramadhan &middot; WahyuDev Tools</sub>

</div>

/**
 * Zero-API-Key rule-based AI Auto-Reply engine for WahyuDev Tools.
 * Strictly answers ONLY questions about WahyuDev Tools (64+ web tools:
 * Generator, Downloader, Stalker, AI Chat, Islami / Al-Quran Audio,
 * Jadwal Sholat, Doa Harian, Komiku Reader, Hiburan & Info, saved tools,
 * Upgrade VIP, and account/OTP/Google/PWA/update flows), refuses personal or
 * private queries, and points users to menu Tentang -> Telegram @WahyuDevWeb
 * (24 Jam) for direct Admin support.
 */

const TELEGRAM_TIP =
  '\n\nUntuk fast respon langsung dari Admin (Online 24 Jam), silakan masuk ke menu **Tentang** lalu hubungi **Telegram @WahyuDevWeb**.';

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function generateWebsiteAiReply(userMessage: string, adminOnline: boolean): string {
  const q = normalizeText(userMessage);

  // 1. Refuse personal / private / secret questions
  const personalPatterns = [
    /\b(umur|usia|ultah|ulang tahun|tanggal lahir|kapan lahir)\b/,
    /\b(alamat|rumah|tinggal di mana|tinggal dimana|kota mana|lokasi rumah|kampung)\b/,
    /\b(pacar|menikah|jomblo|istri|suami|keluarga|orang tua|ortu|sekolah dimana|kampus)\b/,
    /\b(nomor hp|no hp|no wa pribadi|nomor pribadi|telepon pribadi|gaji|penghasilan|harta|nik|ktp)\b/,
    /\b(password admin|sandi admin|token github|secret|env|api key admin|key asli)\b/,
  ];
  if (personalPatterns.some((re) => re.test(q))) {
    return (
      'Maaf ya, saya AI asisten khusus panduan **WahyuDev Tools** dan tidak dapat menjawab informasi pribadi pemilik website maupun kredensial rahasia server.\n\n' +
      'Silakan tanyakan seputar cara pakai **Generator, Downloader, Stalker, AI Chat, Al-Quran Audio, Jadwal Sholat, Komiku Reader**, **Upgrade VIP**, atau **akun**.' +
      TELEGRAM_TIP
    );
  }

  // 2. Downloader tools
  if (/\b(download|downloader|unduh|tiktok|instagram|ig|youtube|yt|youtu|shorts|spotify|mediafire|link|tautan|url|mp3|mp4)\b/.test(q)) {
    return (
      '**Cara Menggunakan Tools Downloader di WahyuDev Tools:**\n' +
      '1. Buka menu **Tools** lalu pilih kategori **Downloader**.\n' +
      '2. Pilih layanan (**TikTok**, **Instagram**, **YouTube**, **Spotify**, atau **MediaFire**).\n' +
      '3. Tempel tautan publik berformat lengkap (`https://...`) ke kolom input.\n' +
      '4. Tekan tombol **Jalankan** lalu simpan hasil langsung dari browser tanpa bot WA!' +
      TELEGRAM_TIP
    );
  }

  // 3. Islami tools (Al-Quran Audio, Jadwal Sholat, Doa Harian)
  if (/\b(quran|al quran|alquran|surah|surat|sholat|salat|adzan|azan|jadwal|doa|islami|islam|arab|audio)\b/.test(q)) {
    return (
      '**Fitur Islami di WahyuDev Tools:**\n' +
      '• **Al-Quran Audio**: Dengarkan bacaan lengkap **114 Surah** beserta terjemahan langsung di browser.\n' +
      '• **Jadwal Sholat**: Cek jadwal sholat harian otomatis sesuai kota.\n' +
      '• **Doa Harian**: Kumpulan **50 doa harian** lengkap dengan teks Arab, latin, dan artinya.\n' +
      'Semuanya ada di menu **Tools → Islami**.' +
      TELEGRAM_TIP
    );
  }

  // 4. Komiku Reader
  if (/\b(komik|komiku|manga|manhwa|manhua|baca|chapter|reader)\b/.test(q)) {
    return (
      '**Cara Menggunakan Komiku Reader:**\n' +
      '1. Buka menu **Tools → Komiku Reader**.\n' +
      '2. Cari judul komik favorit atau pilih daftar rekomendasi terbaru.\n' +
      '3. Pilih chapter dan baca langsung dengan nyaman di ponsel maupun desktop.' +
      TELEGRAM_TIP
    );
  }

  // 5. Generator & Stalker & AI Chat
  if (/\b(generator|brat|fake|ff|ml|roblox|github|stalk|stalker|quote|qr|qrcode|ai|chatgpt|deepseek|gpt|hiburan|info|utilitas|tools|tool|cara pakai|pakai)\b/.test(q)) {
    return (
      '**Panduan Menggunakan WahyuDev Tools (64+ Tools Web Tanpa Bot WA):**\n' +
      '1. Buka menu **Tools** untuk menjelajahi **8 chapter**: **Generator** (Brat, Fake FF/ML, iPhone Quote, QR Code), **Downloader**, **Stalker** (FF, Roblox, ML, IG, TikTok, GitHub), **AI Chat** (ChatGPT Pro, DeepSeek, GPT-4), **Islami**, **Komiku Reader**, **Hiburan**, dan **Info & Utilitas**.\n' +
      '2. Klik tools yang ingin dipakai, isi kolom input sesuai panduan.\n' +
      '3. Tekan **Jalankan** — hasil langsung tampil dan bisa disimpan tanpa perlu memasang bot WhatsApp!' +
      TELEGRAM_TIP
    );
  }

  // 6. VIP / Upgrade / SeaBank / Payment
  if (/\b(vip|upgrade|paket|harga|bayar|seabank|qris|transfer|langganan|combo|premium)\b/.test(q)) {
    return (
      '**Panduan Upgrade VIP WahyuDev Tools:**\n' +
      '1. Buka menu **VIP** di navigasi.\n' +
      '2. Pilih paket: **VIP Paket A (Tools & Media)**, **VIP Paket B (Pro & API)**, atau **VIP Full Combo** (masa aktif 7 hari, otomatis terhapus saat masa habis).\n' +
      '3. Lakukan transfer manual **SeaBank** lalu unggah foto bukti transaksi di formulir konfirmasi atau kirim via **Live Chat** / **Telegram**.\n' +
      '4. Admin akan memverifikasi dan mengaktifkan status VIP akun Anda.' +
      TELEGRAM_TIP
    );
  }

  // 7. Saved / Favorites
  if (/\b(favorit|tersimpan|simpan|bookmark|koleksi)\b/.test(q)) {
    return (
      '**Fitur Tools Tersimpan:**\n' +
      'Klik ikon **simpan/favorit** pada kartu tools mana pun agar tersimpan. Semua tools favorit Anda bisa dibuka cepat dari menu **Tersimpan**.' +
      TELEGRAM_TIP
    );
  }

  // 8. Error / Bug / API key notice
  if (/\b(error|eror|gagal|rusak|lemot|lambat|macet|bug|tidak bisa|gak bisa|ga bisa|kendala|masalah|401|apikey|api key)\b/.test(q)) {
    return (
      '**Tips Jika Terjadi Kendala Saat Menjalankan Tools:**\n' +
      '• Pastikan koneksi internet stabil dan gunakan browser terbaru (**Chrome / Edge / Safari**).\n' +
      '• Untuk tools Downloader, pastikan tautan diawali `https://` dan konten bersifat publik.\n' +
      '• Beberapa endpoint tertentu memerlukan **NEXA_API_KEY** yang dikonfigurasi Admin pada server.\n' +
      '• Bila kendala berlanjut, kirim tangkapan layar melalui **Live Chat** atau **Telegram @WahyuDevWeb**.' +
      TELEGRAM_TIP
    );
  }

  // 9. Account / Login / Register / OTP / PWA / Auto-update / Delete account
  if (/\b(daftar|register|login|masuk|logout|keluar|hapus akun|reset password|lupa password|otp|google|akun|apk|install|instal|update|pwa|auto)\b/.test(q)) {
    return (
      '**Bantuan Akun, Login & Update Aplikasi WahyuDev Tools:**\n' +
      '• **Daftar / Masuk**: Wajib verifikasi **OTP Email** atau bisa memakai **Lanjutkan dengan Google**.\n' +
      '• **Auto-Login & Ganti Password**: Sesi login tetap aktif otomatis dan password baru langsung tersimpan aman di database.\n' +
      '• **Instal & Auto-Update (APK/PWA)**: Buka menu titik tiga (`⋮`) di kanan atas → **Instal Aplikasi**. Aplikasi selalu otomatis mengikuti pembaruan terbaru dari web.\n' +
      '• **Hapus Akun Permanen**: Tersedia di menu `⋮` → **Hapus Akun Permanen**.' +
      TELEGRAM_TIP
    );
  }

  // 10. Greeting or general question
  if (/\b(halo|hai|hi|hello|p|assalamualaikum|selamat|pagi|siang|sore|malam|admin|min|bang|kak|tanya|bantuan|help|info)\b/.test(q)) {
    const statusLine = adminOnline
      ? 'Saat ini status Admin: **ONLINE 24 JAM** — pesan Anda juga sudah masuk ke inbox Admin.'
      : 'Saat ini Admin sedang **OFFLINE**, jadi saya (AI Auto-Reply WahyuDev Tools) membantu menjawab terlebih dahulu.';
    return (
      `Halo! ${statusLine}\n\n` +
      'Saya bisa membantu seputar **WahyuDev Tools** (64+ tools web tanpa bot WA):\n' +
      '• **Generator**, **Downloader**, **Stalker**, & **AI Chat**\n' +
      '• **Al-Quran Audio (114 Surah)**, **Jadwal Sholat**, & **50 Doa Harian**\n' +
      '• **Komiku Reader**, **Hiburan**, & **Info & Utilitas**\n' +
      '• **Akun, Auto-Login, PWA Auto-Update** & **Upgrade VIP**' +
      TELEGRAM_TIP
    );
  }

  // 11. Fallback for unrelated / unknown questions
  const statusNote = adminOnline
    ? 'Pesan Anda sudah diteruskan ke Admin (status **ONLINE 24 JAM**).'
    : 'Pesan Anda sudah dicatat di inbox Admin dan akan dibaca begitu Admin online.';
  return (
    `Terima kasih atas pesannya! ${statusNote}\n\n` +
    'Sebagai **AI Auto-Reply WahyuDev Tools**, saya menjawab pertanyaan seputar koleksi 64+ tools web (Generator, Downloader, Stalker, AI Chat, Al-Quran Audio, Jadwal Sholat, Doa, Komiku), Upgrade VIP, serta akun.' +
    TELEGRAM_TIP
  );
}

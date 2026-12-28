/**
 * Zero-API-Key rule-based AI Auto-Reply engine for WahyuDev Tools.
 * Strictly answers ONLY questions about WahyuDev Tools (CapCut templates,
 * Alight Motion presets, TikTok/YouTube link paste, photo replacement, MP4 export,
 * account/OTP/Google login), refuses personal/private queries, and points users
 * to menu Tentang -> Telegram @WahyuDevWeb (24 Jam) for direct Admin support.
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
      'Silakan tanyakan seputar cara pakai **template CapCut**, **preset Alight Motion**, **tempel link TikTok/YouTube**, **ekspor video MP4**, atau **Upgrade VIP**.' +
      TELEGRAM_TIP
    );
  }

  // 2. Paste link TikTok / YouTube / CapCut / Alight Motion
  if (/\b(link|tautan|tempel|paste|tiktok|youtube|yt|youtu|shorts|url|salin link)\b/.test(q)) {
    return (
      '**Cara Pakai Link TikTok, YouTube, CapCut & Alight Motion:**\n' +
      '1. Salin tautan video dari **TikTok**, **YouTube / Shorts**, **CapCut**, atau **Alight Motion**.\n' +
      '2. Tempel di kotak **Tempel Link Video Viral** di halaman **Beranda** atau menu **Studio Link**.\n' +
      '3. Sistem otomatis mendeteksi judul, thumbnail, dan gaya preset yang paling cocok.\n' +
      '4. Klik **Pakai Preset Ini** → ganti dengan fotomu → simpan langsung menjadi **MP4**!' +
      TELEGRAM_TIP
    );
  }

  // 3. MP4 Export / Render / Download / Audio / Watermark / VIP
  if (/\b(mp4|export|ekspor|render|simpan|download|unduh|hasil|kualitas|540|720|1080|1440|qhd|fhd|hd|sd|30fps|45fps|60fps|90fps|120fps|fps|vip|upgrade|seabank|transfer|lagu|musik|audio|mp3|watermark)\b/.test(q)) {
    return (
      '**Panduan Ekspor Video MP4 & Upgrade VIP:**\n' +
      '1. Di dalam **Editor Studio**, buka tab **3. Simpan MP4**.\n' +
      '2. Pilih resolusi: **540p (SD)** gratis untuk semua pengguna, atau **720p (HD)**, **1080p (FHD)**, dan **1440p (QHD)** khusus member **VIP**.\n' +
      '3. Pilih FPS **30 / 45 / 60 / 90 / 120 fps** — sistem otomatis menyesuaikan perangkat HP agar tidak gagal atau error.\n' +
      '4. Untuk **Upgrade VIP**, buka menu **VIP** → pilih paket → transfer manual **SeaBank** → kirim bukti via **Live Chat** atau **Telegram**!' +
      TELEGRAM_TIP
    );
  }

  // 4. CapCut / Alight Motion / Template / Preset / Foto
  if (/\b(capcut|alight|motion|am|preset|template|jedag|jedug|jj|velocity|phonk|vhs|aesthetic|foto|slot|ganti foto|edit|rasio|9 16)\b/.test(q)) {
    return (
      '**Cara Menggunakan Template CapCut & Preset Alight Motion:**\n' +
      '1. Buka menu **Template**, lalu filter **CapCut**, **Alight Motion**, atau kategori favorit (Jedag Jedug, Velocity, Phonk, Aesthetic, Retro VHS, Couple Story).\n' +
      '2. Klik **Pakai Template** pada kartu yang Anda suka.\n' +
      '3. Di tab **1. Foto**, unggah banyak foto sekaligus (batch) atau ganti satu per satu, atur urutan, zoom, dan geser posisi.\n' +
      '4. Atur rasio (**9:16**, **1:1**, atau **16:9**), efek & teks di tab **2. Efek & Teks**, lalu unduh di tab **3. Simpan MP4**!' +
      TELEGRAM_TIP
    );
  }

  // 5. Saved / Favorites
  if (/\b(favorit|tersimpan|simpan template|bookmark|koleksi)\b/.test(q)) {
    return (
      '**Fitur Template Tersimpan:**\n' +
      'Klik ikon **hati/simpan** pada kartu template mana pun untuk menyimpannya. Semua template favorit Anda bisa diakses cepat di menu **Tersimpan**.' +
      TELEGRAM_TIP
    );
  }

  // 6. Error / Bug / Kendala render
  if (/\b(error|eror|gagal|rusak|lemot|lambat|macet|bug|tidak bisa|gak bisa|ga bisa|kendala|masalah)\b/.test(q)) {
    return (
      '**Tips Jika Terjadi Kendala Saat Ekspor Video:**\n' +
      '• Gunakan browser terbaru (**Chrome / Edge / Safari**).\n' +
      '• Untuk link TikTok/YouTube, pastikan link berformat lengkap (`https://...`) dan video bersifat publik.' +
      TELEGRAM_TIP
    );
  }

  // 7. Account / Login / Register / OTP / Delete account
  if (/\b(daftar|register|login|masuk|logout|keluar|hapus akun|reset password|lupa password|otp|google|akun|apk|install|instal)\b/.test(q)) {
    return (
      '**Bantuan Akun & Aplikasi WahyuDev Tools:**\n' +
      '• **Daftar / Masuk**: Wajib verifikasi **OTP Email** atau bisa memakai **Lanjutkan dengan Google**.\n' +
      '• **Ganti / Lupa Password**: Password lama otomatis tergantikan dengan password baru yang tersimpan aman di database.\n' +
      '• **Instal Aplikasi (APK/PWA)**: Buka menu titik tiga (`⋮`) di kanan atas → **Instal Aplikasi (APK)** agar selalu otomatis ikut update dari web.\n' +
      '• **Hapus Akun Permanen**: Tersedia di menu `⋮` → **Hapus Akun Permanen** (seluruh data terhapus bersih tanpa sisa).' +
      TELEGRAM_TIP
    );
  }

  // 8. Greeting or general question
  if (/\b(halo|hai|hi|hello|p|assalamualaikum|selamat|pagi|siang|sore|malam|admin|min|bang|kak|tanya|bantuan|help|info)\b/.test(q)) {
    const statusLine = adminOnline
      ? 'Saat ini status Admin: **ONLINE 24 JAM** — pesan Anda juga sudah masuk ke inbox Admin.'
      : 'Saat ini Admin sedang **OFFLINE**, jadi saya (AI Auto-Reply WahyuDev Tools) membantu menjawab terlebih dahulu.';
    return (
      `Halo! ${statusLine}\n\n` +
      'Saya bisa membantu seputar **WahyuDev Tools**:\n' +
      '• Pilih **template CapCut** & **preset Alight Motion** dari Creator pilihan\n' +
      '• **Tempel link TikTok / YouTube** jadi preset siap pakai\n' +
      '• Cara ganti foto, filter, teks, & **musik MP3 sendiri**\n' +
      '• Cara ekspor MP4 **540p–1440p (30–120fps)** & **Upgrade VIP**' +
      TELEGRAM_TIP
    );
  }

  // 9. Fallback for unrelated / unknown questions
  const statusNote = adminOnline
    ? 'Pesan Anda sudah diteruskan ke Admin (status **ONLINE 24 JAM**).'
    : 'Pesan Anda sudah dicatat di inbox Admin dan akan dibaca begitu Admin online.';
  return (
    `Terima kasih atas pesannya! ${statusNote}\n\n` +
    'Sebagai **AI Auto-Reply WahyuDev Tools**, saya menjawab pertanyaan seputar template CapCut, preset Alight Motion, tempel link TikTok/YouTube, ekspor MP4, Upgrade VIP, dan akun.' +
    TELEGRAM_TIP
  );
}

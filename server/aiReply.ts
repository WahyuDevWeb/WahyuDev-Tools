/**
 * Live AI Auto-Reply & Assistant Engine for WahyuDev Tools.
 * Prioritizes free unlimited DeepSeek API (no API key required), with seamless
 * multi-provider AI failover (Pollinations OpenAI-compatible AI + Nexa GPT4/ChatGPTPro)
 * and instant local knowledge fallback so the Admin Offline/Online bot never fails.
 */

const TELEGRAM_TIP =
  '\n\nUntuk respon langsung dari Pemilik / Admin, buka menu Tentang atau hubungi Telegram @WahyuDevWeb.';

function normalizeText(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const PERSONAL_SECRET_PATTERNS = [
  /\b(umur|usia|ultah|ulang tahun|tanggal lahir|kapan lahir)\b/,
  /\b(alamat|rumah|tinggal di mana|tinggal dimana|kota mana|lokasi rumah|kampung)\b/,
  /\b(pacar|menikah|jomblo|istri|suami|keluarga|orang tua|ortu|sekolah dimana|kampus)\b/,
  /\b(nomor hp|no hp|no wa pribadi|nomor pribadi|telepon pribadi|gaji|penghasilan|harta|nik|ktp)\b/,
  /\b(password admin|sandi admin|token github|secret|env|api key admin|key asli)\b/,
];

export function generateWebsiteAiReply(userMessage: string, adminOnline: boolean): string {
  const q = normalizeText(userMessage);

  if (PERSONAL_SECRET_PATTERNS.some((re) => re.test(q))) {
    return (
      'Maaf, sebagai Bot AI resmi WahyuDev Tools, saya tidak dapat memberikan data pribadi pemilik maupun kredensial rahasia server.\n\n' +
      'Silakan tanyakan seputar fitur 55+ tools web (Generator, Downloader, Stalker, Bot WA, Komiku Reader, AI Chat, Al-Quran Audio, Jadwal Sholat), Upgrade VIP, atau kendala akun.' +
      TELEGRAM_TIP
    );
  }

  if (/\b(download|downloader|unduh|tiktok|instagram|ig|youtube|yt|youtu|shorts|spotify|mediafire|link|tautan|url|mp3|mp4|pin|pinterest|capcut|soundcloud|applemusic)\b/.test(q)) {
    return (
      'Cara Menggunakan Tools Downloader di WahyuDev Tools:\n' +
      '1. Buka menu Tools lalu pilih kategori Downloader.\n' +
      '2. Pilih platform (TikTok, Instagram, CapCut, Spotify, Apple Music, SoundCloud, MediaFire, atau Pinterest).\n' +
      '3. Tempel tautan publik berformat lengkap (https://...) ke kolom input lalu tekan Jalankan Tool.' +
      TELEGRAM_TIP
    );
  }

  if (/\b(quran|al quran|alquran|surah|surat|sholat|salat|adzan|azan|jadwal|islami|islam|arab|audio)\b/.test(q)) {
    return (
      'Fitur Islami di WahyuDev Tools:\n' +
      '• Al-Quran Audio: Dengarkan murottal lengkap 114 Surah beserta terjemahan langsung di browser.\n' +
      '• Jadwal Sholat: Cek jadwal sholat harian otomatis sesuai kota/kabupaten di Indonesia.\n' +
      'Buka melalui menu Tools → Islami.' +
      TELEGRAM_TIP
    );
  }

  if (/\b(komik|komiku|manga|manhwa|manhua|baca|chapter|reader)\b/.test(q)) {
    return (
      'Cara Menggunakan Komiku Reader:\n' +
      '1. Buka menu Tools → Komiku Reader.\n' +
      '2. Cari judul komik favorit atau pilih rilisan terbaru.\n' +
      '3. Pilih chapter dan baca langsung dengan nyaman dari browser.' +
      TELEGRAM_TIP
    );
  }

  if (/\b(vip|upgrade|paket|harga|bayar|seabank|qris|transfer|langganan|combo|premium|permanen)\b/.test(q)) {
    return (
      'Panduan Upgrade VIP WahyuDev Tools:\n' +
      '1. Buka menu Akses Vip di navigasi atas.\n' +
      '2. Pilih paket: VIP Paket A (7 Hari) atau Vip Permanen (Rp 20.850, aktif selamanya).\n' +
      '3. Lakukan transfer SeaBank sesuai detail di halaman Akses Vip, lalu unggah foto bukti transaksi lewat formulir konfirmasi atau kirim di Live Chat.\n' +
      '4. Admin akan memverifikasi dan mengaktifkan status VIP akun Anda.' +
      TELEGRAM_TIP
    );
  }

  if (/\b(daftar|register|login|masuk|logout|keluar|hapus akun|reset password|lupa password|otp|google|akun|apk|install|instal|update|pwa|auto)\b/.test(q)) {
    return (
      'Bantuan Akun & Aplikasi WahyuDev Tools:\n' +
      '• Daftar / Masuk: Verifikasi OTP Email atau gunakan Lanjutkan dengan Google.\n' +
      '• Instal Aplikasi (PWA): Buka menu titik tiga (⋮) di pojok kanan atas → Instal Aplikasi.\n' +
      '• Lupa Password: Gunakan fitur Reset via OTP Email pada halaman Masuk Akun.' +
      TELEGRAM_TIP
    );
  }

  const statusLine = adminOnline
    ? 'Status Admin sedang ONLINE — pesan Anda juga masuk langsung ke inbox Admin.'
    : 'Status Admin sedang OFFLINE — Bot DeepSeek WahyuDev aktif otomatis membantu Anda 24 jam.';

  return (
    `Halo! ${statusLine}\n\n` +
    'Saya siap membantu seputar koleksi 55+ tools web WahyuDev Tools (Generator, Downloader, Stalker, Bot Stiker WA, Komiku Reader, AI Chat, Al-Quran Audio, Jadwal Sholat), Upgrade VIP, maupun bantuan akun.' +
    TELEGRAM_TIP
  );
}

export interface ChatTurnForAi {
  senderRole: 'user' | 'admin' | 'ai';
  text?: string;
}

function buildSystemInstruction(adminOnline: boolean, userName?: string): string {
  return [
    'Kamu adalah "Bot DeepSeek WahyuDev", asisten AI resmi untuk website WahyuDev Tools (karya Wahyu Ramadhan / @WahyuDevWeb).',
    `Nama user saat ini: ${userName || 'Pengguna'}. Status Admin saat ini: ${adminOnline ? 'ONLINE (user memilih tanya bot langsung)' : 'OFFLINE (bot membalas otomatis 24 jam)'}.`,
    'Informasi faktual website WahyuDev Tools:',
    '- Memiliki 55+ web tools dalam 11 chapter: Generator (Fake FF/ML, Brat, iPhone Quote, QR Code, Fake Call, Music Card), Downloader (TikTok tanpa watermark, Instagram, CapCut, Spotify, Apple Music, SoundCloud, MediaFire, Pinterest), Stalker (Free Fire, Roblox, Instagram, Clash of Clans), Bot Stiker WA (pairing code + kirim stiker ke WA/Saluran), Komiku Reader (baca manga/manhwa), AI Chat, Tools Media (RemoveBG, Autotrace, Foto Live, Wink, NGL Spam, Konversi HD), Anime (Animasu), Info (Gempa BMKG, DetikNews, Berita FF), Hiburan (Lahelu, Sound Effect, Pap), dan Islami (Al-Quran Audio 114 Surah & Jadwal Sholat Indonesia).',
    '- Upgrade VIP tersedia di menu "Akses Vip": ada paket mingguan VIP Paket A (7 Hari) dan Vip Permanen (Rp 20.850 aktif selamanya) dengan metode pembayaran transfer SeaBank lalu upload bukti transaksi di halaman Akses Vip atau kirim via Live Chat.',
    '- Kontak resmi pemilik: Telegram @WahyuDevWeb.',
    'Aturan ketat:',
    '1. Jawab dalam Bahasa Indonesia yang jelas, ramah, akurat, ringkas (maksimal 3 paragraf pendek), dan tanpa tanda markdown berlebihan.',
    '2. Jangan mengarang metode pembayaran palsu (seperti pulsa/DANA/OVO bila tidak tertera) dan jangan mengarang endpoint/fitur yang tidak ada.',
    '3. Dilarang keras membocorkan password, token, secret, env, API key, atau data pribadi pemilik.',
    '4. Jika user bertanya hal teknis/pemrograman/umum atau cara pakai website, bantu jawab dengan akurat dan cerdas.',
  ].join('\n');
}

function extractNexaAiText(data: unknown): string {
  if (!data || typeof data !== 'object') return '';
  const rec = data as Record<string, unknown>;
  if (rec.status === false || rec.ok === false || rec.success === false) return '';

  const nested = rec.data && typeof rec.data === 'object' ? (rec.data as Record<string, unknown>) : null;
  const candidate =
    (typeof rec.result === 'string' && rec.result) ||
    (typeof rec.reply === 'string' && rec.reply) ||
    (typeof rec.answer === 'string' && rec.answer) ||
    (nested && typeof nested.message === 'string' && nested.message) ||
    (nested && typeof nested.result === 'string' && nested.result) ||
    (nested && typeof nested.response === 'string' && nested.response) ||
    (typeof rec.message === 'string' && rec.message) ||
    '';
  return candidate.trim();
}

function sanitizeBotOutput(raw: string): string {
  return raw
    .replace(/\*\*/g, '')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').trim())
    .replace(/([:.!?])\s*(\d+\.\s)/g, '$1\n$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2200);
}

export async function generateDeepSeekBotReply(opts: {
  userMessage: string;
  userName?: string;
  adminOnline: boolean;
  history?: ChatTurnForAi[];
}): Promise<string> {
  const cleanMsg = String(opts.userMessage || '').trim();
  if (!cleanMsg) {
    return generateWebsiteAiReply('', opts.adminOnline);
  }

  // Hard security/privacy guard before calling any external AI
  const norm = normalizeText(cleanMsg);
  if (PERSONAL_SECRET_PATTERNS.some((re) => re.test(norm))) {
    return generateWebsiteAiReply(cleanMsg, opts.adminOnline);
  }

  const systemPrompt = buildSystemInstruction(opts.adminOnline, opts.userName);
  const recentHistory = (opts.history || [])
    .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
    .slice(-6)
    .map((m) => ({
      role: (m.senderRole === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
      content: String(m.text || '').trim().slice(0, 500),
    }));

  const contextPrompt = [
    systemPrompt,
    recentHistory.length > 0
      ? 'Riwayat singkat:\n' +
        recentHistory.map((h) => `${h.role === 'user' ? 'User' : 'Bot'}: ${h.content}`).join('\n')
      : '',
    `Pertanyaan user (${opts.userName || 'User'}): ${cleanMsg}`,
  ]
    .filter(Boolean)
    .join('\n\n');

  // 1. Primary: Free Unlimited DeepSeek endpoint (api.nexadev.my.id/ai/deepsek)
  try {
    const deepSeekUrl = `https://api.nexadev.my.id/ai/deepsek/?text=${encodeURIComponent(contextPrompt.slice(0, 1800))}`;
    const dsRes = await fetch(deepSeekUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(6500),
      headers: {
        Accept: 'application/json',
        'User-Agent': 'WahyuDevTools-DeepSeekBot/1.0',
      },
    });
    if (dsRes.ok) {
      const dsJson = await dsRes.json().catch(() => null);
      const dsText = extractNexaAiText(dsJson);
      if (dsText.length >= 6) {
        return sanitizeBotOutput(dsText);
      }
    }
  } catch {
    // Seamless failover to live unlimited AI
  }

  // 2. Primary Live AI (Zero Key, Unlimited, Multi-turn context): Pollinations OpenAI-compatible API
  try {
    const pollRes = await fetch('https://text.pollinations.ai/', {
      method: 'POST',
      signal: AbortSignal.timeout(10000),
      headers: {
        'Content-Type': 'application/json',
        Accept: 'text/plain, application/json',
      },
      body: JSON.stringify({
        model: 'openai',
        messages: [
          { role: 'system', content: systemPrompt },
          ...recentHistory,
          { role: 'user', content: cleanMsg },
        ],
      }),
    });
    if (pollRes.ok) {
      const rawText = (await pollRes.text()).trim();
      if (rawText && !rawText.startsWith('{"status":404') && !rawText.startsWith('{"error"')) {
        return sanitizeBotOutput(rawText);
      }
    }
  } catch {
    // Seamless failover to Nexa GPT4 / ChatGPTPro
  }

  // 3. Secondary Free Unlimited AI Failover: Nexa GPT-4 & ChatGPTPro (no key needed)
  for (const ep of ['/ai/gpt4/', '/ai/chatgptpro/']) {
    try {
      const url = `https://api.nexadev.my.id${ep}?q=${encodeURIComponent(contextPrompt.slice(0, 1800))}`;
      const r = await fetch(url, {
        method: 'GET',
        signal: AbortSignal.timeout(7000),
        headers: { Accept: 'application/json' },
      });
      if (r.ok) {
        const j = await r.json().catch(() => null);
        const txt = extractNexaAiText(j);
        if (txt.length >= 6) {
          return sanitizeBotOutput(txt);
        }
      }
    } catch {
      // Try next fallback
    }
  }

  // 4. Final offline safety fallback (guaranteed response even if all external APIs drop)
  return generateWebsiteAiReply(cleanMsg, opts.adminOnline);
}

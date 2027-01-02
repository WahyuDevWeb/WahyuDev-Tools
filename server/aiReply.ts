import { GoogleGenAI } from '@google/genai';
import {
  AI_BOT_DEFAULT_MODELS,
  resolveAiBotFromEnv,
  type ResolvedAiBotCredentials,
} from './aiBotConfig.ts';

/**
 * Single Google Gemini Conversational AI Engine for Assistant WahyuDev Tools.
 * Uses @google/genai SDK (Interactions API: ai.interactions.create) with
 * model `gemini-3.5-flash-lite` (default) and multi-turn conversation history.
 */

export interface ChatTurnForAi {
  senderRole: 'user' | 'admin' | 'ai';
  text?: string;
}

export interface ProviderCallResult {
  ok: boolean;
  text: string;
  modelUsed: string;
  latencyMs: number;
  error?: string;
}

function createGeminiClient(apiKey: string): GoogleGenAI {
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function buildSystemInstruction(adminOnline: boolean, userName?: string): string {
  return [
    'Kamu adalah "Assistant WahyuDev Tools", asisten AI resmi berbasis Google Gemini yang cerdas, logis, nyambung, cepat, dan ramah di website WahyuDev Tools.',
    userName ? `Nama pengguna: ${userName.slice(0, 40)}.` : '',
    `Status Admin saat ini: ${adminOnline ? 'Online' : 'Offline'}.`,
    'Aturan gaya bicara:',
    '- Jawab langsung sesuai maksud pertanyaan pengguna dengan logis, akurat, dan nyambung.',
    '- Ingat dan lanjutkan konteks percakapan sebelumnya agar obrolan mengalir natural.',
    '- Gunakan Bahasa Indonesia yang santai, sopan, rapi, dan ringkas (1–3 paragraf), tanpa markdown ** berlebihan.',
    'Info publik WahyuDev Tools (sebutkan hanya kalau pengguna bertanya soal web/tools/VIP):',
    '- 55+ tools: Generator, Downloader, Stalker, Bot Stiker WA & MP3 ke Saluran, Komiku Reader, AI Chat, Tools Media, Anime, Info BMKG/Berita, Hiburan, dan Islami (Al-Quran 114 Surah & Jadwal Sholat).',
    '- Akses VIP ada di menu "Akses Vip": paket Paket VIP Mingguan (7 Hari, otomatis terhapus saat masa habis) dan Paket VIP Permanen (Rp 20.850, aktif selamanya tanpa kadaluarsa) via transfer SeaBank + kirim bukti transfer HD (mendapat Nomor Antrian verifikasi).',
  ]
    .filter(Boolean)
    .join('\n');
}

function cleanGeminiText(raw: string): string {
  return raw
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/\*\*/g, '')
    .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[a-zA-Z]*\n?/g, '').trim())
    .replace(/([:.!?])\s*(\d+\.\s)/g, '$1\n$2')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 2400);
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Gagal menghubungi Google Gemini.');
  if (/API_KEY_INVALID|invalid.*api.?key|401/i.test(raw)) {
    return 'API Key Google Gemini tidak valid. Buat key baru di aistudio.google.com/apikey lalu klik Connect Apikey.';
  }
  if (/PERMISSION_DENIED|403/i.test(raw)) {
    return 'Akses Google Gemini ditolak (403). Periksa izin API Key di Google AI Studio.';
  }
  if (/RESOURCE_EXHAUSTED|429|quota/i.test(raw)) {
    return 'Kuota Google Gemini sedang penuh sementara (429). Tunggu sebentar lalu coba lagi.';
  }
  if (/NOT_FOUND|404/i.test(raw)) {
    return 'Model Gemini tidak ditemukan (404). Kosongkan kolom Model ID agar otomatis memakai gemini-3.5-flash-lite.';
  }
  return raw.slice(0, 220);
}

export function generateWebsiteAiReply(userMessage: string, adminOnline: boolean): string {
  const q = userMessage.toLowerCase().trim();
  if (/^(halo|hai|hi|hey|hello|p|ping|assalamualaikum|pagi|siang|sore|malam)\b/.test(q)) {
    return (
      'Halo! Saya Assistant WahyuDev Tools. ' +
      (adminOnline
        ? 'Admin sedang online, pesan kamu masuk ke antrian Live Chat.'
        : 'Admin sedang offline sebentar. Pesan kamu sudah tersimpan di antrian Live Chat dan akan dibalas sesuai nomor antrian saat Admin online.')
    );
  }
  if (/\b(makasih|terima kasih|thanks|thank you|oke|ok|siap)\b/.test(q)) {
    return 'Sama-sama! Kalau ada yang mau ditanyain lagi, ketik aja langsung ya.';
  }
  if (/\b(vip|upgrade|paket|harga|bayar|seabank|qris|transfer|permanen)\b/.test(q)) {
    return (
      'Untuk Upgrade VIP di WahyuDev Tools:\n' +
      '1. Buka menu Akses Vip.\n' +
      '2. Pilih paket Paket VIP Mingguan (7 Hari, otomatis terhapus saat masa habis) atau Paket VIP Permanen (Rp 20.850, aktif selamanya).\n' +
      '3. Transfer ke SeaBank lalu unggah bukti transaksi HD. Setelah dikirim, pesanan otomatis mendapat Nomor Antrian verifikasi Admin.'
    );
  }
  return 'Hai! Pesan kamu sudah diterima. Saat ini koneksi Google Gemini sedang sibuk / API Key belum terhubung, jadi pesan kamu tetap masuk antrian Live Chat Admin ya.';
}

async function callGeminiInteraction(opts: {
  creds: ResolvedAiBotCredentials;
  systemPrompt: string;
  history: ChatTurnForAi[];
  userMessage: string;
}): Promise<ProviderCallResult> {
  const startedAt = Date.now();
  const model = opts.creds.model.trim() || AI_BOT_DEFAULT_MODELS.gemini;
  const ai = createGeminiClient(opts.creds.apiKey);

  try {
    const historyItems = opts.history
      .filter((m) => typeof m.text === 'string' && m.text.trim().length > 0)
      .slice(-14);

    let input:
      | string
      | Array<
          | { type: 'user_input'; content: Array<{ type: 'text'; text: string }> }
          | { type: 'model_output'; content: Array<{ type: 'text'; text: string }> }
        >;

    if (historyItems.length === 0) {
      input = opts.userMessage;
    } else {
      input = [
        ...historyItems.map((m) =>
          m.senderRole === 'user'
            ? ({
                type: 'user_input' as const,
                content: [{ type: 'text' as const, text: String(m.text || '').trim().slice(0, 1000) }],
              })
            : ({
                type: 'model_output' as const,
                content: [{ type: 'text' as const, text: String(m.text || '').trim().slice(0, 1000) }],
              })
        ),
        {
          type: 'user_input' as const,
          content: [{ type: 'text' as const, text: opts.userMessage }],
        },
      ];
    }

    const supportsMinimal = model === 'gemini-helium' || model === 'gemini-3.5-flash-lite';
    const interaction = await ai.interactions.create({
      model,
      input,
      system_instruction: opts.systemPrompt,
      ...(supportsMinimal ? { generation_config: { thinking_level: 'minimal' as const } } : {}),
      store: false,
    });

    const latencyMs = Date.now() - startedAt;
    const cleaned = cleanGeminiText(interaction.output_text || '');
    if (cleaned.length >= 1) {
      return {
        ok: true,
        text: cleaned,
        modelUsed: model,
        latencyMs,
      };
    }
    return {
      ok: false,
      text: '',
      modelUsed: model,
      latencyMs,
      error: 'Respons Google Gemini kosong.',
    };
  } catch (err) {
    return {
      ok: false,
      text: '',
      modelUsed: model,
      latencyMs: Date.now() - startedAt,
      error: formatGeminiError(err),
    };
  }
}

export async function testAssistantBotConnection(
  creds?: ResolvedAiBotCredentials | null
): Promise<ProviderCallResult> {
  const effective = creds || resolveAiBotFromEnv();
  if (!effective || !effective.apiKey.trim()) {
    return {
      ok: false,
      text: '',
      modelUsed: AI_BOT_DEFAULT_MODELS.gemini,
      latencyMs: 0,
      error: 'API Key Google Gemini belum dipasang. Tempel API Key lalu klik Connect Apikey.',
    };
  }
  return callGeminiInteraction({
    creds: effective,
    systemPrompt: buildSystemInstruction(false),
    history: [],
    userMessage: 'Halo! Balas 1 kalimat singkat ramah bahwa kamu Assistant WahyuDev Tools berbasis Google Gemini dan siap diajak ngobrol.',
  });
}

export async function generateDeepSeekBotReply(opts: {
  userMessage: string;
  userName?: string;
  adminOnline: boolean;
  history?: ChatTurnForAi[];
  credentials?: ResolvedAiBotCredentials | null;
}): Promise<string> {
  const cleanMsg = String(opts.userMessage || '').trim();
  if (!cleanMsg) {
    return generateWebsiteAiReply('halo', opts.adminOnline);
  }

  const effective = opts.credentials || resolveAiBotFromEnv();
  if (!effective || !effective.apiKey.trim()) {
    return generateWebsiteAiReply(cleanMsg, opts.adminOnline);
  }

  const aiRes = await callGeminiInteraction({
    creds: effective,
    systemPrompt: buildSystemInstruction(opts.adminOnline, opts.userName),
    history: opts.history || [],
    userMessage: cleanMsg.slice(0, 1600),
  });
  if (aiRes.ok && aiRes.text.length >= 1) {
    return aiRes.text;
  }

  return generateWebsiteAiReply(cleanMsg, opts.adminOnline);
}

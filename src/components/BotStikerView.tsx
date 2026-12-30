import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Crop,
  Download,
  Film,
  HardDrive,
  Headphones,
  Image as ImageIcon,
  KeyRound,
  Megaphone,
  Music,
  Pause,
  Play,
  RefreshCw,
  Save,
  Send,
  Sticker,
  Type,
  X,
} from 'lucide-react';
import { currentClock, getNexaAuthHeader } from '../lib/nexaApi';

const BOT_CFG = {
  pair: '/bot/pair',
  status: '/bot/status',
  send: '/bot/sticker/send',
  make: '/bot/sticker',
  channel: '/bot/tochannel',
  audioMB: 15,
  types: [
    ['brat', 'Brat'],
    ['brathd', 'Brat HD'],
    ['bratvid', 'Brat Video'],
    ['bratvid1', 'Brat Video 1'],
    ['drakememe', 'Drake Meme'],
  ] as const,
  maxMB: 20,
  shrinkMB: 1.5,
  maxSec: 10,
  minSec: 0.5,
  maxPx: 1024,
  vidPx: 640,
  maxText: 250,
  pollEvery: 4000,
  pollMax: 45,
};

const BKEY = 'nx-bot-num';
const PKEY = 'nx-bot-pack';
const CKEY = 'nx-bot-ch';

const normNum = (s: string) => {
  let d = String(s || '').replace(/\D/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  return d;
};

const fsz = (b: number) =>
  b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`;

const sec1 = (n: number) => `${(Math.round(n * 10) / 10).toFixed(1)}s`;
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function bfsFind(obj: unknown, keys: string[], depth = 0): unknown {
  if (!obj || typeof obj !== 'object' || depth > 5) return null;
  const rec = obj as Record<string, unknown>;
  for (const k of keys) {
    if (rec[k] !== undefined && rec[k] !== null && rec[k] !== '') return rec[k];
  }
  for (const v of Object.values(rec)) {
    if (v && typeof v === 'object') {
      const f = bfsFind(v, keys, depth + 1);
      if (f !== null) return f;
    }
  }
  return null;
}

const bmsg = (j: unknown): string => {
  const v = j && typeof j === 'object' ? bfsFind(j, ['message', 'msg', 'info', 'error', 'detail']) : null;
  return typeof v === 'string' ? v : '';
};

function botConn(j: unknown): boolean | null {
  let res: boolean | null = null;
  const walk = (o: unknown, d: number) => {
    if (res !== null || !o || typeof o !== 'object' || d > 4) return;
    const rec = o as Record<string, unknown>;
    for (const k of ['connected', 'isConnected', 'is_connected', 'online', 'ready', 'loggedIn', 'logged_in']) {
      if (typeof rec[k] === 'boolean') {
        res = rec[k] as boolean;
        return;
      }
    }
    for (const k of ['state', 'connection', 'session_status', 'bot_status', 'status']) {
      const v = rec[k];
      if (typeof v !== 'string') continue;
      if (/^(open|connected|online|ready|active|aktif|terhubung)$/i.test(v.trim())) {
        res = true;
        return;
      }
      if (/(close|disconnect|offline|not|logout|pending|connecting|belum|terputus|qr|pair)/i.test(v)) {
        res = false;
        return;
      }
    }
    Object.values(rec).forEach((v) => {
      if (!Array.isArray(v)) walk(v, d + 1);
    });
  };
  walk(j, 0);
  return res;
}

function extractPairCode(j: unknown): string | null {
  const isPair = (v: unknown) =>
    (typeof v === 'string' || typeof v === 'number') && /^[A-Z0-9]{4}-?[A-Z0-9]{4}$/i.test(String(v).trim());
  const direct = bfsFind(j, ['pairing_code', 'pairingCode', 'pair_code', 'pairCode', 'pairing', 'code']);
  if (isPair(direct)) return String(direct).trim().toUpperCase();
  let found: string | null = null;
  const w = (o: unknown) => {
    if (found || !o || typeof o !== 'object') return;
    Object.values(o as Record<string, unknown>).forEach((x) => {
      if (found) return;
      if (typeof x === 'string' && /^[A-Z0-9]{4}-[A-Z0-9]{4}$/i.test(x.trim())) {
        found = x.trim().toUpperCase();
      } else {
        w(x);
      }
    });
  };
  w(j);
  return found;
}

interface BotResp {
  ok: boolean;
  status: number;
  j: Record<string, unknown> | null;
  tx: string;
  net?: boolean;
}

async function botGet(path: string, params: Record<string, string>, timeoutMs = 60000): Promise<BotResp> {
  const sp = new URLSearchParams({ path, ...params });
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const reqHeaders: Record<string, string> = {};
    const authHdr = getNexaAuthHeader();
    if (authHdr) reqHeaders.Authorization = authHdr;
    const res = await fetch(`/api/nexa?${sp.toString()}`, {
      cache: 'no-store',
      credentials: 'same-origin',
      headers: reqHeaders,
      signal: ctrl.signal,
    });
    const tx = await res.text();
    let j: Record<string, unknown> | null = null;
    try {
      j = JSON.parse(tx) as Record<string, unknown>;
    } catch {
      j = null;
    }
    return { ok: res.ok, status: res.status, j, tx };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Waktu permintaan habis. Coba lagi.');
    }
    return { ok: false, status: 0, j: null, tx: '', net: true };
  } finally {
    window.clearTimeout(timer);
  }
}

function botPostXhr(
  target: '/bot/sticker/send' | '/bot/sticker' | '/bot/tochannel',
  params: Record<string, string>,
  body: Blob | string,
  opts: {
    mode?: 'multipart' | 'raw' | 'json';
    filename?: string;
    mime?: string;
    onProgress?: (p: number) => void;
  } = {}
): Promise<BotResp> {
  const sp = new URLSearchParams({ target, mode: opts.mode || 'multipart', ...params });
  const url = `/api/nexa/bot?${sp.toString()}`;
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', url);
    x.withCredentials = true;
    x.timeout = 120000;
    const authHdr = getNexaAuthHeader();
    if (authHdr) x.setRequestHeader('Authorization', authHdr);
    if (opts.filename) x.setRequestHeader('X-Bot-Filename', encodeURIComponent(opts.filename));
    if (opts.mime) x.setRequestHeader('X-Bot-Mime', opts.mime);
    if (opts.mode === 'json') {
      x.setRequestHeader('Content-Type', 'application/json');
    } else if (opts.mime) {
      x.setRequestHeader('Content-Type', opts.mime);
    }
    x.upload.onprogress = (ev) => {
      if (ev.lengthComputable && opts.onProgress) {
        opts.onProgress(ev.loaded / ev.total);
      }
    };
    x.onload = () => {
      const tx = x.responseText || '';
      let j: Record<string, unknown> | null = null;
      try {
        j = JSON.parse(tx) as Record<string, unknown>;
      } catch {
        j = null;
      }
      resolve({ ok: x.status >= 200 && x.status < 300, status: x.status, j, tx });
    };
    x.onerror = () => resolve({ ok: false, status: 0, j: null, tx: '', net: true });
    x.ontimeout = () => reject(new Error('Waktu habis (2 menit). Coba lagi.'));
    x.send(body);
  });
}

function judgeResp(o: BotResp) {
  let j = o.j;
  if (!j && o.tx) {
    try {
      j = JSON.parse(o.tx) as Record<string, unknown>;
    } catch {
      j = null;
    }
  }
  const fail = !o.ok || Boolean(j && (j.status === false || j.success === false || j.ok === false));
  const rawM = bmsg(j);
  const m = /akses langsung dari browser/i.test(rawM)
    ? 'Layanan proxy Bot WA menolak akses langsung dari browser (403).'
    : rawM;
  return {
    ok: !fail,
    j,
    msg: m || (fail ? `Gagal (HTTP ${o.status || 'Jaringan'})` : 'Terkirim'),
  };
}

const isFileLost = (o: BotResp | null, r: { msg?: string } | null) =>
  Boolean(o && (o.net || o.status === 413 || o.status === 0)) ||
  /type harus|file (audio )?(wajib|kosong|tidak ada|tidak diterima)|no file|missing file|payload too large|entity too large/i.test(
    r?.msg || ''
  );

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function webpBlobFromResp(o: BotResp): Blob {
  const r = judgeResp(o);
  if (!r.ok) throw new Error(r.msg);
  const b = r.j ? bfsFind(r.j, ['base64']) : null;
  if (typeof b !== 'string') throw new Error('Respons server tidak berisi data stiker.');
  const bin = atob(b);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: 'image/webp' });
}

const fileToBase64 = (f: File): Promise<string> =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1] || '');
    r.onerror = () => rej(new Error('Gagal membaca file'));
    r.readAsDataURL(f);
  });

// ===== Browser-side OGG Opus + CRC32 encoder (untuk MP3 -> Saluran) =====
const OGG_CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = (i << 24) >>> 0;
    for (let k = 0; k < 8; k++) {
      r = (r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1) >>> 0;
    }
    t[i] = r;
  }
  return t;
})();

function oggCrc(b: Uint8Array): number {
  let c = 0;
  for (let i = 0; i < b.length; i++) {
    c = ((c << 8) ^ OGG_CRC_TABLE[((c >>> 24) ^ b[i]) & 255]) >>> 0;
  }
  return c;
}

function oggPage(type: number, gp: number, ser: number, seq: number, pk: Uint8Array[]): Uint8Array {
  const te = new TextEncoder();
  const seg: number[] = [];
  let len = 0;
  pk.forEach((p) => {
    let n = p.length;
    len += n;
    while (n >= 255) {
      seg.push(255);
      n -= 255;
    }
    seg.push(n);
  });
  const o = new Uint8Array(27 + seg.length + len);
  const v = new DataView(o.buffer);
  o.set(te.encode('OggS'));
  o[5] = type;
  v.setUint32(6, gp >>> 0, true);
  v.setUint32(10, Math.floor(gp / 4294967296) >>> 0, true);
  v.setUint32(14, ser, true);
  v.setUint32(18, seq, true);
  o[26] = seg.length;
  o.set(seg, 27);
  let q = 27 + seg.length;
  pk.forEach((x) => {
    o.set(x, q);
    q += x.length;
  });
  v.setUint32(22, oggCrc(o), true);
  return o;
}

function muxOggOpus(
  chunks: Array<{ data: Uint8Array; n: number }>,
  ch: number,
  pre: number,
  total: number
): Blob {
  const te = new TextEncoder();
  const ser = (Math.random() * 4294967295) >>> 0;
  const out: Uint8Array[] = [];
  const hd = new Uint8Array(19);
  const hv = new DataView(hd.buffer);
  hd.set(te.encode('OpusHead'));
  hd[8] = 1;
  hd[9] = ch;
  hv.setUint16(10, pre, true);
  hv.setUint32(12, 48000, true);
  hv.setUint16(16, 0, true);
  hd[18] = 0;

  const vend = te.encode('WahyuDevTools');
  const tg = new Uint8Array(8 + 4 + vend.length + 4);
  const tv = new DataView(tg.buffer);
  tg.set(te.encode('OpusTags'));
  tv.setUint32(8, vend.length, true);
  tg.set(vend, 12);
  tv.setUint32(12 + vend.length, 0, true);

  out.push(oggPage(2, 0, ser, 0, [hd]), oggPage(0, 0, ser, 1, [tg]));
  let seq = 2;
  let cur: Uint8Array[] = [];
  let segCount = 0;
  let cum = 0;

  const flush = (last: boolean) => {
    if (!cur.length) return;
    out.push(oggPage(last ? 4 : 0, pre + Math.min(cum, total), ser, seq++, cur));
    cur = [];
    segCount = 0;
  };

  chunks.forEach((c, i) => {
    const sg = Math.floor(c.data.length / 255) + 1;
    if (segCount + sg > 255) flush(false);
    cur.push(c.data);
    segCount += sg;
    cum += c.n;
    if (i === chunks.length - 1) flush(true);
  });

  return new Blob(out.map((u) => new Uint8Array(u)), { type: 'audio/ogg' });
}

type WinWebCodecs = typeof window & {
  AudioEncoder?: typeof AudioEncoder;
  AudioData?: typeof AudioData;
  VideoEncoder?: typeof VideoEncoder;
  VideoFrame?: typeof VideoFrame;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
  webkitAudioContext?: typeof AudioContext;
};

async function encodeAudioToOgg(
  file: File,
  opts: { mono?: boolean; bps?: number; onProgress?: (p: number) => void } = {}
): Promise<File> {
  const w = window as WinWebCodecs;
  if (typeof w.AudioEncoder === 'undefined' || typeof w.AudioData === 'undefined') {
    throw new Error('Browser belum mendukung konversi OGG');
  }
  const OAC = w.OfflineAudioContext || w.webkitOfflineAudioContext;
  if (!OAC) throw new Error('Browser tidak bisa membaca audio');
  let ab: AudioBuffer;
  try {
    ab = await new OAC(1, 1, 48000).decodeAudioData(await file.arrayBuffer());
  } catch {
    throw new Error('File audio tidak bisa dibaca');
  }
  if (!ab || !ab.length) throw new Error('Audio kosong');
  const ch = opts.mono ? 1 : Math.min(2, ab.numberOfChannels);
  const N = ab.length;
  const cfg: AudioEncoderConfig = {
    codec: 'opus',
    sampleRate: 48000,
    numberOfChannels: ch,
    bitrate: opts.bps || (ch === 1 ? 64000 : 128000),
  };
  const sup = await w.AudioEncoder.isConfigSupported(cfg);
  if (!sup.supported) throw new Error('Encoder Opus tidak tersedia di browser ini');

  const src: Float32Array[] = [];
  for (let k = 0; k < ab.numberOfChannels; k++) src.push(ab.getChannelData(k));
  const data: Float32Array[] = [];
  for (let k = 0; k < ch; k++) {
    if (ch === src.length) {
      data.push(src[k]);
    } else if (ch === 1) {
      const m = new Float32Array(N);
      const c = src.length;
      for (let i = 0; i < N; i++) {
        let sum = 0;
        for (let j = 0; j < c; j++) sum += src[j][i];
        m[i] = sum / c;
      }
      data.push(m);
    } else {
      data.push(src[Math.min(k, src.length - 1)]);
    }
  }

  const chunks: Array<{ data: Uint8Array; n: number }> = [];
  let aerr: unknown = null;
  let pre = 312;
  const enc = new w.AudioEncoder({
    output: (k, meta) => {
      const b = new Uint8Array(k.byteLength);
      k.copyTo(b);
      chunks.push({ data: b, n: Math.round((k.duration || 20000) * 48 / 1000) });
      const d = meta?.decoderConfig?.description;
      if (d && chunks.length === 1) {
        try {
          const u =
            d instanceof ArrayBuffer
              ? new Uint8Array(d)
              : ArrayBuffer.isView(d)
              ? new Uint8Array(d.buffer, d.byteOffset, d.byteLength)
              : new Uint8Array(0);
          if (u.length >= 12 && String.fromCharCode(...u.subarray(0, 8)) === 'OpusHead') {
            pre = new DataView(u.buffer, u.byteOffset).getUint16(10, true);
          }
        } catch {
          // ignore pre-skip parsing failure
        }
      }
    },
    error: (e) => {
      aerr = e;
    },
  });
  enc.configure(cfg);
  const step = 4800;
  for (let i = 0; i < N; i += step) {
    if (aerr) break;
    const n = Math.min(step, N - i);
    const buf = new Float32Array(n * ch);
    for (let k = 0; k < ch; k++) buf.set(data[k].subarray(i, i + n), k * n);
    const ad = new w.AudioData({
      format: 'f32-planar',
      sampleRate: 48000,
      numberOfFrames: n,
      numberOfChannels: ch,
      timestamp: Math.round((i / 48000) * 1e6),
      data: buf,
    });
    enc.encode(ad);
    ad.close();
    if (enc.encodeQueueSize > 20) {
      await new Promise((r) => window.setTimeout(r, 0));
      opts.onProgress?.(i / N);
    }
  }
  await enc.flush();
  enc.close();
  if (aerr) throw new Error('Gagal encode Opus');
  if (!chunks.length) throw new Error('Hasil encode audio kosong');
  const blob = muxOggOpus(chunks, ch, pre, N);
  return new File([blob], (file.name || 'audio').replace(/\.[^./\\]+$/, '') + '.ogg', { type: 'audio/ogg' });
}

const isOggFile = (f: File) => /\.(ogg|opus)$/i.test(f.name || '') || /ogg|opus/i.test(f.type || '');

// ===== WebM muxer + client-side image/video sticker processor =====
function buildWebmBlob(opts: {
  w: number;
  h: number;
  dur: number;
  video: Array<{ ts: number; key: boolean; data: Uint8Array }>;
  audio: { ch: number; chunks: Array<{ ts: number; data: Uint8Array }> } | null;
}): Blob {
  const te = new TextEncoder();
  const cat = (a: Uint8Array[]) => {
    let n = 0;
    a.forEach((x) => (n += x.length));
    const o = new Uint8Array(n);
    let p = 0;
    a.forEach((x) => {
      o.set(x, p);
      p += x.length;
    });
    return o;
  };
  const vint = (n: number) => {
    for (let l = 1; l <= 8; l++) {
      if (n < 2 ** (7 * l) - 1) {
        const b = new Uint8Array(l);
        let x = n;
        for (let i = l - 1; i >= 0; i--) {
          b[i] = x % 256;
          x = Math.floor(x / 256);
        }
        b[0] |= 1 << (8 - l);
        return b;
      }
    }
    throw new Error('size');
  };
  const uint = (n: number) => {
    const a: number[] = [];
    do {
      a.unshift(n % 256);
      n = Math.floor(n / 256);
    } while (n > 0);
    return new Uint8Array(a);
  };
  const f64 = (n: number) => {
    const b = new Uint8Array(8);
    new DataView(b.buffer).setFloat64(0, n);
    return b;
  };
  const idb = (id: number) => {
    const a: number[] = [];
    while (id > 0) {
      a.unshift(id % 256);
      id = Math.floor(id / 256);
    }
    return new Uint8Array(a);
  };
  const el = (id: number, d: Uint8Array[] | string | number | Uint8Array): Uint8Array => {
    const payload = Array.isArray(d)
      ? cat(d)
      : typeof d === 'string'
      ? te.encode(d)
      : typeof d === 'number'
      ? uint(d)
      : d;
    return cat([idb(id), vint(payload.length), payload]);
  };
  const block = (tr: number, rel: number, key: boolean, data: Uint8Array) => {
    const h = new Uint8Array(4);
    h[0] = 0x80 | tr;
    new DataView(h.buffer).setInt16(1, rel);
    h[3] = key ? 0x80 : 0;
    return el(0xa3, [h, data]);
  };
  const opusHead = (ch: number, pre: number) => {
    const b = new Uint8Array(19);
    b.set(te.encode('OpusHead'));
    const v = new DataView(b.buffer);
    b[8] = 1;
    b[9] = ch;
    v.setUint16(10, pre, true);
    v.setUint32(12, 48000, true);
    v.setUint16(16, 0, true);
    b[18] = 0;
    return b;
  };

  const tracks: Uint8Array[] = [
    el(0xae, [el(0xd7, 1), el(0x73c5, 1), el(0x83, 1), el(0x86, 'V_VP8'), el(0xe0, [el(0xb0, opts.w), el(0xba, opts.h)])]),
  ];
  if (opts.audio) {
    tracks.push(
      el(0xae, [
        el(0xd7, 2),
        el(0x73c5, 2),
        el(0x83, 2),
        el(0x86, 'A_OPUS'),
        el(0x56aa, 6500000),
        el(0x56bb, 80000000),
        el(0x63a2, opusHead(opts.audio.ch, 312)),
        el(0xe1, [el(0xb5, f64(48000)), el(0x9f, opts.audio.ch)]),
      ])
    );
  }
  const pk = opts.video.map((x) => ({ tr: 1, ms: Math.round(x.ts / 1000), key: x.key, data: x.data }));
  if (opts.audio) {
    opts.audio.chunks.forEach((x) => pk.push({ tr: 2, ms: Math.round(x.ts / 1000), key: true, data: x.data }));
  }
  pk.sort((a, b) => a.ms - b.ms || a.tr - b.tr);
  const clusters: Array<{ t: number; b: Uint8Array[] }> = [];
  let cur: { t: number; b: Uint8Array[] } | null = null;
  pk.forEach((x) => {
    if (!cur || (x.tr === 1 && x.key && cur.b.length) || x.ms - cur.t > 30000) {
      cur = { t: x.ms, b: [] };
      clusters.push(cur);
    }
    cur.b.push(block(x.tr, x.ms - cur.t, x.key, x.data));
  });
  const seg = [
    el(0x1549a966, [el(0x2ad7b1, 1000000), el(0x4d80, 'WahyuDevTools'), el(0x5741, 'WahyuDevTools'), el(0x4489, f64(opts.dur))]),
    el(0x1654ae6b, tracks),
    ...clusters.map((c) => el(0x1f43b675, [el(0xe7, c.t), ...c.b])),
  ];
  const head = el(0x1a45dfa3, [
    el(0x4286, 1),
    el(0x42f7, 1),
    el(0x42f2, 4),
    el(0x42f3, 8),
    el(0x4282, 'webm'),
    el(0x4287, 2),
    el(0x4285, 2),
  ]);
  return new Blob([new Uint8Array(head), new Uint8Array(el(0x18538067, seg))], { type: 'video/webm' });
}

interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface StickerEditConfig {
  rect: CropRect | null;
  aspect: string;
  start: number;
  end: number | null;
  music: boolean;
  png: boolean;
  shape: '' | 'circle' | 'rounded';
}

interface QueuedStickerFile {
  id: number;
  file: File;
  type: string;
  kind: 'video' | 'gif' | 'image';
  url: string;
  outFile: File | null;
  outUrl: string | null;
  sound: boolean | null;
  shrunk: boolean;
  status: '' | 'ok' | 'err';
  progress: number; // -1 indeterminate, 0..1 determinate
  statusText: string;
  dur: number;
  w: number;
  h: number;
  ed: StickerEditConfig;
}

const ASPECTS: Array<[string, string]> = [
  ['none', 'Asli'],
  ['free', 'Bebas'],
  ['1', '1:1'],
  ['4/5', '4:5'],
  ['16/9', '16:9'],
  ['9/16', '9:16'],
];

const ratioOf = (k: string): number | null => {
  if (!k || k === 'none' || k === 'free') return null;
  const [a, b] = String(k).split('/').map(Number);
  return b ? a / b : a;
};

const defaultEditFor = (kind: 'video' | 'gif' | 'image', type: string, dur: number): StickerEditConfig => ({
  rect: null,
  aspect: 'none',
  start: 0,
  end: dur ? Math.min(dur, BOT_CFG.maxSec) : null,
  music: true,
  png: kind === 'image' && type !== 'image/png',
  shape: '',
});

const imgNeedsProcess = (f: QueuedStickerFile, e: StickerEditConfig) =>
  Boolean(e.rect || e.shape || (e.png && f.type !== 'image/png'));

const vidNeedsProcess = (f: QueuedStickerFile, e: StickerEditConfig) =>
  Boolean(
    e.rect ||
      e.start > 0.05 ||
      !e.music ||
      (f.dur && e.end != null && e.end < Math.min(f.dur, BOT_CFG.maxSec) - 0.05)
  );

async function convertImageToPng(f: QueuedStickerFile, e: StickerEditConfig): Promise<File> {
  const img = await new Promise<HTMLImageElement>((ok, no) => {
    const i = new Image();
    i.onload = () => ok(i);
    i.onerror = () => no(new Error('Gagal membaca gambar'));
    i.src = f.url;
  });
  const W = img.naturalWidth;
  const H = img.naturalHeight;
  const r = e.rect || { x: 0, y: 0, w: 1, h: 1 };
  const sw = Math.max(1, Math.round(r.w * W));
  const shh = Math.max(1, Math.round(r.h * H));
  const sc = Math.min(1, BOT_CFG.maxPx / Math.max(sw, shh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sw * sc));
  c.height = Math.max(1, Math.round(shh * sc));
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Kanvas tidak tersedia');
  ctx.imageSmoothingQuality = 'high';
  if (e.shape) {
    const w = c.width;
    const h = c.height;
    ctx.beginPath();
    if (e.shape === 'circle') {
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    } else {
      const rr = Math.min(w, h) * 0.125;
      ctx.moveTo(rr, 0);
      ctx.arcTo(w, 0, w, h, rr);
      ctx.arcTo(w, h, 0, h, rr);
      ctx.arcTo(0, h, 0, 0, rr);
      ctx.arcTo(0, 0, w, 0, rr);
      ctx.closePath();
    }
    ctx.clip();
  }
  ctx.drawImage(img, Math.round(r.x * W), Math.round(r.y * H), sw, shh, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/png'));
  if (!blob) throw new Error('Konversi PNG gagal');
  return new File([blob], f.file.name.replace(/\.[^.]+$/, '') + '.png', { type: 'image/png' });
}

const waitVideoEvent = (el: HTMLMediaElement, ev: string, ms: number): Promise<boolean> =>
  new Promise((ok) => {
    let t = 0;
    const h = () => {
      window.clearTimeout(t);
      el.removeEventListener(ev, h);
      ok(true);
    };
    t = window.setTimeout(() => {
      el.removeEventListener(ev, h);
      ok(false);
    }, ms);
    el.addEventListener(ev, h);
  });

const sleepMs = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

type VideoWithRVFC = HTMLVideoElement & {
  mozHasAudio?: boolean;
  audioTracks?: { length: number };
  webkitAudioDecodedByteCount?: number;
  requestVideoFrameCallback?: (cb: (now: number, meta: { mediaTime?: number }) => void) => number;
};

async function videoHasAudio(v: VideoWithRVFC): Promise<boolean | null> {
  if (typeof v.mozHasAudio === 'boolean') return v.mozHasAudio;
  if (v.audioTracks && typeof v.audioTracks.length === 'number') return v.audioTracks.length > 0;
  if (typeof v.webkitAudioDecodedByteCount === 'number') {
    if (v.webkitAudioDecodedByteCount > 0) return true;
    try {
      await v.play();
      await sleepMs(350);
      v.pause();
    } catch {
      return null;
    }
    return v.webkitAudioDecodedByteCount > 0;
  }
  return null;
}

async function cutVideoWebCodecs(
  f: QueuedStickerFile,
  d: StickerEditConfig,
  onProgress: (p: number) => void,
  opts: { px?: number; vbps?: number; abps?: number } = {}
): Promise<{ file: File; sound: boolean }> {
  const w = window as WinWebCodecs;
  if (typeof w.VideoEncoder === 'undefined' || typeof w.VideoFrame === 'undefined') {
    throw new Error('WebCodecs tidak tersedia');
  }
  const v = document.createElement('video') as VideoWithRVFC;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.preload = 'auto';
  v.muted = true;
  v.loop = false;
  Object.assign(v.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: '4px',
    height: '4px',
    opacity: '0.01',
    pointerEvents: 'none',
    zIndex: '-1',
  });
  v.src = f.url;
  document.body.appendChild(v);

  let venc: VideoEncoder | null = null;
  let stop = true;
  try {
    if (v.readyState < 2 && !(await waitVideoEvent(v, 'loadeddata', 15000))) {
      throw new Error('Video gagal dimuat');
    }
    const W = v.videoWidth || f.w;
    const H = v.videoHeight || f.h;
    if (!W || !H) throw new Error('Ukuran video kosong');
    const D = f.dur || v.duration || 0;
    const start = d.start || 0;
    const end = Math.min(D || 1e9, d.end != null ? d.end : Math.min(D || BOT_CFG.maxSec, BOT_CFG.maxSec));
    const len = Math.max(BOT_CFG.minSec, end - start);
    const r = d.rect || { x: 0, y: 0, w: 1, h: 1 };
    const sx = r.x * W;
    const sy = r.y * H;
    const sw = r.w * W;
    const sh2 = r.h * H;
    const sc = Math.min(1, (opts.px || BOT_CFG.vidPx) / Math.max(sw, sh2));
    const c = document.createElement('canvas');
    c.width = Math.max(2, Math.round((sw * sc) / 2) * 2);
    c.height = Math.max(2, Math.round((sh2 * sc) / 2) * 2);
    const ctx = c.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Kanvas video tidak tersedia');
    ctx.imageSmoothingQuality = 'high';

    const vbps = opts.vbps || Math.round(Math.min(4e6, Math.max(1.5e6, c.width * c.height * 30 * 0.15)));
    const vcfg: VideoEncoderConfig = { codec: 'vp8', width: c.width, height: c.height, bitrate: vbps, framerate: 30 };
    if (!(await w.VideoEncoder.isConfigSupported(vcfg)).supported) {
      throw new Error('VP8 tidak didukung');
    }

    let audio: { ch: number; chunks: Array<{ ts: number; data: Uint8Array }> } | null = null;
    if (d.music && typeof w.AudioEncoder !== 'undefined' && typeof w.AudioData !== 'undefined') {
      let ab: AudioBuffer | null = null;
      try {
        const OAC = w.OfflineAudioContext || w.webkitOfflineAudioContext;
        if (OAC) ab = await new OAC(1, 1, 48000).decodeAudioData(await f.file.arrayBuffer());
      } catch {
        ab = null;
      }
      if (ab && ab.length) {
        const ch = Math.min(2, ab.numberOfChannels);
        const s0 = Math.max(0, Math.round(start * 48000));
        const e0 = Math.min(ab.length, Math.round(end * 48000));
        let peak = 0;
        for (let k = 0; k < ch; k++) {
          const a = ab.getChannelData(k);
          for (let i = s0; i < e0; i += 8) {
            const x = Math.abs(a[i]);
            if (x > peak) peak = x;
          }
        }
        const acfg: AudioEncoderConfig = {
          codec: 'opus',
          sampleRate: 48000,
          numberOfChannels: ch,
          bitrate: opts.abps || 128000,
        };
        if (peak > 0.002 && e0 > s0 && (await w.AudioEncoder.isConfigSupported(acfg)).supported) {
          const chunks: Array<{ ts: number; data: Uint8Array }> = [];
          let aerr: unknown = null;
          const aenc = new w.AudioEncoder({
            output: (k) => {
              const b = new Uint8Array(k.byteLength);
              k.copyTo(b);
              chunks.push({ ts: k.timestamp, data: b });
            },
            error: (e) => {
              aerr = e;
            },
          });
          aenc.configure(acfg);
          const N = e0 - s0;
          const step = 4800;
          for (let i = 0; i < N; i += step) {
            const n = Math.min(step, N - i);
            const buf = new Float32Array(n * ch);
            for (let k = 0; k < ch; k++) buf.set(ab.getChannelData(k).subarray(s0 + i, s0 + i + n), k * n);
            const ad = new w.AudioData({
              format: 'f32-planar',
              sampleRate: 48000,
              numberOfFrames: n,
              numberOfChannels: ch,
              timestamp: Math.round((i / 48000) * 1e6),
              data: buf,
            });
            aenc.encode(ad);
            ad.close();
          }
          await aenc.flush();
          aenc.close();
          if (!aerr && chunks.length) audio = { ch, chunks };
        }
      }
    }

    const vout: Array<{ ts: number; key: boolean; data: Uint8Array }> = [];
    let verr: unknown = null;
    venc = new w.VideoEncoder({
      output: (k) => {
        const b = new Uint8Array(k.byteLength);
        k.copyTo(b);
        vout.push({ ts: k.timestamp, key: k.type === 'key', data: b });
      },
      error: (e) => {
        verr = e;
      },
    });
    venc.configure(vcfg);

    let lastTs = -1;
    let lastKey = -1e9;
    let lastMt = -1;
    let count = 0;
    let dtMin = 1;
    const encAt = (mt: number) => {
      const ts = Math.max(0, Math.round((mt - start) * 1e6));
      if (count && ts - lastTs < 31000) return;
      try {
        ctx.drawImage(v, sx, sy, sw, sh2, 0, 0, c.width, c.height);
      } catch {
        return;
      }
      const fr = new w.VideoFrame!(c, { timestamp: ts });
      const key = ts - lastKey >= 1e6;
      venc?.encode(fr, { keyFrame: key });
      fr.close();
      if (key) lastKey = ts;
      lastTs = ts;
      count++;
    };

    v.pause();
    v.currentTime = start;
    await waitVideoEvent(v, 'seeked', 6000);
    if (v.readyState < 2) await waitVideoEvent(v, 'loadeddata', 3000);
    encAt(start);
    lastMt = v.currentTime;
    v.playbackRate = 0.75;

    let finish!: () => void;
    stop = false;
    const finished = new Promise<void>((ok) => {
      finish = () => {
        if (!stop) {
          stop = true;
          ok();
        }
      };
    });

    const hasRvfc = typeof v.requestVideoFrameCallback === 'function';
    let waiting = false;
    let stall = 0;
    const step = (mt: number) => {
      if (stop) return;
      if (mt >= end - 0.001 || v.ended) {
        finish();
        return;
      }
      if (mt > lastMt) {
        const dt = mt - lastMt;
        if (dt > 0.004 && dt < dtMin) dtMin = dt;
        if (count > 1 && dt > dtMin * 1.5 && v.playbackRate > 0.25) {
          v.playbackRate = Math.max(0.25, v.playbackRate / 2);
        }
        encAt(mt);
        lastMt = mt;
        stall = 0;
        onProgress(Math.min(1, (mt - start) / len) * 0.95);
      }
      if (!waiting && venc && venc.encodeQueueSize > 4) {
        waiting = true;
        v.pause();
        (async () => {
          while (!stop && venc && venc.encodeQueueSize > 1) await sleepMs(15);
          waiting = false;
          if (!stop) v.play().catch(() => {});
        })();
      }
    };

    if (hasRvfc && v.requestVideoFrameCallback) {
      const cb = (_n: number, m: { mediaTime?: number }) => {
        step(m?.mediaTime != null ? m.mediaTime : v.currentTime);
        if (!stop && v.requestVideoFrameCallback) v.requestVideoFrameCallback(cb);
      };
      v.requestVideoFrameCallback(cb);
    } else {
      v.playbackRate = 0.5;
      const raf = () => {
        if (stop) return;
        step(v.currentTime);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }

    v.addEventListener('ended', finish, { once: true });
    const guard = window.setInterval(() => {
      if (!waiting && !v.paused && ++stall > 60) finish();
    }, 250);
    await v.play();
    await finished;
    window.clearInterval(guard);
    v.pause();
    await venc.flush();
    if (verr) throw verr;
    if (!vout.length) throw new Error('Tidak ada frame video');
    onProgress(1);
    const blob = buildWebmBlob({ w: c.width, h: c.height, dur: len * 1000, video: vout, audio });
    return {
      file: new File([blob], f.file.name.replace(/\.[^.]+$/, '') + '-edit.webm', { type: 'video/webm' }),
      sound: Boolean(audio),
    };
  } finally {
    stop = true;
    try {
      if (venc && venc.state !== 'closed') venc.close();
    } catch {
      // ignore
    }
    try {
      v.pause();
    } catch {
      // ignore
    }
    v.removeAttribute('src');
    try {
      v.load();
    } catch {
      // ignore
    }
    v.remove();
  }
}

async function cutVideoMediaRecorder(
  f: QueuedStickerFile,
  d: StickerEditConfig,
  onProgress: (p: number) => void,
  opts: { px?: number; vbps?: number; abps?: number } = {}
): Promise<{ file: File; sound: boolean }> {
  type CanvasCap = HTMLCanvasElement & { captureStream?: (fps?: number) => MediaStream };
  type TrackWithReq = MediaStreamTrack & { requestFrame?: () => void };

  const protoCap = HTMLCanvasElement.prototype as CanvasCap;
  if (typeof MediaRecorder === 'undefined' || typeof protoCap.captureStream !== 'function') {
    throw new Error('Browser ini belum mendukung potong/crop video. Gunakan Chrome terbaru.');
  }
  const w = window as WinWebCodecs;
  let actx: AudioContext | null = null;
  if (d.music) {
    const AC = w.AudioContext || w.webkitAudioContext;
    if (AC) {
      try {
        actx = new AC();
        actx.resume().catch(() => {});
      } catch {
        actx = null;
      }
    }
  }

  const v = document.createElement('video') as VideoWithRVFC;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.preload = 'auto';
  v.muted = false;
  v.loop = false;
  Object.assign(v.style, {
    position: 'fixed',
    left: '0',
    top: '0',
    width: '4px',
    height: '4px',
    opacity: '0.01',
    pointerEvents: 'none',
    zIndex: '-1',
  });
  v.src = f.url;
  document.body.appendChild(v);

  let vs: MediaStream | null = null;
  let aTracks: MediaStreamTrack[] = [];
  let stopAll = () => {};

  try {
    if (v.readyState < 2 && !(await waitVideoEvent(v, 'loadeddata', 15000))) {
      throw new Error('Video gagal dimuat, coba lagi.');
    }
    const W = v.videoWidth || f.w;
    const H = v.videoHeight || f.h;
    if (!W || !H) throw new Error('Video belum siap, coba lagi.');
    const D = f.dur || v.duration || 0;
    const start = d.start || 0;
    const end = d.end != null ? d.end : Math.min(D || BOT_CFG.maxSec, BOT_CFG.maxSec);
    const len = Math.max(BOT_CFG.minSec, end - start);

    if (actx) {
      try {
        const src = actx.createMediaElementSource(v);
        const dst = actx.createMediaStreamDestination();
        src.connect(dst);
        aTracks = dst.stream.getAudioTracks();
      } catch {
        aTracks = [];
      }
    }
    let sound = false;
    if (aTracks.length) {
      const h = await videoHasAudio(v);
      sound = h !== false;
    }

    const r = d.rect || { x: 0, y: 0, w: 1, h: 1 };
    const sx = r.x * W;
    const sy = r.y * H;
    const sw = r.w * W;
    const sh2 = r.h * H;
    const sc = Math.min(1, (opts.px || BOT_CFG.vidPx) / Math.max(sw, sh2));
    const c = document.createElement('canvas') as CanvasCap;
    c.width = Math.max(2, Math.round((sw * sc) / 2) * 2);
    c.height = Math.max(2, Math.round((sh2 * sc) / 2) * 2);
    const ctx = c.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Kanvas tidak tersedia');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const draw = () => {
      try {
        ctx.drawImage(v, sx, sy, sw, sh2, 0, 0, c.width, c.height);
      } catch {
        // ignore
      }
    };

    vs = c.captureStream!(0);
    let vt = vs.getVideoTracks()[0] as TrackWithReq;
    const manual = Boolean(vt && typeof vt.requestFrame === 'function');
    if (!manual) {
      vs.getTracks().forEach((t) => t.stop());
      vs = c.captureStream!(30);
      vt = vs.getVideoTracks()[0] as TrackWithReq;
    }
    const push = () => {
      draw();
      if (manual && vt.requestFrame) {
        try {
          vt.requestFrame();
        } catch {
          // ignore
        }
      }
    };

    v.pause();
    v.currentTime = start;
    await waitVideoEvent(v, 'seeked', 5000);
    if (v.readyState < 3) await waitVideoEvent(v, 'canplay', 3000);
    push();

    try {
      await v.play();
    } catch {
      v.muted = true;
      sound = false;
      await v.play();
    }

    const tracks = sound ? [vt, ...aTracks] : [vt];
    const pick = (l: string[]) => l.find((m) => MediaRecorder.isTypeSupported(m)) || '';
    const mime = pick(
      sound
        ? ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp9,opus', 'video/webm', 'video/mp4']
        : ['video/webm;codecs=vp8', 'video/webm;codecs=vp9', 'video/webm', 'video/mp4']
    );
    const vbps = opts.vbps || Math.round(Math.min(4e6, Math.max(1.5e6, c.width * c.height * 30 * 0.15)));
    const rec = new MediaRecorder(new MediaStream(tracks), {
      ...(mime ? { mimeType: mime } : {}),
      videoBitsPerSecond: vbps,
      ...(sound ? { audioBitsPerSecond: opts.abps || 128000 } : {}),
    });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => {
      if (e.data && e.data.size) chunks.push(e.data);
    };
    const done = new Promise<void>((ok) => {
      rec.onstop = () => ok();
    });
    rec.start(1000);
    push();

    let stop = false;
    let finish!: () => void;
    let lastT = -1;
    let lastDraw = 0;
    const finished = new Promise<void>((ok) => {
      finish = () => {
        if (!stop) {
          stop = true;
          ok();
        }
      };
    });
    stopAll = () => {
      stop = true;
      try {
        if (rec.state !== 'inactive') rec.stop();
      } catch {
        // ignore
      }
    };
    const guard = window.setTimeout(finish, (len + 15) * 1000);
    const frame = (t: number) => {
      if (stop) return;
      if (t >= end - 0.01 || v.ended) {
        finish();
        return;
      }
      push();
      lastT = t;
      lastDraw = performance.now();
      onProgress(Math.min(1, Math.max(0, (t - start) / len)));
    };
    const hasRvfc = typeof v.requestVideoFrameCallback === 'function';
    if (hasRvfc && v.requestVideoFrameCallback) {
      const cb = (_n: number, m: { mediaTime?: number }) => {
        frame(m?.mediaTime != null ? m.mediaTime : v.currentTime);
        if (!stop && v.requestVideoFrameCallback) v.requestVideoFrameCallback(cb);
      };
      v.requestVideoFrameCallback(cb);
    }
    const raf = () => {
      if (stop) return;
      const t = v.currentTime;
      if (t !== lastT && (!hasRvfc || performance.now() - lastDraw > 120)) frame(t);
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
    v.addEventListener('ended', finish, { once: true });
    v.addEventListener('timeupdate', () => {
      if (v.currentTime >= end - 0.01) finish();
    });

    await finished;
    window.clearTimeout(guard);
    v.pause();
    onProgress(1);
    if (rec.state !== 'inactive') {
      try {
        rec.requestData();
      } catch {
        // ignore
      }
      rec.stop();
    }
    await done;

    const type = (rec.mimeType || mime || 'video/webm').split(';')[0] || 'video/webm';
    const blob = new Blob(chunks, { type });
    if (!blob.size) throw new Error('Hasil rekam video kosong, coba lagi.');
    const ext = /mp4/.test(type) ? 'mp4' : 'webm';
    return {
      file: new File([blob], f.file.name.replace(/\.[^.]+$/, '') + '-edit.' + ext, { type }),
      sound,
    };
  } finally {
    stopAll();
    try {
      v.pause();
    } catch {
      // ignore
    }
    if (vs) vs.getTracks().forEach((t) => t.stop());
    aTracks.forEach((t) => t.stop());
    if (actx) actx.close().catch(() => {});
    v.removeAttribute('src');
    try {
      v.load();
    } catch {
      // ignore
    }
    v.remove();
  }
}

async function cutVideoAuto(
  f: QueuedStickerFile,
  d: StickerEditConfig,
  onProgress: (p: number) => void,
  opts: { px?: number; vbps?: number; abps?: number } = {}
): Promise<{ file: File; sound: boolean }> {
  const w = window as WinWebCodecs;
  if (typeof w.VideoEncoder !== 'undefined' && typeof w.VideoFrame !== 'undefined') {
    try {
      return await cutVideoWebCodecs(f, d, onProgress, opts);
    } catch {
      // fallback MediaRecorder
    }
  }
  return cutVideoMediaRecorder(f, d, onProgress, opts);
}

interface BotLogItem {
  id: number;
  ok: boolean;
  title: string;
  msg: string;
  time: string;
  num: string;
}

interface BotStikerViewProps {
  defaultMode?: 'teks' | 'ch';
}

export function BotStikerView({ defaultMode = 'teks' }: BotStikerViewProps) {
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const [numInput, setNumInput] = useState(() => {
    try {
      return normNum(localStorage.getItem(BKEY) || '');
    } catch {
      return '';
    }
  });
  const [savedNum, setSavedNum] = useState(() => {
    try {
      return normNum(localStorage.getItem(BKEY) || '');
    } catch {
      return '';
    }
  });
  const [numErr, setNumErr] = useState(false);

  const [connStatus, setConnStatus] = useState<boolean | 'wait' | null>(() => (savedNum ? 'wait' : null));
  const [connText, setConnText] = useState(() => (savedNum ? 'Memeriksa...' : 'Nomor belum diisi'));
  const [checkingConn, setCheckingConn] = useState(false);
  const [pairingBusy, setPairingBusy] = useState(false);
  const [pairCodeStr, setPairCodeStr] = useState<string | null>(null);
  const [pairErrMsg, setPairErrMsg] = useState<string | null>(null);
  const [waitText, setWaitText] = useState('Menunggu terhubung...');
  const [waitConnected, setWaitConnected] = useState(false);
  const [rawDetail, setRawDetail] = useState<{ label: string; status: number; body: string } | null>(null);
  const [copiedPair, setCopiedPair] = useState(false);
  const pollTokenRef = useRef(0);

  const [mode, setMode] = useState<'teks' | 'file' | 'ch'>(defaultMode);
  useEffect(() => {
    setMode(defaultMode);
  }, [defaultMode]);

  const [pack, setPack] = useState<{ p: string; a: string }>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem(PKEY) || '{}');
      return { p: String(parsed?.p || ''), a: String(parsed?.a || '') };
    } catch {
      return { p: '', a: '' };
    }
  });

  const updatePack = (next: { p: string; a: string }) => {
    setPack(next);
    try {
      localStorage.setItem(PKEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  // Mode Teks state
  const [stickerType, setStickerType] = useState<string>(BOT_CFG.types[0][0]);
  const [textVal, setTextVal] = useState('');
  const [drake1, setDrake1] = useState('');
  const [drake2, setDrake2] = useState('');
  const [sendTextBusy, setSendTextBusy] = useState(false);
  const [dlTextBusy, setDlTextBusy] = useState(false);

  // Mode Media state
  const [files, setFiles] = useState<QueuedStickerFile[]>([]);
  const filesRef = useRef<QueuedStickerFile[]>([]);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => {
    return () => {
      filesRef.current.forEach((f) => {
        URL.revokeObjectURL(f.url);
        if (f.outUrl) URL.revokeObjectURL(f.outUrl);
      });
    };
  }, []);

  const fileIdRef = useRef(0);
  const [mediaBusy, setMediaBusy] = useState<false | 'send' | 'dl'>(false);
  const [dzOver, setDzOver] = useState(false);

  // Editor modal state
  const [editingFile, setEditingFile] = useState<QueuedStickerFile | null>(null);
  const [draftEd, setDraftEd] = useState<StickerEditConfig | null>(null);
  const [editorRendering, setEditorRendering] = useState(false);
  const [editorRenderText, setEditorRenderText] = useState('Memproses...');
  const [editorRenderPct, setEditorRenderPct] = useState(0);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoCurTime, setVideoCurTime] = useState(0);

  const stageWrapRef = useRef<HTMLDivElement | null>(null);
  const editorImgRef = useRef<HTMLImageElement | null>(null);
  const editorVidRef = useRef<HTMLVideoElement | null>(null);
  const cropDragRef = useRef<{
    handle: string;
    startRect: CropRect;
    box: DOMRect;
    startPt: { x: number; y: number };
  } | null>(null);

  // Mode Saluran state
  const [chLink, setChLink] = useState(() => {
    try {
      return localStorage.getItem(CKEY) || '';
    } catch {
      return '';
    }
  });
  const [chLinkErr, setChLinkErr] = useState(false);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioUrl, setAudioUrl] = useState('');
  const [audioProgress, setAudioProgress] = useState<{ pct: number; cls: '' | 'ok' | 'bad'; text: string } | null>(null);
  const [sendPtt, setSendPtt] = useState(false);
  const [chBusy, setChBusy] = useState(false);
  const [chBusyLabel, setChBusyLabel] = useState('Kirim ke saluran');
  const [audioDzOver, setAudioDzOver] = useState(false);

  // Feedback banner + Riwayat kirim
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [logs, setLogs] = useState<BotLogItem[]>([]);
  const logIdRef = useRef(0);

  const showNotice = useCallback((text: string, ok = true) => {
    setNotice({ text, ok });
  }, []);

  const appendLog = useCallback(
    (ok: boolean, title: string, msg: string, numUsed?: string) => {
      setLogs((prev) => [
        {
          id: ++logIdRef.current,
          ok,
          title,
          msg,
          time: currentClock(':'),
          num: numUsed || savedNum || '-',
        },
        ...prev.slice(0, 29),
      ]);
    },
    [savedNum]
  );

  const inspectRaw = (label: string, o: BotResp) => {
    const body = o.j != null ? JSON.stringify(o.j, null, 2) : String(o.tx || '').slice(0, 2000);
    if (body) setRawDetail({ label, status: o.status, body });
  };

  const checkStatus = useCallback(
    async (targetNum: string, quiet = false): Promise<boolean | null> => {
      if (!targetNum) {
        setConnStatus(null);
        setConnText('Nomor belum diisi');
        return null;
      }
      if (!quiet) {
        setConnStatus('wait');
        setConnText('Memeriksa...');
      }
      try {
        const o = await botGet(BOT_CFG.status, { number: targetNum }, 30000);
        if (!mountedRef.current) return null;
        const c = o.j ? botConn(o.j) : null;
        if (!quiet || c) inspectRaw('status', o);
        const m = bmsg(o.j);
        if (c === true) {
          setConnStatus(true);
          setConnText('Terhubung');
        } else if (c === false) {
          setConnStatus(false);
          setConnText('Belum terhubung');
        } else {
          setConnStatus(o.ok ? null : false);
          setConnText(m || (o.ok ? 'Status tidak diketahui' : `HTTP ${o.status}`));
        }
        return c;
      } catch {
        if (mountedRef.current) {
          setConnStatus(false);
          setConnText('Gagal cek status');
        }
        return null;
      }
    },
    []
  );

  useEffect(() => {
    if (savedNum) {
      checkStatus(savedNum, true);
    }
  }, [savedNum, checkStatus]);

  const handleSaveNum = () => {
    const n = normNum(numInput);
    setNumInput(n);
    if (n.length < 9 || n.length > 15) {
      setNumErr(true);
      showNotice('Nomor WhatsApp tidak valid (9–15 digit).', false);
      return;
    }
    setNumErr(false);
    if (n !== savedNum) {
      setPairCodeStr(null);
      setPairErrMsg(null);
      setRawDetail(null);
    }
    setSavedNum(n);
    try {
      localStorage.setItem(BKEY, n);
    } catch {
      // ignore
    }
    showNotice('Nomor bot disimpan.', true);
    checkStatus(n, false);
  };

  const ensureBotNum = (): string | null => {
    if (savedNum) return savedNum;
    const trimmed = normNum(numInput);
    if (trimmed.length >= 9 && trimmed.length <= 15) {
      setSavedNum(trimmed);
      try {
        localStorage.setItem(BKEY, trimmed);
      } catch {
        // ignore
      }
      return trimmed;
    }
    setNumErr(true);
    showNotice('Isi dan simpan nomor bot terlebih dahulu.', false);
    return null;
  };

  const startPairingPoll = async (targetNum: string) => {
    const token = ++pollTokenRef.current;
    for (let i = 0; i < BOT_CFG.pollMax; i++) {
      await sleepMs(BOT_CFG.pollEvery);
      if (!mountedRef.current || token !== pollTokenRef.current) return;
      const c = await checkStatus(targetNum, true);
      if (!mountedRef.current || token !== pollTokenRef.current) return;
      if (c === true) {
        setWaitConnected(true);
        setWaitText('Terhubung! Sekarang kamu bisa kirim stiker & audio.');
        showNotice('Bot WhatsApp berhasil terhubung!', true);
        return;
      }
    }
    if (mountedRef.current && token === pollTokenRef.current) {
      setWaitText('Belum terhubung. Minta kode baru jika kodenya sudah kedaluwarsa.');
    }
  };

  const handleRequestPairing = async () => {
    const n = ensureBotNum();
    if (!n) return;
    setPairingBusy(true);
    setPairCodeStr(null);
    setPairErrMsg(null);
    setWaitConnected(false);
    setWaitText('Menunggu terhubung...');
    try {
      const o = await botGet(BOT_CFG.pair, { number: n }, 90000);
      if (!mountedRef.current) return;
      inspectRaw('pairing', o);
      const code = o.j ? extractPairCode(o.j) : null;
      const m = bmsg(o.j);
      if (code) {
        setPairCodeStr(code);
        startPairingPoll(n);
      } else {
        const c = o.j ? botConn(o.j) : null;
        setPairErrMsg(
          m ||
            (o.ok
              ? 'Kode pairing tidak ada di respons. Cek detail respons di bawah.'
              : `Gagal meminta kode (HTTP ${o.status})`)
        );
        if (c === true || /sudah|already|connected|terhubung/i.test(m)) {
          checkStatus(n, false);
        }
      }
    } catch (err) {
      if (mountedRef.current) {
        setPairErrMsg(err instanceof Error ? err.message : 'Gagal meminta kode pairing.');
      }
    } finally {
      if (mountedRef.current) setPairingBusy(false);
    }
  };

  const packParams = () => ({
    pack: pack.p.trim() || 'WahyuDevWeb Sticker',
    author: pack.a.trim() || 'WahyuDevWeb',
  });

  // Mode Teks Handlers
  const isDrake = stickerType === 'drakememe';
  const getTextParams = (): Record<string, string> | null => {
    if (isDrake) {
      if (!drake1.trim() || !drake2.trim()) {
        showNotice('Tulis kedua teks Drake Meme terlebih dahulu.', false);
        return null;
      }
      return { text1: drake1.trim(), text2: drake2.trim() };
    }
    if (!textVal.trim()) {
      showNotice('Tulis teks stiker terlebih dahulu.', false);
      return null;
    }
    return { text: textVal.trim() };
  };

  const handleSendTextSticker = async () => {
    const n = ensureBotNum();
    if (!n) return;
    const tp = getTextParams();
    if (!tp) return;
    const summaryText = Object.values(tp).join(' / ');
    setSendTextBusy(true);
    try {
      const o = await botGet(BOT_CFG.send, { session: n, type: stickerType, ...tp, ...packParams() }, 120000);
      if (!mountedRef.current) return;
      const r = judgeResp(o);
      inspectRaw('kirim', o);
      appendLog(r.ok, `Stiker ${stickerType} · "${summaryText}"`, r.msg, n);
      showNotice(r.ok ? 'Stiker terkirim ke WhatsApp!' : r.msg, r.ok);
      if (r.ok) {
        setTextVal('');
        setDrake1('');
        setDrake2('');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengirim stiker.';
      appendLog(false, `Stiker ${stickerType}`, msg, n);
      showNotice(msg, false);
    } finally {
      if (mountedRef.current) setSendTextBusy(false);
    }
  };

  const handleDownloadTextSticker = async () => {
    const tp = getTextParams();
    if (!tp) return;
    setDlTextBusy(true);
    try {
      const o = await botGet(`${BOT_CFG.make}/${stickerType}`, { ...tp, ...packParams(), format: 'json' }, 120000);
      if (!mountedRef.current) return;
      const blob = webpBlobFromResp(o);
      triggerBlobDownload(blob, `stiker-${stickerType}-${Date.now()}.webp`);
      showNotice('Stiker .webp berhasil diunduh.', true);
    } catch (err) {
      if (mountedRef.current) showNotice(err instanceof Error ? err.message : 'Gagal membuat stiker.', false);
    } finally {
      if (mountedRef.current) setDlTextBusy(false);
    }
  };

  // Mode Media Handlers
  const updateQueuedFile = useCallback((id: number, patch: Partial<QueuedStickerFile>) => {
    setFiles((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }, []);

  const removeQueuedFile = (id: number) => {
    if (mediaBusy) return;
    setFiles((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target) {
        URL.revokeObjectURL(target.url);
        if (target.outUrl) URL.revokeObjectURL(target.outUrl);
      }
      return prev.filter((x) => x.id !== id);
    });
  };

  const openEditorFor = (f: QueuedStickerFile) => {
    const copy: StickerEditConfig = JSON.parse(JSON.stringify(f.ed));
    if (f.kind === 'video' && copy.end == null && f.dur) {
      copy.end = Math.min(f.dur, BOT_CFG.maxSec);
    }
    setEditingFile(f);
    setDraftEd(copy);
    setEditorRendering(false);
    setVideoPlaying(false);
    setVideoCurTime(copy.start || 0);
  };

  const addMediaFiles = (fileList: FileList | File[]) => {
    if (mediaBusy) return;
    const arr = Array.from(fileList);
    if (!arr.length) return;
    let skipped = 0;
    const added: QueuedStickerFile[] = [];

    arr.forEach((file) => {
      const type = file.type || '';
      if (!/^(image|video)\//.test(type)) {
        skipped++;
        return;
      }
      if (file.size > BOT_CFG.maxMB * 1048576) {
        showNotice(`${file.name} melebihi batas ${BOT_CFG.maxMB} MB.`, false);
        skipped++;
        return;
      }
      const kind: 'video' | 'gif' | 'image' = type.startsWith('video/')
        ? 'video'
        : type === 'image/gif'
        ? 'gif'
        : 'image';
      const id = ++fileIdRef.current;
      const url = URL.createObjectURL(file);
      const item: QueuedStickerFile = {
        id,
        file,
        type,
        kind,
        url,
        outFile: null,
        outUrl: null,
        sound: null,
        shrunk: false,
        status: '',
        progress: 0,
        statusText: `${fsz(file.size)} · ${kind === 'video' ? 'video' : kind === 'gif' ? 'gif' : 'gambar'}`,
        dur: 0,
        w: 0,
        h: 0,
        ed: defaultEditFor(kind, type, 0),
      };
      added.push(item);

      if (kind === 'video') {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.muted = true;
        v.onloadedmetadata = () => {
          const dur = isFinite(v.duration) ? v.duration : 0;
          const w = v.videoWidth;
          const h = v.videoHeight;
          setFiles((prev) =>
            prev.map((x) => {
              if (x.id !== id) return x;
              const nextEnd = x.ed.end == null && dur ? Math.min(dur, BOT_CFG.maxSec) : x.ed.end;
              return {
                ...x,
                dur,
                w,
                h,
                ed: { ...x.ed, end: nextEnd },
                statusText:
                  `${fsz(x.file.size)} · video${dur ? ` ${sec1(dur)}` : ''}` +
                  (!x.outFile && dur > BOT_CFG.maxSec ? ` · otomatis ${BOT_CFG.maxSec}s pertama` : ''),
              };
            })
          );
        };
        v.src = url;
      } else {
        const im = new Image();
        im.onload = () => {
          updateQueuedFile(id, { w: im.naturalWidth, h: im.naturalHeight });
        };
        im.src = url;
      }
    });

    if (skipped && skipped === arr.length) {
      showNotice('Format file tidak didukung (pilih gambar/video).', false);
    }

    if (added.length) {
      setFiles((prev) => {
        prev.forEach((f) => {
          if (f.status === 'ok') {
            URL.revokeObjectURL(f.url);
            if (f.outUrl) URL.revokeObjectURL(f.outUrl);
          }
        });
        return [...prev.filter((f) => f.status !== 'ok'), ...added];
      });
      if (arr.length === 1 && added[0].kind !== 'gif') {
        openEditorFor(added[0]);
      }
    }
  };

  const shrinkQueuedVideo = async (
    f: QueuedStickerFile,
    onProgress: (p: number) => void
  ): Promise<{ file: File; sound: boolean }> => {
    const d = { ...f.ed };
    const D = f.dur || 0;
    const start = d.start || 0;
    const end = d.end != null ? d.end : Math.min(D || BOT_CFG.maxSec, BOT_CFG.maxSec);
    d.end = end;
    const len = Math.max(BOT_CFG.minSec, end - start);
    const abps = 64000;
    const vbps = Math.round(Math.min(1.2e6, Math.max(2e5, (BOT_CFG.shrinkMB * 1048576 * 8 * 0.85) / len - abps)));
    const r = await cutVideoAuto(f, d, onProgress, { px: 480, vbps, abps });
    const nextUrl = URL.createObjectURL(r.file);
    updateQueuedFile(f.id, {
      outFile: r.file,
      sound: r.sound,
      outUrl: nextUrl,
      shrunk: true,
    });
    return r;
  };

  const prepareMediaFile = async (f: QueuedStickerFile): Promise<File> => {
    if (f.outFile) return f.outFile;
    if (f.kind === 'image' && imgNeedsProcess(f, f.ed)) {
      const png = await convertImageToPng(f, f.ed);
      const nextUrl = URL.createObjectURL(png);
      updateQueuedFile(f.id, { outFile: png, outUrl: nextUrl });
      return png;
    }
    return f.file;
  };

  const handleSendAllStickers = async () => {
    const n = ensureBotNum();
    if (!n || mediaBusy) return;
    const pending = filesRef.current.filter((f) => f.status !== 'ok');
    if (!pending.length) return;
    setMediaBusy('send');
    let okCount = 0;

    for (const f of pending) {
      if (!mountedRef.current) return;
      try {
        updateQueuedFile(f.id, {
          progress: -1,
          status: '',
          statusText: f.kind === 'image' && (f.ed.rect || f.ed.png) ? 'Menyiapkan PNG...' : 'Menyiapkan...',
        });
        const readyFile = await prepareMediaFile(f);
        const up = (fl: File, tag: string) => {
          updateQueuedFile(f.id, { progress: 0, statusText: `${tag}Mengunggah... 0%` });
          return botPostXhr(
            '/bot/sticker/send',
            { session: n, type: 'file', ...packParams() },
            fl,
            {
              mode: 'multipart',
              filename: fl.name,
              mime: fl.type || 'application/octet-stream',
              onProgress: (p) => {
                updateQueuedFile(f.id, {
                  progress: p < 1 ? p : -1,
                  statusText:
                    p >= 1
                      ? `${tag}Memproses stiker...`
                      : `${tag}Mengunggah... ${Math.round(p * 100)}% · ${fsz(fl.size)}`,
                });
              },
            }
          );
        };

        let o = await up(readyFile, '');
        if (!mountedRef.current) return;
        let r = judgeResp(o);
        if (!r.ok && f.kind === 'video' && !f.shrunk && isFileLost(o, r)) {
          let lp = -1;
          updateQueuedFile(f.id, { progress: -1, statusText: 'Mengompres video agar muat...' });
          const shrunk = await shrinkQueuedVideo(f, (x) => {
            const pct = Math.round(x * 100);
            if (pct !== lp) {
              lp = pct;
              updateQueuedFile(f.id, { progress: x, statusText: `Mengompres video ${pct}%` });
            }
          });
          if (!mountedRef.current) return;
          o = await up(shrunk.file, `[kompres ${fsz(shrunk.file.size)}] `);
          if (!mountedRef.current) return;
          r = judgeResp(o);
        }

        if (!r.ok && isFileLost(o, r)) {
          r.msg =
            (o.status === 413 ? 'File terlalu besar untuk server API (413). ' : 'File tidak sampai ke server bot. ') +
            'Coba kompres file atau perkecil durasinya.';
        }

        inspectRaw('kirim', { ...o, j: r.j });
        const extra =
          r.ok && r.j
            ? r.j.music
              ? ' · Stiker musik'
              : typeof r.j.note === 'string' && r.j.note
              ? ` · ${r.j.note}`
              : ''
            : '';
        if (r.ok) okCount++;
        updateQueuedFile(f.id, {
          status: r.ok ? 'ok' : 'err',
          progress: 1,
          statusText: r.ok ? `Terkirim ✓${extra}` : r.msg,
        });
        appendLog(r.ok, `Stiker dari ${f.file.name}`, r.msg + extra, n);
      } catch (err) {
        if (!mountedRef.current) return;
        const msg = err instanceof Error ? err.message : 'Gagal mengirim stiker.';
        updateQueuedFile(f.id, { status: 'err', progress: 1, statusText: msg });
        appendLog(false, `Stiker dari ${f.file.name}`, msg, n);
      }
    }

    if (mountedRef.current) {
      setMediaBusy(false);
      showNotice(
        okCount === pending.length
          ? 'Semua stiker terkirim ke WhatsApp!'
          : `${okCount} dari ${pending.length} stiker berhasil terkirim.`,
        okCount > 0
      );
    }
  };

  const handleDownloadWebpFromFile = async (f: QueuedStickerFile) => {
    if (mediaBusy) return;
    setMediaBusy('dl');
    try {
      updateQueuedFile(f.id, { progress: -1, status: '', statusText: 'Menyiapkan...' });
      const readyFile = await prepareMediaFile(f);
      const up = (fl: File) =>
        botPostXhr(
          '/bot/sticker',
          { format: 'json', ...packParams() },
          fl,
          {
            mode: 'multipart',
            filename: fl.name,
            mime: fl.type || 'application/octet-stream',
            onProgress: (x) =>
              updateQueuedFile(f.id, {
                progress: x < 1 ? x : -1,
                statusText: x < 1 ? `Mengunggah... ${Math.round(x * 100)}%` : 'Membuat stiker...',
              }),
          }
        );

      let o = await up(readyFile);
      if (!mountedRef.current) return;
      const r = judgeResp(o);
      if (!r.ok && f.kind === 'video' && !f.shrunk && isFileLost(o, r)) {
        const shrunk = await shrinkQueuedVideo(f, (x) =>
          updateQueuedFile(f.id, { progress: x, statusText: `Mengompres video ${Math.round(x * 100)}%` })
        );
        if (!mountedRef.current) return;
        o = await up(shrunk.file);
        if (!mountedRef.current) return;
      }
      if (o.net) throw new Error('File tidak sampai ke server. Coba lagi.');
      const blob = webpBlobFromResp(o);
      triggerBlobDownload(blob, f.file.name.replace(/\.[^.]+$/, '') + '.webp');
      updateQueuedFile(f.id, { status: 'ok', progress: 1, statusText: 'Stiker .webp diunduh ✓' });
      showNotice('Stiker .webp berhasil diunduh.', true);
    } catch (err) {
      if (mountedRef.current) {
        const msg = err instanceof Error ? err.message : 'Gagal membuat stiker .webp.';
        updateQueuedFile(f.id, { status: 'err', progress: 1, statusText: msg });
        showNotice(msg, false);
      }
    } finally {
      if (mountedRef.current) setMediaBusy(false);
    }
  };

  // Editor helper actions
  const setEditorAspect = (aspectKey: string) => {
    if (!editingFile || !draftEd || editorRendering) return;
    const w = editingFile.w || editorImgRef.current?.naturalWidth || editorVidRef.current?.videoWidth || 1;
    const h = editingFile.h || editorImgRef.current?.naturalHeight || editorVidRef.current?.videoHeight || 1;
    const a = ratioOf(aspectKey);
    let nextRect: CropRect | null = draftEd.rect;
    if (aspectKey === 'none') {
      nextRect = null;
    } else if (!a) {
      nextRect = draftEd.rect || { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
    } else {
      let rw = 1;
      let rh = w / (a * h);
      if (rh > 1) {
        rh = 1;
        rw = (a * h) / w;
      }
      rw *= 0.9;
      rh *= 0.9;
      nextRect = { x: (1 - rw) / 2, y: (1 - rh) / 2, w: rw, h: rh };
    }
    setDraftEd({
      ...draftEd,
      aspect: aspectKey,
      shape: draftEd.shape && aspectKey !== '1' ? '' : draftEd.shape,
      rect: nextRect,
    });
  };

  const setEditorShape = (sh: '' | 'circle' | 'rounded') => {
    if (!editingFile || !draftEd || editorRendering) return;
    if (sh && draftEd.aspect !== '1') {
      const w = editingFile.w || editorImgRef.current?.naturalWidth || 1;
      const h = editingFile.h || editorImgRef.current?.naturalHeight || 1;
      let rw = 1;
      let rh = w / h;
      if (rh > 1) {
        rh = 1;
        rw = h / w;
      }
      rw *= 0.9;
      rh *= 0.9;
      setDraftEd({
        ...draftEd,
        shape: sh,
        aspect: '1',
        rect: { x: (1 - rw) / 2, y: (1 - rh) / 2, w: rw, h: rh },
      });
    } else {
      setDraftEd({ ...draftEd, shape: sh });
    }
  };

  const handleSaveEditor = async () => {
    if (!editingFile || !draftEd || editorRendering) return;
    const ed: StickerEditConfig = {
      ...draftEd,
      rect: draftEd.rect
        ? {
            x: Math.round(draftEd.rect.x * 1e4) / 1e4,
            y: Math.round(draftEd.rect.y * 1e4) / 1e4,
            w: Math.round(draftEd.rect.w * 1e4) / 1e4,
            h: Math.round(draftEd.rect.h * 1e4) / 1e4,
          }
        : null,
    };

    try {
      if (editingFile.kind === 'video' && vidNeedsProcess(editingFile, ed)) {
        setEditorRendering(true);
        setEditorRenderText('Memproses video 0%');
        setEditorRenderPct(0);
        editorVidRef.current?.pause();
        let lastPct = -1;
        const r = await cutVideoAuto(editingFile, ed, (p) => {
          const pct = Math.round(p * 100);
          if (pct !== lastPct) {
            lastPct = pct;
            setEditorRenderText(`Memproses video ${pct}%`);
            setEditorRenderPct(pct);
          }
        });
        if (!mountedRef.current) return;
        if (editingFile.outUrl) URL.revokeObjectURL(editingFile.outUrl);
        const nextUrl = URL.createObjectURL(r.file);
        updateQueuedFile(editingFile.id, {
          ed,
          outFile: r.file,
          sound: r.sound,
          outUrl: nextUrl,
          shrunk: false,
        });
        showNotice(`Selesai: ${fsz(r.file.size)} · ${r.sound ? 'bersuara' : 'tanpa suara'}`, true);
      } else if (editingFile.kind === 'image' && imgNeedsProcess(editingFile, ed)) {
        setEditorRendering(true);
        setEditorRenderText('Membuat PNG...');
        setEditorRenderPct(65);
        const png = await convertImageToPng(editingFile, ed);
        if (!mountedRef.current) return;
        if (editingFile.outUrl) URL.revokeObjectURL(editingFile.outUrl);
        const nextUrl = URL.createObjectURL(png);
        updateQueuedFile(editingFile.id, {
          ed,
          outFile: png,
          sound: null,
          outUrl: nextUrl,
        });
        showNotice(`Selesai: ${fsz(png.size)} · PNG siap kirim`, true);
      } else {
        if (editingFile.outUrl) URL.revokeObjectURL(editingFile.outUrl);
        updateQueuedFile(editingFile.id, { ed, outFile: null, sound: null, outUrl: null });
        showNotice('Pengaturan stiker disimpan.', true);
      }
      setEditingFile(null);
      setDraftEd(null);
    } catch (err) {
      setEditorRendering(false);
      showNotice(err instanceof Error ? err.message : 'Gagal memproses media.', false);
    }
  };

  // Mode Saluran Handlers
  const pickChannelAudio = (file: File | undefined | null) => {
    if (chBusy || !file) return;
    if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|aac|ogg|opus|wav|flac)$/i.test(file.name)) {
      showNotice('Pilih berkas audio yang didukung (MP3, M4A, OGG, WAV).', false);
      return;
    }
    if (file.size > BOT_CFG.audioMB * 1048576) {
      showNotice(`Ukuran audio melebihi batas ${BOT_CFG.audioMB} MB.`, false);
      return;
    }
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioFile(file);
    setAudioUrl(URL.createObjectURL(file));
    setAudioProgress(null);
  };

  const clearChannelAudio = () => {
    if (chBusy) return;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioFile(null);
    setAudioUrl('');
    setAudioProgress(null);
  };

  const handlePasteChannelLink = async () => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt) {
        setChLink(txt.trim());
        setChLinkErr(false);
        showNotice('Link saluran ditempel.', true);
      }
    } catch {
      showNotice('Tempel manual ke kolom link saluran.', false);
    }
  };

  const handleSendToChannel = async () => {
    const n = ensureBotNum();
    if (!n || chBusy || !audioFile) return;
    const ch = chLink.trim();
    if (!/whatsapp\.com\/channel\/[\w-]+|^\d+@newsletter$|^[\w-]{10,}$/i.test(ch)) {
      setChLinkErr(true);
      showNotice('Isi link saluran WhatsApp yang valid.', false);
      return;
    }
    setChLinkErr(false);
    try {
      localStorage.setItem(CKEY, ch);
    } catch {
      // ignore
    }

    const origName = audioFile.name;
    const src = audioFile;
    setChBusy(true);
    setChBusyLabel('Mengonversi...');
    let up: File = src;
    let note = '';
    let sent = false;
    let finalMsg = '';

    if (!isOggFile(src)) {
      setAudioProgress({ pct: 0, cls: '', text: 'Mengonversi ke OGG... 0%' });
      try {
        up = await encodeAudioToOgg(src, {
          mono: sendPtt,
          onProgress: (p) =>
            setAudioProgress({ pct: Math.round(p * 100), cls: '', text: `Mengonversi ke OGG... ${Math.round(p * 100)}%` }),
        });
        note = ` (OGG ${fsz(up.size)})`;
      } catch (err) {
        up = src;
        note = ` (konversi OGG gagal: ${err instanceof Error ? err.message : 'err'}, file asli dikirim)`;
      }
      if (!mountedRef.current) return;
    }

    setChBusyLabel('Mengirim...');
    setAudioProgress({ pct: 0, cls: '', text: 'Mengunggah... 0%' });
    const onp = (p: number) =>
      setAudioProgress({
        pct: p < 1 ? Math.round(p * 100) : -1,
        cls: '',
        text: p < 1 ? `Mengunggah... ${Math.round(p * 100)}%` : 'Mengirim ke saluran...',
      });

    const baseParams: Record<string, string> = { session: n, channel: ch };
    if (sendPtt) baseParams.ptt = '1';

    const attempts: Array<() => Promise<BotResp>> = [
      () =>
        botPostXhr('/bot/tochannel', baseParams, up, {
          mode: 'multipart',
          filename: up.name,
          mime: up.type || 'audio/ogg',
          onProgress: onp,
        }),
      () =>
        botPostXhr('/bot/tochannel', baseParams, up, {
          mode: 'raw',
          filename: up.name,
          mime: up.type || 'audio/ogg',
          onProgress: onp,
        }),
      async () =>
        botPostXhr(
          '/bot/tochannel',
          baseParams,
          JSON.stringify({ session: n, channel: ch, ptt: sendPtt ? 1 : 0, file: await fileToBase64(up) }),
          { mode: 'json', filename: up.name, mime: 'application/json', onProgress: onp }
        ),
    ];

    const missFile = (msg: string) =>
      /file (audio )?(wajib|kosong|tidak ada|tidak diterima)|no file|missing file/i.test(msg);

    let lastO: BotResp | null = null;
    let lastR: ReturnType<typeof judgeResp> | null = null;
    try {
      for (const runAttempt of attempts) {
        lastO = await runAttempt();
        if (!mountedRef.current) return;
        lastR = judgeResp(lastO);
        if (lastR.ok || lastO.net || lastO.status === 0 || !missFile(lastR.msg)) break;
        setAudioProgress({ pct: -1, cls: '', text: 'Server belum menerima file, mencoba metode lain...' });
      }
      if (lastO && lastR) {
        inspectRaw('saluran', { ...lastO, j: lastR.j });
        sent = Boolean(lastR.ok && lastR.j);
        if (sent) {
          const cn = bfsFind(lastR.j, ['name']);
          const confirmed = bfsFind(lastR.j, ['confirmed']);
          finalMsg =
            `Terkirim ke ${typeof cn === 'string' ? cn : 'saluran'}` +
            (confirmed === false ? ' (belum dikonfirmasi WhatsApp, cek salurannya)' : '') +
            note;
        } else if (lastR.ok) {
          finalMsg = 'Respons server kosong, cek salurannya secara langsung.';
        } else {
          finalMsg =
            lastR.msg +
            (missFile(lastR.msg) ? ' — server tetap tidak menerima file.' : '');
        }
      } else {
        finalMsg = 'Tidak ada respons dari server.';
      }
    } catch (err) {
      finalMsg = err instanceof Error ? err.message : 'Koneksi putus saat mengirim audio.';
    }

    if (!mountedRef.current) return;
    setChBusy(false);
    setChBusyLabel('Kirim ke saluran');
    setAudioProgress({ pct: 100, cls: sent ? 'ok' : 'bad', text: finalMsg });
    appendLog(sent, `MP3 ke saluran · ${origName}`, finalMsg, n);
    showNotice(finalMsg, sent);
  };

  // Computed helpers for media chips
  const getChips = (f: QueuedStickerFile): string[] => {
    const e = f.ed;
    const out: string[] = [];
    if (f.kind === 'video' && f.dur && (e.start > 0.05 || (e.end != null && e.end < Math.min(f.dur, BOT_CFG.maxSec) - 0.15))) {
      out.push(`Potong ${sec1(e.start)} – ${sec1(e.end || Math.min(f.dur, BOT_CFG.maxSec))}`);
    }
    if (e.rect) {
      out.push(`Crop ${(ASPECTS.find((a) => a[0] === e.aspect) || ['', 'Bebas'])[1]}`);
    }
    if (f.kind === 'image' && e.png && f.type !== 'image/png') {
      out.push(`${(f.type.split('/')[1] || 'IMG').toUpperCase().replace('JPEG', 'JPG')} → PNG`);
    }
    if (e.shape) out.push(e.shape === 'circle' ? 'Lingkaran' : 'Rounded');
    if (f.kind === 'video') {
      out.push(f.outFile && f.sound === false && e.music ? 'Video tanpa suara' : e.music ? 'Dengan musik' : 'Tanpa suara');
    }
    if (f.outFile) {
      out.push(`${f.shrunk ? '✓ Dikompres · ' : '✓ Siap kirim · '}${fsz(f.outFile.size)}`);
    }
    return out;
  };

  const livePreviewFontSize = (() => {
    const v = textVal || 'halo WahyuDevWeb';
    const n = Math.max(1, v.length);
    return `${Math.max(14, Math.min(54, Math.floor((200 / Math.sqrt(n)) * 1.1)))}px`;
  })();

  const pendingSendCount = files.filter((f) => f.status !== 'ok').length;

  return (
    <div className="space-y-5">
      {notice && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 p-3 border-2 text-xs font-bold ${
            notice.ok
              ? 'border-[#10B981]/60 bg-[#0F7B53]/15 text-[#34D399]'
              : 'border-[#00D4FF]/70 bg-[#0077FF]/15 text-[#38BDF8]'
          }`}
        >
          <span className="break-words">{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="p-1 hover:bg-white/10 cursor-pointer"
            aria-label="Tutup pemberitahuan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* STEP 1: NOMOR BOT */}
      <div className="border-2 border-[#2B3444] bg-[#161B25] p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-6 h-6 bg-[#0077FF] text-white font-display text-xs flex items-center justify-center shrink-0">
            1
          </span>
          <h4 className="font-display text-base uppercase tracking-wider text-[#E4E8F0]">Nomor Bot WhatsApp</h4>
        </div>
        <label htmlFor="bot-num-input" className="block text-[11px] font-bold uppercase tracking-wider text-[#8993A6]">
          Masukkan nomor kamu yang jadi bot
        </label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="bot-num-input"
            type="tel"
            inputMode="numeric"
            value={numInput}
            onChange={(e) => {
              setNumInput(e.target.value);
              setNumErr(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleSaveNum();
              }
            }}
            placeholder="6281234567890"
            className={`manga-input flex-1 px-3 py-2 text-sm font-mono ${numErr ? '!border-[#00D4FF]' : ''}`}
          />
          <button
            type="button"
            onClick={handleSaveNum}
            className="manga-btn-ink manga-tap px-4 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Simpan</span>
          </button>
        </div>
        <p className="text-[11px] text-[#8993A6] leading-relaxed">
          Format internasional tanpa <strong className="text-[#E4E8F0]">+</strong> (awalan 0 otomatis menjadi 62). Nomor ini dipakai sebagai{' '}
          <strong className="text-[#E4E8F0]">session</strong>. Stiker dikirim ke chat WhatsApp nomor tersebut; untuk Saluran, nomor ini harus menjadi
          admin saluran.
        </p>
      </div>

      {/* STEP 2: HUBUNGKAN */}
      <div className="border-2 border-[#2B3444] bg-[#161B25] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-6 h-6 bg-[#0077FF] text-white font-display text-xs flex items-center justify-center shrink-0">
              2
            </span>
            <h4 className="font-display text-base uppercase tracking-wider text-[#E4E8F0]">Hubungkan Bot</h4>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 border-2 border-[#2B3444] text-[11px] font-bold ${
              connStatus === true
                ? 'bg-[#0F7B53]/20 text-[#34D399]'
                : connStatus === false
                ? 'bg-[#0077FF]/20 text-[#38BDF8]'
                : connStatus === 'wait'
                ? 'bg-[#F59E0B]/20 text-[#FBBF24]'
                : 'bg-[#131720] text-[#8993A6]'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                connStatus === true
                  ? 'bg-[#34D399]'
                  : connStatus === false
                  ? 'bg-[#38BDF8]'
                  : connStatus === 'wait'
                  ? 'bg-[#FBBF24] animate-pulse'
                  : 'bg-[#8993A6]'
              }`}
            />
            <span>{connText}</span>
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={checkingConn}
            onClick={async () => {
              const n = ensureBotNum();
              if (!n) return;
              setCheckingConn(true);
              const c = await checkStatus(n, false);
              if (mountedRef.current) {
                setCheckingConn(false);
                if (c === true) showNotice('Bot terhubung!', true);
              }
            }}
            className="manga-btn-paper manga-tap px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingConn ? 'animate-spin' : ''}`} />
            <span>Cek status</span>
          </button>

          <button
            type="button"
            disabled={pairingBusy}
            onClick={handleRequestPairing}
            className="manga-btn-paper manga-tap px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{pairingBusy ? 'Meminta kode...' : 'Minta kode pairing'}</span>
          </button>
        </div>

        {pairCodeStr && (
          <div className="border-2 border-[#2B3444] bg-[#131720] p-4 space-y-3 text-center">
            <p className="text-xs text-[#8993A6]">
              Kode pairing untuk <strong className="text-[#E4E8F0]">+{savedNum}</strong>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {pairCodeStr
                .replace('-', '')
                .split('')
                .map((ch, idx) => (
                  <React.Fragment key={idx}>
                    {idx === 4 && <span className="font-display text-xl text-[#8993A6] px-1">–</span>}
                    <span className="w-8 h-10 border-2 border-[#2B3444] bg-[#191F2A] text-[#E4E8F0] font-display text-lg flex items-center justify-center shadow-[2px_2px_0_#05070A]">
                      {ch}
                    </span>
                  </React.Fragment>
                ))}
            </div>
            <div>
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(pairCodeStr);
                    setCopiedPair(true);
                    window.setTimeout(() => setCopiedPair(false), 1800);
                  } catch {
                    showNotice('Salin manual kode pairing di atas.', false);
                  }
                }}
                className="manga-btn-paper manga-tap px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPair ? <Check className="w-3.5 h-3.5 text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedPair ? 'Tersalin' : 'Salin kode'}</span>
              </button>
            </div>
            <div className="text-left text-xs text-[#BFC6D4] bg-[#0C0F14] border border-[#2B3444] p-3">
              <p className="font-bold text-[#E4E8F0] mb-1">Cara menautkan:</p>
              <ol className="list-decimal list-inside space-y-0.5">
                <li>Buka WhatsApp di HP nomor bot.</li>
                <li>
                  Ketuk <strong className="text-[#E4E8F0]">⋮ / Setelan → Perangkat tertaut → Tautkan perangkat</strong>.
                </li>
                <li>
                  Pilih <strong className="text-[#E4E8F0]">Tautkan dengan nomor telepon saja</strong>.
                </li>
                <li>Masukkan 8 karakter kode di atas.</li>
              </ol>
            </div>
            <p className={`text-xs font-bold ${waitConnected ? 'text-[#34D399]' : 'text-[#8993A6]'}`}>{waitText}</p>
          </div>
        )}

        {pairErrMsg && (
          <div className="border-2 border-[#00D4FF] bg-[#0077FF]/15 p-3 text-xs font-bold text-[#38BDF8] break-words">
            {pairErrMsg}
          </div>
        )}

        {rawDetail && (
          <details className="border border-[#2B3444] bg-[#131720]">
            <summary className="px-3 py-2 text-[11px] font-bold uppercase tracking-wider text-[#E4E8F0] cursor-pointer flex items-center justify-between gap-2">
              <span>
                Respons terakhir · {rawDetail.label} (HTTP {rawDetail.status})
              </span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" />
            </summary>
            <pre className="p-3 text-[11px] font-mono bg-[#0A0A0A] text-[#E4E8F0] overflow-x-auto max-h-56 whitespace-pre-wrap break-words">
              {rawDetail.body}
            </pre>
          </details>
        )}
      </div>

      {/* STEP 3: KIRIM STIKER / SALURAN */}
      <div className="border-2 border-[#2B3444] bg-[#161B25] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="w-6 h-6 bg-[#0077FF] text-white font-display text-xs flex items-center justify-center shrink-0">
            3
          </span>
          <h4 className="font-display text-base uppercase tracking-wider text-[#E4E8F0]">
            {mode === 'ch' ? 'Kirim MP3 ke Saluran' : 'Kirim Stiker WhatsApp'}
          </h4>
        </div>

        {/* 3 Mode Switcher */}
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => setMode('teks')}
            className={`manga-tap py-2 px-2 border-2 border-[#2B3444] font-display text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'teks'
                ? 'bg-[#0077FF] text-white shadow-[3px_3px_0_#05070A]'
                : 'bg-[#131720] text-[#E4E8F0] hover:bg-[#191F2A]'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>Teks</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('file')}
            className={`manga-tap py-2 px-2 border-2 border-[#2B3444] font-display text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'file'
                ? 'bg-[#0077FF] text-white shadow-[3px_3px_0_#05070A]'
                : 'bg-[#131720] text-[#E4E8F0] hover:bg-[#191F2A]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Media</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('ch')}
            className={`manga-tap py-2 px-2 border-2 border-[#2B3444] font-display text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer ${
              mode === 'ch'
                ? 'bg-[#0077FF] text-white shadow-[3px_3px_0_#05070A]'
                : 'bg-[#131720] text-[#E4E8F0] hover:bg-[#191F2A]'
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>Saluran</span>
          </button>
        </div>

        {/* Pack & Author (for Teks & Media) */}
        {mode !== 'ch' && (
          <details className="border border-[#2B3444] bg-[#131720]">
            <summary className="px-3 py-2 text-xs font-bold text-[#E4E8F0] cursor-pointer">
              Nama pack &amp; author stiker (opsional)
            </summary>
            <div className="p-3 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                maxLength={64}
                value={pack.p}
                onChange={(e) => updatePack({ ...pack, p: e.target.value })}
                placeholder="Nama Pack (contoh: WahyuDevWeb Sticker)"
                className="manga-input px-3 py-2 text-xs"
              />
              <input
                type="text"
                maxLength={64}
                value={pack.a}
                onChange={(e) => updatePack({ ...pack, a: e.target.value })}
                placeholder="Author (contoh: WahyuDevWeb)"
                className="manga-input px-3 py-2 text-xs"
              />
            </div>
          </details>
        )}

        {/* MODE TEKS */}
        {mode === 'teks' && (
          <div className="space-y-3">
            {!isDrake ? (
              <div className="border-2 border-[#2B3444] bg-white min-h-[120px] p-4 flex items-center justify-center text-center">
                <span
                  style={{ fontSize: livePreviewFontSize }}
                  className="font-bold text-[#0A0A0A] leading-tight break-words"
                >
                  {textVal || 'halo WahyuDevWeb'}
                </span>
              </div>
            ) : (
              <div className="border-2 border-[#2B3444] bg-white grid grid-cols-2 divide-x-2 divide-[#0A0A0A]">
                <div className="p-3 space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#38BDF8]">
                    <X className="w-3 h-3" /> Ditolak
                  </span>
                  <p className="text-sm font-bold text-[#0A0A0A] break-words">{drake1 || 'beli stiker'}</p>
                </div>
                <div className="p-3 space-y-1">
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-[#0F7B53]">
                    <Check className="w-3 h-3" /> Disukai
                  </span>
                  <p className="text-sm font-bold text-[#0A0A0A] break-words">{drake2 || 'bikin sendiri'}</p>
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8993A6] mb-1">
                Tipe stiker
              </label>
              <select
                value={stickerType}
                onChange={(e) => setStickerType(e.target.value)}
                className="manga-input w-full px-3 py-2 text-sm font-semibold"
              >
                {BOT_CFG.types.map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            {!isDrake ? (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-[#8993A6]">Teks</label>
                  <span className="text-[11px] font-mono text-[#8993A6]">
                    {textVal.length}/{BOT_CFG.maxText}
                  </span>
                </div>
                <textarea
                  rows={3}
                  maxLength={BOT_CFG.maxText}
                  value={textVal}
                  onChange={(e) => setTextVal(e.target.value)}
                  placeholder="halo WahyuDevWeb"
                  className="manga-input w-full px-3 py-2 text-sm"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8993A6] mb-1">
                    Teks atas (ditolak)
                  </label>
                  <input
                    type="text"
                    maxLength={BOT_CFG.maxText}
                    value={drake1}
                    onChange={(e) => setDrake1(e.target.value)}
                    placeholder="beli stiker"
                    className="manga-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8993A6] mb-1">
                    Teks bawah (disukai)
                  </label>
                  <input
                    type="text"
                    maxLength={BOT_CFG.maxText}
                    value={drake2}
                    onChange={(e) => setDrake2(e.target.value)}
                    placeholder="bikin sendiri"
                    className="manga-input w-full px-3 py-2 text-sm"
                  />
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-2">
              <button
                type="button"
                disabled={sendTextBusy || dlTextBusy}
                onClick={handleSendTextSticker}
                className="manga-btn-crimson manga-tap flex-1 py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-4 h-4" />
                <span>{sendTextBusy ? 'Mengirim ke WhatsApp...' : 'Kirim ke WhatsApp'}</span>
              </button>
              <button
                type="button"
                disabled={sendTextBusy || dlTextBusy}
                onClick={handleDownloadTextSticker}
                className="manga-btn-paper manga-tap py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                <span>{dlTextBusy ? 'Membuat .webp...' : 'Unduh stiker (.webp)'}</span>
              </button>
            </div>
          </div>
        )}

        {/* MODE MEDIA */}
        {mode === 'file' && (
          <div className="space-y-3">
            <label
              onDragEnter={(e) => {
                e.preventDefault();
                setDzOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDzOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setDzOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setDzOver(false);
                addMediaFiles(e.dataTransfer.files);
              }}
              className={`block border-2 border-dashed border-[#2B3444] p-5 text-center cursor-pointer transition-colors ${
                dzOver ? 'bg-[#0077FF]/15 border-[#00D4FF]' : 'bg-[#131720] hover:bg-[#191F2A]'
              }`}
            >
              <input
                type="file"
                multiple
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files) addMediaFiles(e.target.files);
                  e.target.value = '';
                }}
              />
              <div className="w-11 h-11 mx-auto mb-2 border-2 border-[#2B3444] bg-[#161B25] flex items-center justify-center">
                <Sticker className="w-5 h-5 text-[#00D4FF]" />
              </div>
              <p className="text-sm font-bold text-[#E4E8F0]">
                Seret &amp; lepas file di sini, atau <span className="underline text-[#38BDF8]">pilih gambar / video</span>
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-bold uppercase text-[#8993A6]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#2B3444] bg-[#161B25]">
                  <ImageIcon className="w-3 h-3" /> PNG · JPG · WEBP · GIF
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#2B3444] bg-[#161B25]">
                  <Film className="w-3 h-3" /> MP4 · WEBM
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#2B3444] bg-[#161B25]">
                  <HardDrive className="w-3 h-3" /> Maks. {BOT_CFG.maxMB} MB
                </span>
              </div>
            </label>

            <p className="text-[11px] text-[#8993A6] text-center">
              Ketuk <strong className="text-[#E4E8F0]">Edit</strong> untuk crop, potong durasi video (maks {BOT_CFG.maxSec} detik), atau ubah ke PNG.
              Video bersuara otomatis dikirim menjadi stiker musik.
            </p>

            {files.length > 0 && (
              <div className="space-y-2.5">
                {files.map((f) => {
                  const chips = getChips(f);
                  const previewUrl = f.outUrl || f.url;
                  const showDur =
                    f.kind === 'video' ? (f.outFile && f.ed.end != null ? f.ed.end - f.ed.start : f.dur) : 0;
                  return (
                    <div key={f.id} className="border-2 border-[#2B3444] bg-[#131720] p-3 space-y-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="relative w-14 h-14 border border-[#2B3444] bg-[#0C0F14] shrink-0 overflow-hidden">
                          {f.kind === 'video' ? (
                            <video
                              src={`${previewUrl}${f.outUrl ? '' : '#t=0.1'}`}
                              muted
                              playsInline
                              preload="metadata"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <img src={previewUrl} alt="" className="w-full h-full object-cover" />
                          )}
                          {f.kind === 'video' && showDur > 0 && (
                            <span className="absolute bottom-0 right-0 bg-[#0A0A0A] text-white text-[9px] font-mono px-1">
                              {sec1(Math.min(showDur, BOT_CFG.maxSec))}
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-[140px]">
                          <p className="text-xs font-bold text-[#E4E8F0] break-all">{f.file.name}</p>
                          <p
                            className={`text-[11px] font-medium break-words ${
                              f.status === 'ok'
                                ? 'text-[#34D399] font-bold'
                                : f.status === 'err'
                                ? 'text-[#38BDF8] font-bold'
                                : 'text-[#8993A6]'
                            }`}
                          >
                            {f.statusText}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {f.kind !== 'gif' && (
                            <button
                              type="button"
                              disabled={Boolean(mediaBusy)}
                              onClick={() => openEditorFor(f)}
                              className="manga-btn-paper manga-tap px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                            >
                              <Crop className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={Boolean(mediaBusy)}
                            onClick={() => handleDownloadWebpFromFile(f)}
                            title="Unduh .webp"
                            className="manga-btn-paper manga-tap px-2.5 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>.webp</span>
                          </button>
                          <button
                            type="button"
                            disabled={Boolean(mediaBusy)}
                            onClick={() => removeQueuedFile(f.id)}
                            aria-label="Hapus file"
                            className="manga-btn-paper manga-tap p-1.5 text-[#38BDF8] cursor-pointer disabled:opacity-50"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {chips.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {chips.map((c, idx) => (
                            <span
                              key={idx}
                              className={`px-2 py-0.5 text-[10px] font-bold border border-[#2B3444] ${
                                c.startsWith('✓') ? 'bg-[#0F7B53]/20 text-[#34D399]' : 'bg-[#191F2A] text-[#E4E8F0]'
                              }`}
                            >
                              {c}
                            </span>
                          ))}
                        </div>
                      )}

                      {f.progress !== 0 && (
                        <div className="h-1.5 w-full bg-[#0C0F14] border border-[#2B3444] overflow-hidden">
                          <div
                            className={`h-full transition-all duration-150 ${
                              f.status === 'ok'
                                ? 'bg-[#34D399]'
                                : f.status === 'err'
                                ? 'bg-[#38BDF8]'
                                : f.progress < 0
                                ? 'bg-[#0077FF] animate-pulse w-2/3'
                                : 'bg-[#E4E8F0]'
                            }`}
                            style={f.progress >= 0 ? { width: `${Math.round(f.progress * 100)}%` } : undefined}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="button"
              disabled={Boolean(mediaBusy) || pendingSendCount === 0}
              onClick={handleSendAllStickers}
              className="manga-btn-crimson manga-tap w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
              <span>
                {mediaBusy === 'dl'
                  ? 'Membuat stiker...'
                  : mediaBusy === 'send'
                  ? 'Mengirim...'
                  : `Kirim ${pendingSendCount > 1 ? `${pendingSendCount} stiker` : 'stiker'}`}
              </span>
            </button>
          </div>
        )}

        {/* MODE SALURAN (MP3 TO CHANNEL) */}
        {mode === 'ch' && (
          <div className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#8993A6] mb-1">
                Link saluran WhatsApp
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={chLink}
                  onChange={(e) => {
                    setChLink(e.target.value);
                    setChLinkErr(false);
                  }}
                  placeholder="https://whatsapp.com/channel/..."
                  autoCapitalize="off"
                  spellCheck={false}
                  className={`manga-input flex-1 px-3 py-2 text-sm ${chLinkErr ? '!border-[#00D4FF]' : ''}`}
                />
                <button
                  type="button"
                  onClick={handlePasteChannelLink}
                  className="manga-btn-paper manga-tap px-3 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Tempel</span>
                </button>
              </div>
            </div>

            <label
              onDragEnter={(e) => {
                e.preventDefault();
                setAudioDzOver(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setAudioDzOver(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                setAudioDzOver(false);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setAudioDzOver(false);
                pickChannelAudio(e.dataTransfer.files[0]);
              }}
              className={`block border-2 border-dashed border-[#2B3444] p-5 text-center cursor-pointer transition-colors ${
                audioDzOver ? 'bg-[#0077FF]/15 border-[#00D4FF]' : 'bg-[#131720] hover:bg-[#191F2A]'
              }`}
            >
              <input
                type="file"
                accept="audio/*,.mp3,.m4a,.ogg,.opus,.wav"
                className="hidden"
                onChange={(e) => {
                  pickChannelAudio(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <div className="w-11 h-11 mx-auto mb-2 border-2 border-[#2B3444] bg-[#161B25] flex items-center justify-center">
                <Music className="w-5 h-5 text-[#00D4FF]" />
              </div>
              <p className="text-sm font-bold text-[#E4E8F0]">
                Seret &amp; lepas MP3 di sini, atau <span className="underline text-[#38BDF8]">pilih berkas audio</span>
              </p>
              <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-bold uppercase text-[#8993A6]">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#2B3444] bg-[#161B25]">
                  <Headphones className="w-3 h-3" /> MP3 · M4A · OGG · WAV
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[#2B3444] bg-[#161B25]">
                  <HardDrive className="w-3 h-3" /> Maks. {BOT_CFG.audioMB} MB
                </span>
              </div>
            </label>

            {audioFile && (
              <div className="border-2 border-[#2B3444] bg-[#131720] p-3 space-y-2">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="w-10 h-10 border border-[#2B3444] bg-[#161B25] flex items-center justify-center shrink-0">
                    <Music className="w-5 h-5 text-[#00D4FF]" />
                  </div>
                  <div className="flex-1 min-w-[140px]">
                    <p className="text-xs font-bold text-[#E4E8F0] break-all">{audioFile.name}</p>
                    <p className="text-[11px] text-[#8993A6]">{fsz(audioFile.size)}</p>
                  </div>
                  <button
                    type="button"
                    disabled={chBusy}
                    onClick={clearChannelAudio}
                    className="manga-btn-paper manga-tap p-1.5 text-[#38BDF8] cursor-pointer disabled:opacity-50"
                    aria-label="Hapus audio"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {audioUrl && <audio controls preload="metadata" src={audioUrl} className="w-full" />}
                {audioProgress && (
                  <div className="space-y-1">
                    <p
                      className={`text-xs font-bold break-words ${
                        audioProgress.cls === 'ok'
                          ? 'text-[#34D399]'
                          : audioProgress.cls === 'bad'
                          ? 'text-[#38BDF8]'
                          : 'text-[#8993A6]'
                      }`}
                    >
                      {audioProgress.text}
                    </p>
                    <div className="h-1.5 w-full bg-[#0C0F14] border border-[#2B3444] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-150 ${
                          audioProgress.cls === 'ok'
                            ? 'bg-[#34D399]'
                            : audioProgress.cls === 'bad'
                            ? 'bg-[#38BDF8]'
                            : audioProgress.pct < 0
                            ? 'bg-[#0077FF] animate-pulse w-2/3'
                            : 'bg-[#E4E8F0]'
                        }`}
                        style={audioProgress.pct >= 0 ? { width: `${audioProgress.pct}%` } : undefined}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            <label className="flex items-start gap-3 border-2 border-[#2B3444] bg-[#131720] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={sendPtt}
                onChange={(e) => setSendPtt(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#00D4FF]"
              />
              <div>
                <p className="text-xs font-bold text-[#E4E8F0]">Kirim sebagai voice note</p>
                <p className="text-[11px] text-[#8993A6]">
                  Jika tidak dicentang, dikirim sebagai file audio biasa. MP3 otomatis dikonversi ke OGG Opus sebelum dikirim.
                </p>
              </div>
            </label>

            <button
              type="button"
              disabled={chBusy || !audioFile}
              onClick={handleSendToChannel}
              className="manga-btn-crimson manga-tap w-full py-2.5 px-4 text-xs inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-45"
            >
              <Send className="w-4 h-4" />
              <span>{chBusyLabel}</span>
            </button>
          </div>
        )}
      </div>

      {/* RIWAYAT KIRIM */}
      <div className="space-y-2.5">
        <h4 className="font-display text-sm uppercase tracking-wider text-[#E4E8F0]">Riwayat kirim</h4>
        {logs.length === 0 ? (
          <p className="text-xs text-[#8993A6]">Belum ada riwayat pengiriman pada sesi ini.</p>
        ) : (
          <div className="space-y-2">
            {logs.map((lg) => (
              <div
                key={lg.id}
                className={`border-2 border-[#2B3444] p-3 flex items-start gap-2.5 ${
                  lg.ok ? 'bg-[#0F7B53]/15' : 'bg-[#0077FF]/15'
                }`}
              >
                {lg.ok ? (
                  <Check className="w-4 h-4 text-[#34D399] shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[#E4E8F0] break-words">{lg.title}</p>
                  <p className="text-[11px] text-[#8993A6] break-words">
                    {lg.time} · +{lg.num} · {lg.msg}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODAL EDITOR MEDIA (CROP / DURASI / PNG) */}
      {editingFile && draftEd && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Edit stiker"
        >
          <div className="bg-[#131720] border-2 border-[#2B3444] shadow-[8px_8px_0_#05070A] w-full max-w-2xl max-h-[92vh] flex flex-col">
            <div className="p-3.5 border-b-2 border-[#2B3444] bg-[#161B25] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 border-2 border-[#2B3444] bg-[#131720] flex items-center justify-center shrink-0">
                  <Crop className="w-4 h-4 text-[#00D4FF]" />
                </div>
                <div className="min-w-0">
                  <p className="font-display text-sm uppercase tracking-wider text-[#E4E8F0]">Edit Stiker</p>
                  <p className="text-[11px] text-[#8993A6] break-all">{editingFile.file.name}</p>
                </div>
              </div>
              <button
                type="button"
                disabled={editorRendering}
                onClick={() => {
                  editorVidRef.current?.pause();
                  setEditingFile(null);
                  setDraftEd(null);
                }}
                className="manga-btn-paper manga-tap p-1.5 cursor-pointer disabled:opacity-40"
                aria-label="Tutup editor"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {/* Stage Preview & Crop Overlay */}
              <div className="relative bg-[#0A0A0A] border-2 border-[#2B3444] flex items-center justify-center min-h-[220px] max-h-[340px] overflow-hidden select-none">
                <div ref={stageWrapRef} className="relative inline-block max-w-full max-h-[320px]">
                  {editingFile.kind === 'video' ? (
                    <video
                      ref={editorVidRef}
                      src={editingFile.url}
                      playsInline
                      preload="auto"
                      className="max-h-[320px] w-auto block"
                      onLoadedMetadata={(e) => {
                        const v = e.currentTarget;
                        const D = editingFile.dur || (isFinite(v.duration) ? v.duration : 0);
                        if (D && (!editingFile.dur || !editingFile.w)) {
                          updateQueuedFile(editingFile.id, {
                            dur: D,
                            w: v.videoWidth,
                            h: v.videoHeight,
                          });
                        }
                        if (draftEd.end == null && D) {
                          setDraftEd((prev) => (prev ? { ...prev, end: Math.min(D, BOT_CFG.maxSec) } : prev));
                        }
                        v.currentTime = draftEd.start || 0;
                      }}
                      onPlay={() => setVideoPlaying(true)}
                      onPause={() => setVideoPlaying(false)}
                      onTimeUpdate={(e) => {
                        const v = e.currentTarget;
                        setVideoCurTime(v.currentTime);
                        const endT = draftEd.end ?? Math.min(editingFile.dur || BOT_CFG.maxSec, BOT_CFG.maxSec);
                        if (!editorRendering && v.currentTime >= endT - 0.05 && !v.paused) {
                          v.currentTime = draftEd.start;
                        }
                      }}
                    />
                  ) : (
                    <img
                      ref={editorImgRef}
                      src={editingFile.url}
                      alt=""
                      className="max-h-[320px] w-auto block"
                    />
                  )}

                  {draftEd.rect && (
                    <div
                      onPointerDown={(ev) => {
                        if (editorRendering || !stageWrapRef.current || !draftEd.rect) return;
                        ev.preventDefault();
                        const box = stageWrapRef.current.getBoundingClientRect();
                        const targetEl = ev.target as HTMLElement;
                        cropDragRef.current = {
                          handle: targetEl.dataset.h || '',
                          startRect: { ...draftEd.rect },
                          box,
                          startPt: {
                            x: (ev.clientX - box.left) / box.width,
                            y: (ev.clientY - box.top) / box.height,
                          },
                        };
                        try {
                          (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
                        } catch {
                          // ignore
                        }
                      }}
                      onPointerMove={(ev) => {
                        const dg = cropDragRef.current;
                        if (!dg) return;
                        const px = (ev.clientX - dg.box.left) / dg.box.width;
                        const py = (ev.clientY - dg.box.top) / dg.box.height;
                        const s = dg.startRect;
                        const nr: CropRect = { ...s };
                        const MIN = 0.08;

                        if (!dg.handle) {
                          nr.x = clamp(s.x + px - dg.startPt.x, 0, 1 - s.w);
                          nr.y = clamp(s.y + py - dg.startPt.y, 0, 1 - s.h);
                        } else {
                          const L = dg.handle.includes('w');
                          const T = dg.handle.includes('n');
                          const ax = L ? s.x + s.w : s.x;
                          const ay = T ? s.y + s.h : s.y;
                          const maxW = L ? ax : 1 - ax;
                          const maxH = T ? ay : 1 - ay;
                          let w = Math.abs(px - ax);
                          let h = Math.abs(py - ay);
                          const a = ratioOf(draftEd.aspect);
                          if (a) {
                            const k = dg.box.width / (a * dg.box.height);
                            if (h / k > w) w = h / k;
                            h = w * k;
                            if (w > maxW) {
                              w = maxW;
                              h = w * k;
                            }
                            if (h > maxH) {
                              h = maxH;
                              w = h / k;
                            }
                            if (w < MIN) {
                              w = MIN;
                              h = w * k;
                            }
                          } else {
                            w = clamp(w, MIN, maxW);
                            h = clamp(h, MIN, maxH);
                          }
                          nr.w = w;
                          nr.h = h;
                          nr.x = L ? ax - w : ax;
                          nr.y = T ? ay - h : ay;
                        }
                        setDraftEd((prev) => (prev ? { ...prev, rect: nr } : prev));
                      }}
                      onPointerUp={() => {
                        cropDragRef.current = null;
                      }}
                      onPointerCancel={() => {
                        cropDragRef.current = null;
                      }}
                      style={{
                        left: `${draftEd.rect.x * 100}%`,
                        top: `${draftEd.rect.y * 100}%`,
                        width: `${draftEd.rect.w * 100}%`,
                        height: `${draftEd.rect.h * 100}%`,
                        borderRadius:
                          editingFile.kind === 'image' && draftEd.aspect === '1'
                            ? draftEd.shape === 'circle'
                              ? '9999px'
                              : draftEd.shape === 'rounded'
                              ? '16%'
                              : undefined
                            : undefined,
                      }}
                      className="absolute border-2 border-[#0077FF] shadow-[0_0_0_9999px_rgba(0,0,0,0.45)] cursor-move touch-none"
                    >
                      {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                        <span
                          key={h}
                          data-h={h}
                          className={`absolute w-3.5 h-3.5 bg-white border-2 border-[#0A0A0A] ${
                            h === 'nw'
                              ? '-top-1.5 -left-1.5 cursor-nwse-resize'
                              : h === 'ne'
                              ? '-top-1.5 -right-1.5 cursor-nesw-resize'
                              : h === 'sw'
                              ? '-bottom-1.5 -left-1.5 cursor-nesw-resize'
                              : '-bottom-1.5 -right-1.5 cursor-nwse-resize'
                          }`}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {editorRendering && (
                  <div className="absolute inset-0 bg-black/80 flex flex-col items-center justify-center p-4 text-center text-white">
                    <p className="text-sm font-bold mb-2">{editorRenderText}</p>
                    <div className="w-48 h-2 bg-white/20 border border-white/50 overflow-hidden mb-2">
                      <div className="h-full bg-[#0077FF] transition-all" style={{ width: `${editorRenderPct}%` }} />
                    </div>
                    <p className="text-[11px] text-white/75">Jangan tutup halaman ini</p>
                  </div>
                )}
              </div>

              {/* Crop Aspect Buttons */}
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#8993A6] mb-1.5">
                  Crop {editingFile.kind === 'video' ? 'video' : 'foto'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {ASPECTS.map(([k, l]) => (
                    <button
                      key={k}
                      type="button"
                      disabled={editorRendering}
                      onClick={() => setEditorAspect(k)}
                      className={`manga-tap px-3 py-1.5 text-xs font-bold border-2 border-[#2B3444] cursor-pointer ${
                        draftEd.aspect === k ? 'bg-[#0077FF] text-white' : 'bg-[#161B25] text-[#E4E8F0]'
                      }`}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              {/* Video Duration Trim */}
              {editingFile.kind === 'video' && (
                <div className="space-y-2.5 border-t border-[#2B3444] pt-3">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#8993A6]">
                    Potong durasi (maks {BOT_CFG.maxSec} detik)
                  </p>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={editorRendering}
                      onClick={() => {
                        const v = editorVidRef.current;
                        if (!v) return;
                        if (v.paused) {
                          const eT = draftEd.end ?? Math.min(editingFile.dur || BOT_CFG.maxSec, BOT_CFG.maxSec);
                          if (v.currentTime < draftEd.start || v.currentTime >= eT - 0.05) {
                            v.currentTime = draftEd.start;
                          }
                          v.play().catch(() => {});
                        } else {
                          v.pause();
                        }
                      }}
                      className="manga-btn-paper manga-tap p-2 cursor-pointer"
                      aria-label={videoPlaying ? 'Jeda' : 'Putar'}
                    >
                      {videoPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    </button>

                    <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <div>
                        <div className="flex justify-between text-[11px] font-mono text-[#E4E8F0] mb-0.5">
                          <span>Mulai</span>
                          <b>{sec1(draftEd.start)}</b>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.5, editingFile.dur || BOT_CFG.maxSec)}
                          step={0.1}
                          value={draftEd.start}
                          disabled={editorRendering}
                          onChange={(ev) => {
                            const D = editingFile.dur || BOT_CFG.maxSec;
                            let s = parseFloat(ev.target.value);
                            let e = draftEd.end ?? Math.min(D, BOT_CFG.maxSec);
                            if (e - s < BOT_CFG.minSec) s = Math.max(0, e - BOT_CFG.minSec);
                            if (e - s > BOT_CFG.maxSec) e = s + BOT_CFG.maxSec;
                            s = clamp(s, 0, D);
                            e = clamp(e, 0, D);
                            if (editorVidRef.current) {
                              editorVidRef.current.pause();
                              editorVidRef.current.currentTime = s;
                            }
                            setDraftEd({ ...draftEd, start: s, end: e });
                          }}
                          className="w-full accent-[#00D4FF]"
                        />
                      </div>

                      <div>
                        <div className="flex justify-between text-[11px] font-mono text-[#E4E8F0] mb-0.5">
                          <span>Selesai</span>
                          <b>{sec1(draftEd.end ?? Math.min(editingFile.dur || BOT_CFG.maxSec, BOT_CFG.maxSec))}</b>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={Math.max(0.5, editingFile.dur || BOT_CFG.maxSec)}
                          step={0.1}
                          value={draftEd.end ?? Math.min(editingFile.dur || BOT_CFG.maxSec, BOT_CFG.maxSec)}
                          disabled={editorRendering}
                          onChange={(ev) => {
                            const D = editingFile.dur || BOT_CFG.maxSec;
                            let s = draftEd.start;
                            let e = parseFloat(ev.target.value);
                            if (e - s < BOT_CFG.minSec) e = Math.min(D, s + BOT_CFG.minSec);
                            if (e - s > BOT_CFG.maxSec) s = e - BOT_CFG.maxSec;
                            s = clamp(s, 0, D);
                            e = clamp(e, 0, D);
                            if (editorVidRef.current) {
                              editorVidRef.current.pause();
                              editorVidRef.current.currentTime = e;
                            }
                            setDraftEd({ ...draftEd, start: s, end: e });
                          }}
                          className="w-full accent-[#00D4FF]"
                        />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap justify-between gap-2 text-[11px] font-mono text-[#8993A6]">
                    <span>Posisi: {sec1(videoCurTime)}</span>
                    <span>
                      Durasi terpilih:{' '}
                      <strong className="text-[#E4E8F0]">
                        {sec1((draftEd.end ?? Math.min(editingFile.dur || BOT_CFG.maxSec, BOT_CFG.maxSec)) - draftEd.start)}
                      </strong>
                    </span>
                  </div>

                  <label className="flex items-start gap-2.5 border border-[#2B3444] bg-[#161B25] p-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftEd.music}
                      onChange={(e) => setDraftEd({ ...draftEd, music: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-[#00D4FF]"
                    />
                    <div>
                      <p className="text-xs font-bold text-[#E4E8F0]">Stiker musik</p>
                      <p className="text-[11px] text-[#8993A6]">
                        Jika videonya memiliki suara, dikirim sebagai stiker bersuara. Matikan untuk stiker tanpa suara.
                      </p>
                    </div>
                  </label>
                </div>
              )}

              {/* Image Shape + PNG option */}
              {editingFile.kind === 'image' && (
                <div className="space-y-3 border-t border-[#2B3444] pt-3">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#8993A6] mb-1.5">Bentuk</p>
                    <div className="grid grid-cols-3 gap-2">
                      {([
                        ['', 'Normal'],
                        ['circle', 'Lingkaran'],
                        ['rounded', 'Rounded'],
                      ] as const).map(([shVal, shLabel]) => (
                        <button
                          key={shVal || 'normal'}
                          type="button"
                          disabled={editorRendering}
                          onClick={() => setEditorShape(shVal)}
                          className={`manga-tap py-1.5 px-2 text-xs font-bold border-2 border-[#2B3444] cursor-pointer ${
                            draftEd.shape === shVal ? 'bg-[#0077FF] text-white' : 'bg-[#161B25] text-[#E4E8F0]'
                          }`}
                        >
                          {shLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label
                    className={`flex items-start gap-2.5 border border-[#2B3444] bg-[#161B25] p-2.5 cursor-pointer ${
                      editingFile.type === 'image/png' ? 'opacity-65' : ''
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={draftEd.png || editingFile.type === 'image/png'}
                      disabled={editingFile.type === 'image/png' || editorRendering}
                      onChange={(e) => setDraftEd({ ...draftEd, png: e.target.checked })}
                      className="mt-0.5 w-4 h-4 accent-[#00D4FF]"
                    />
                    <div>
                      <p className="text-xs font-bold text-[#E4E8F0]">Ubah ke PNG</p>
                      <p className="text-[11px] text-[#8993A6]">
                        {editingFile.type === 'image/png'
                          ? 'Berkas ini sudah PNG.'
                          : 'JPG/WEBP dikonversi menjadi PNG sebelum dikirim agar kualitas tetap tajam.'}
                      </p>
                    </div>
                  </label>
                </div>
              )}
            </div>

            <div className="p-3.5 border-t-2 border-[#2B3444] bg-[#161B25] flex gap-2">
              <button
                type="button"
                disabled={editorRendering}
                onClick={() => {
                  editorVidRef.current?.pause();
                  setDraftEd(defaultEditFor(editingFile.kind, editingFile.type, editingFile.dur));
                }}
                className="manga-btn-paper manga-tap flex-1 py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
              <button
                type="button"
                disabled={editorRendering}
                onClick={handleSaveEditor}
                className="manga-btn-ink manga-tap flex-[2] py-2 text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Check className="w-4 h-4" />
                <span>{editorRendering ? 'Memproses...' : 'Simpan Edit'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

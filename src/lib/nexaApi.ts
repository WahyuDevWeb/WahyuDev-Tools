import type { NexaHealth } from '../types/tools';

export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('blob:')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function currentClock(): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}:${m}`;
}

export function currentDateSlash(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
}

export async function fetchNexaHealth(): Promise<NexaHealth | null> {
  try {
    const res = await fetch('/api/nexa/health', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as NexaHealth;
  } catch {
    return null;
  }
}

export interface NexaMediaResult {
  type: 'media';
  mime: string;
  blobUrl: string;
  filename: string;
}

export interface NexaJsonResult {
  type: 'json';
  data: unknown;
}

export type NexaCallResult = NexaMediaResult | NexaJsonResult;

export async function callNexa(
  endpoint: string,
  params: Record<string, string | undefined>,
  expectMedia = false
): Promise<NexaCallResult> {
  const qs = new URLSearchParams();
  qs.set('path', endpoint);
  for (const [k, v] of Object.entries(params)) {
    if (typeof v === 'string' && v.trim() !== '') {
      qs.set(k, v.trim());
    }
  }

  const res = await fetch(`/api/nexa?${qs.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });

  const ct = (res.headers.get('content-type') || '').toLowerCase();

  if (!res.ok) {
    let errMsg = `Permintaan gagal (status ${res.status}).`;
    if (ct.includes('application/json')) {
      try {
        const body = (await res.json()) as Record<string, unknown>;
        if (typeof body.error === 'string' && body.error.trim()) {
          errMsg = body.error.trim();
        } else if (typeof body.message === 'string' && body.message.trim()) {
          errMsg = body.message.trim();
        }
      } catch {
        // Keep fallback message
      }
    }
    throw new Error(errMsg);
  }

  const isBinary =
    ct.startsWith('image/') ||
    ct.startsWith('video/') ||
    ct.startsWith('audio/') ||
    ct.includes('application/octet-stream');

  if (isBinary) {
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const ext = ct.includes('video/mp4')
      ? 'mp4'
      : ct.includes('video/')
      ? 'mp4'
      : ct.includes('image/gif')
      ? 'gif'
      : ct.includes('image/jpeg') || ct.includes('image/jpg')
      ? 'jpg'
      : ct.includes('image/webp')
      ? 'webp'
      : ct.includes('audio/')
      ? 'mp3'
      : expectMedia
      ? 'png'
      : 'bin';
    const slug = endpoint.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'hasil';
    return {
      type: 'media',
      mime: ct || 'application/octet-stream',
      blobUrl,
      filename: `wahyudev-${slug}-${Date.now().toString().slice(-5)}.${ext}`,
    };
  }

  const data = await res.json();
  if (
    data &&
    typeof data === 'object' &&
    'status' in data &&
    (data as Record<string, unknown>).status === false
  ) {
    const msg =
      typeof (data as Record<string, unknown>).message === 'string'
        ? String((data as Record<string, unknown>).message)
        : typeof (data as Record<string, unknown>).error === 'string'
        ? String((data as Record<string, unknown>).error)
        : 'Layanan tidak mengembalikan hasil untuk input tersebut.';
    throw new Error(msg);
  }

  return { type: 'json', data };
}

export function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard
      .writeText(text)
      .then(() => true)
      .catch(() => false);
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return Promise.resolve(ok);
  } catch {
    return Promise.resolve(false);
  }
}

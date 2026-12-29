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

export function buildDownloadUrl(rawUrl: string, filename?: string): string {
  const qs = new URLSearchParams();
  qs.set('url', rawUrl);
  if (filename) qs.set('name', filename);
  return `/api/nexa/download?${qs.toString()}`;
}

export function buildStreamUrl(rawUrl: string, filename?: string): string {
  const qs = new URLSearchParams();
  qs.set('url', rawUrl);
  qs.set('inline', '1');
  if (filename) qs.set('name', filename);
  return `/api/nexa/download?${qs.toString()}`;
}

export async function uploadImageForTool(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (PNG, JPG, WebP, atau GIF).');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Ukuran foto maksimal 6 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca file foto.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file foto.'));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/nexa/upload-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataUrl, filename: file.name }),
  });

  const body = (await res.json().catch(() => null)) as { ok?: boolean; url?: string; error?: string } | null;
  if (!res.ok || !body?.ok || !body.url) {
    throw new Error(body?.error || 'Gagal mengunggah foto. Coba lagi sebentar.');
  }
  return body.url;
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Gagal memuat gambar sumber. Coba upload foto langsung dari galeri.'));
    img.src = src;
  });
}

export async function runLocalPngToJpg(imageSource: string): Promise<NexaMediaResult> {
  const safeSrc = imageSource.startsWith('data:') || imageSource.startsWith('blob:')
    ? imageSource
    : buildDownloadUrl(imageSource, 'source.png');
  const img = await loadHtmlImage(safeSrc);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) throw new Error('Dimensi gambar tidak valid.');

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas tidak tersedia di browser.');

  // Fill white matte behind transparent PNG regions
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(img, 0, 0, w, h);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal mengonversi ke JPG.'))),
      'image/jpeg',
      0.94
    );
  });

  return {
    type: 'media',
    mime: 'image/jpeg',
    blobUrl: URL.createObjectURL(blob),
    filename: `wahyudev-converted-${Date.now().toString().slice(-5)}.jpg`,
  };
}

export async function runLocalImageToAscii(
  imageSource: string
): Promise<{ text: string; media: NexaMediaResult }> {
  const safeSrc = imageSource.startsWith('data:') || imageSource.startsWith('blob:')
    ? imageSource
    : buildDownloadUrl(imageSource, 'source.png');
  const img = await loadHtmlImage(safeSrc);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (!iw || !ih) throw new Error('Dimensi gambar tidak valid.');

  const cols = 88;
  const aspect = ih / iw;
  const rows = Math.max(16, Math.min(72, Math.round(cols * aspect * 0.52)));

  const sampleCanvas = document.createElement('canvas');
  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  const sCtx = sampleCanvas.getContext('2d');
  if (!sCtx) throw new Error('Canvas tidak tersedia di browser.');
  sCtx.drawImage(img, 0, 0, cols, rows);
  const data = sCtx.getImageData(0, 0, cols, rows).data;

  const charset = '@%#*+=-:. ';
  const lines: string[] = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      const idx = (y * cols + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      const charIdx = Math.min(charset.length - 1, Math.floor((lum / 255) * (charset.length - 1)));
      line += charset[charIdx];
    }
    lines.push(line);
  }
  const text = lines.join('\n');

  // Render crisp HD monochrome PNG of the ASCII artwork
  const fontSize = 14;
  const lineHeight = 16;
  const charW = 8.4;
  const pad = 28;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.ceil(cols * charW + pad * 2);
  outCanvas.height = Math.ceil(rows * lineHeight + pad * 2);
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Canvas tidak tersedia di browser.');

  oCtx.fillStyle = '#0C0F14';
  oCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  oCtx.fillStyle = '#E4E8F0';
  oCtx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
  oCtx.textBaseline = 'top';
  lines.forEach((ln, i) => {
    oCtx.fillText(ln, pad, pad + i * lineHeight);
  });

  const blob = await new Promise<Blob>((resolve, reject) => {
    outCanvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Gagal menyimpan ASCII Art PNG.'))),
      'image/png'
    );
  });

  return {
    text,
    media: {
      type: 'media',
      mime: 'image/png',
      blobUrl: URL.createObjectURL(blob),
      filename: `wahyudev-ascii-${Date.now().toString().slice(-5)}.png`,
    },
  };
}


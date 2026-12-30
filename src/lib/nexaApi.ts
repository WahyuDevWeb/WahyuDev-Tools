import type { NexaHealth } from '../types/tools';

export function safeUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  let trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) {
    trimmed = `https:${trimmed}`;
  }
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

export function wsrvProxyUrl(rawUrl: string): string {
  return `https://wsrv.nl/?url=${encodeURIComponent(rawUrl)}`;
}

export function normalizeUserHandle(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^https?:\/\/(www\.)?[^/]+\//i, '')
    .replace(/^@+/, '')
    .split(/[/?#\s]/)[0];
}

export function normalizeCocInput(raw: string): string {
  return String(raw || '')
    .trim()
    .replace(/^#+\s*/, '');
}

export function normalizeSoundCloudUrl(raw: string): string {
  const s = String(raw || '').trim();
  try {
    const u = new URL(s);
    Array.from(u.searchParams.keys()).forEach((k) => {
      if (k === 'in' || k === 'si' || k.startsWith('utm_')) {
        u.searchParams.delete(k);
      }
    });
    return u.href;
  } catch {
    return s;
  }
}

export function applyFieldNormalizer(
  value: string,
  normalizer?: 'username' | 'coc' | 'soundcloud'
): string {
  if (!normalizer) return value.trim();
  if (normalizer === 'username') return normalizeUserHandle(value);
  if (normalizer === 'coc') return normalizeCocInput(value);
  if (normalizer === 'soundcloud') return normalizeSoundCloudUrl(value);
  return value.trim();
}

export function currentClock(sep = ':'): string {
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  return `${h}${sep}${m}`;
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

let activeNexaAuthHeader = '';

export function setNexaAuthHeader(header: string): void {
  activeNexaAuthHeader = typeof header === 'string' ? header.trim() : '';
}

export function getNexaAuthHeader(): string {
  return activeNexaAuthHeader;
}

export async function sniffBlobMime(blob: Blob): Promise<string> {
  try {
    const buf = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
    const str = String.fromCharCode(...buf);
    if (str.startsWith('GIF8')) return 'image/gif';
    if (str.startsWith('RIFF') && str.slice(8, 12) === 'WEBP') return 'image/webp';
    if (buf[0] === 0x89 && str.slice(1, 4) === 'PNG') return 'image/png';
    if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
    if (str.slice(4, 8) === 'ftyp') {
      return /ftyp(heic|heix|mif1|avif)/i.test(str)
        ? `image/${str.toLowerCase().includes('avif') ? 'avif' : 'heic'}`
        : 'video/mp4';
    }
    if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
      return 'video/webm';
    }
    if (str.startsWith('ID3') || (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)) {
      return 'audio/mpeg';
    }
    if (str.startsWith('OggS')) return 'audio/ogg';
  } catch {
    // Ignore sniff failure
  }
  return '';
}

export function bfsFindKey(obj: unknown, keys: string[]): unknown {
  const queue: unknown[] = [obj];
  const visited = new Set<unknown>();
  while (queue.length > 0) {
    const cur = queue.shift();
    if (!cur || typeof cur !== 'object' || Array.isArray(cur) || visited.has(cur)) continue;
    visited.add(cur);
    const rec = cur as Record<string, unknown>;
    for (const k of keys) {
      const val = rec[k];
      if (val != null && val !== '' && !(Array.isArray(val) && val.length === 0)) {
        return val;
      }
    }
    Object.values(rec).forEach((v) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) queue.push(v);
    });
  }
  return null;
}

export function extractPrimaryMediaUrl(obj: unknown): string | null {
  const v = bfsFindKey(obj, [
    'download_url',
    'download',
    'video_url',
    'video',
    'image_url',
    'image',
    'gif',
    'webp',
    'mp4',
    'output',
    'resultUrl',
    'result_url',
    'url',
    'file',
    'result',
  ]);
  if (typeof v === 'string') return safeUrl(v);
  if (v && typeof v === 'object') {
    const rec = v as Record<string, unknown>;
    return safeUrl(rec.url || rec.imageUrl || rec.videoUrl || rec.download_url);
  }
  return null;
}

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

  const reqHeaders: Record<string, string> = {};
  if (activeNexaAuthHeader) reqHeaders.Authorization = activeNexaAuthHeader;

  const res = await fetch(`/api/nexa?${qs.toString()}`, {
    method: 'GET',
    cache: 'no-store',
    credentials: 'same-origin',
    headers: reqHeaders,
  });

  const rawCt = (res.headers.get('content-type') || '').toLowerCase();
  const cleanCt = rawCt.split(';')[0].trim();

  if (!res.ok) {
    let errMsg = `Permintaan gagal (status ${res.status}).`;
    if (cleanCt.includes('application/json')) {
      try {
        const body = (await res.json()) as Record<string, unknown>;
        if (typeof body.error === 'string' && body.error.trim()) {
          errMsg = body.error.trim();
        } else if (typeof body.message === 'string' && body.message.trim()) {
          errMsg = body.message.trim();
        } else if (typeof body.msg === 'string' && body.msg.trim()) {
          errMsg = body.msg.trim();
        }
      } catch {
        // Keep fallback message
      }
    }
    throw new Error(errMsg);
  }

  const isJsonLike = cleanCt.includes('application/json') || cleanCt.startsWith('text/');
  if (!isJsonLike) {
    const rawBlob = await res.blob();
    let resolvedMime = cleanCt;
    if (!/^(image|video|audio)\//.test(resolvedMime)) {
      resolvedMime = (await sniffBlobMime(rawBlob)) || resolvedMime;
    }
    if (/^(image|video|audio)\//.test(resolvedMime) || cleanCt.includes('application/octet-stream')) {
      const typedBlob = rawBlob.type === resolvedMime ? rawBlob : new Blob([rawBlob], { type: resolvedMime || 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(typedBlob);
      const ext = resolvedMime.includes('video/mp4')
        ? 'mp4'
        : resolvedMime.includes('video/webm')
        ? 'webm'
        : resolvedMime.includes('video/')
        ? 'mp4'
        : resolvedMime.includes('image/gif')
        ? 'gif'
        : resolvedMime.includes('image/jpeg') || resolvedMime.includes('image/jpg')
        ? 'jpg'
        : resolvedMime.includes('image/webp')
        ? 'webp'
        : resolvedMime.includes('image/png')
        ? 'png'
        : resolvedMime.includes('audio/')
        ? 'mp3'
        : expectMedia
        ? 'png'
        : 'bin';
      const slug = endpoint.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'hasil';
      return {
        type: 'media',
        mime: resolvedMime || 'application/octet-stream',
        blobUrl,
        filename: `wahyudev-${slug}-${Date.now().toString().slice(-5)}.${ext}`,
      };
    }
    // Possibly JSON returned without application/json content-type
    const textFallback = await rawBlob.text();
    try {
      const parsedFallback = JSON.parse(textFallback);
      validateNexaJsonStatus(parsedFallback);
      return { type: 'json', data: parsedFallback };
    } catch (err) {
      if (err instanceof Error && err.message && !err.message.includes('JSON')) {
        throw err;
      }
    }
  }

  const data = await res.json();
  validateNexaJsonStatus(data);

  return { type: 'json', data };
}

function validateNexaJsonStatus(data: unknown): void {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return;
  const rec = data as Record<string, unknown>;
  if (rec.status === false || rec.success === false || rec.ok === false) {
    const msg =
      typeof rec.message === 'string' && rec.message.trim()
        ? rec.message.trim()
        : typeof rec.error === 'string' && rec.error.trim()
        ? rec.error.trim()
        : typeof rec.msg === 'string' && rec.msg.trim()
        ? rec.msg.trim()
        : 'Layanan tidak mengembalikan hasil untuk input tersebut.';
    throw new Error(msg);
  }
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

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const a = document.createElement('a');
  const url = URL.createObjectURL(blob);
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 8000);
}

export interface UploadedFileMeta {
  url: string;
  name?: string;
  sizeHuman?: string;
  extension?: string;
  mime?: string;
  expiresIn?: string;
  expiresAt?: string;
  expiresAtUnix?: number;
  remainingSeconds?: number;
  remaining?: string;
  autoDelete?: boolean;
  permanent?: boolean;
  infoUrl?: string;
}

async function compressLargeImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
  // Keep smaller images untouched to preserve exact pixels/transparency;
  // compress images above 3.2 MB so mobile camera shots never hit Vercel's 4.5 MB body cap.
  if (file.size <= 3.2 * 1024 * 1024) return file;

  return new Promise((resolve) => {
    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth || img.width;
        const h = img.naturalHeight || img.height;
        const maxSide = 1920;
        const scale = Math.min(1, maxSide / Math.max(w, h));
        const tw = Math.max(1, Math.round(w * scale));
        const th = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = tw;
        canvas.height = th;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          resolve(file);
          return;
        }
        ctx.drawImage(img, 0, 0, tw, th);
        const keepPng = file.type === 'image/png';
        const tryExport = (mime: string, quality: number, fallbackOnBig: boolean) => {
          canvas.toBlob(
            (blob) => {
              if (!blob) {
                URL.revokeObjectURL(objUrl);
                resolve(file);
                return;
              }
              if (fallbackOnBig && blob.size > 3.6 * 1024 * 1024) {
                tryExport('image/jpeg', 0.84, false);
                return;
              }
              URL.revokeObjectURL(objUrl);
              const ext = mime === 'image/png' ? 'png' : 'jpg';
              const base = (file.name || 'image').replace(/\.[^.]+$/, '') || 'image';
              resolve(new File([blob], `${base}.${ext}`, { type: mime }));
            },
            mime,
            quality
          );
        };
        tryExport(keepPng ? 'image/png' : 'image/jpeg', 0.88, true);
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });
}

async function uploadDirectToTmpfiles(file: File): Promise<UploadedFileMeta> {
  const fd = new FormData();
  fd.append('file', file, file.name || 'berkas');
  const res = await fetch('https://tmpfiles.org/api/v1/upload', {
    method: 'POST',
    body: fd,
    signal: AbortSignal.timeout(30000),
  });
  if (!res.ok) throw new Error(`tmpfiles HTTP ${res.status}`);
  const payload = (await res.json().catch(() => null)) as { data?: { url?: string } } | null;
  const pageUrl = typeof payload?.data?.url === 'string' ? payload.data.url.trim() : '';
  if (!pageUrl) throw new Error('Tautan tmpfiles kosong.');
  const directUrl = pageUrl.replace(/^https?:\/\/tmpfiles\.org\/(?!dl\/)/i, 'https://tmpfiles.org/dl/');
  return {
    url: directUrl,
    name: file.name,
    mime: file.type,
  };
}

async function uploadDirectToUguu(file: File): Promise<UploadedFileMeta> {
  const fd = new FormData();
  fd.append('files[]', file, file.name || 'berkas');
  const res = await fetch('https://uguu.se/upload?output=json', {
    method: 'POST',
    body: fd,
    signal: AbortSignal.timeout(25000),
  });
  if (!res.ok) throw new Error(`uguu HTTP ${res.status}`);
  const payload = (await res.json().catch(() => null)) as {
    files?: Array<{ url?: string; name?: string }>;
  } | null;
  const url = typeof payload?.files?.[0]?.url === 'string' ? payload.files[0].url.trim() : '';
  if (!url) throw new Error('Tautan uguu kosong.');
  return {
    url,
    name: payload?.files?.[0]?.name || file.name,
    mime: file.type,
  };
}

export async function uploadMediaForTool(file: File): Promise<UploadedFileMeta> {
  if (file.size === 0) {
    throw new Error('Berkas kosong atau tidak terbaca.');
  }
  if (file.size > 100 * 1024 * 1024) {
    throw new Error('Ukuran berkas maksimal 100 MB.');
  }

  const prepared = await compressLargeImageForUpload(file);

  // Use server endpoint for files safe under serverless 4.5 MB limit
  if (prepared.size <= 4 * 1024 * 1024) {
    try {
      const uploadHeaders: Record<string, string> = {
        'Content-Type': prepared.type || 'application/octet-stream',
        'X-Upload-Filename': encodeURIComponent(prepared.name || 'berkas'),
      };
      if (activeNexaAuthHeader) uploadHeaders.Authorization = activeNexaAuthHeader;

      const res = await fetch('/api/nexa/upload-media', {
        method: 'POST',
        credentials: 'same-origin',
        headers: uploadHeaders,
        body: prepared,
        signal: AbortSignal.timeout(30000),
      });

      const body = (await res.json().catch(() => null)) as {
        ok?: boolean;
        url?: string;
        filename?: string;
        file?: UploadedFileMeta;
        error?: string;
      } | null;

      if (res.ok && body?.ok && body.url) {
        return body.file || { url: body.url, name: body.filename || prepared.name, mime: prepared.type };
      }
    } catch {
      // Fall through to direct browser upload fallbacks
    }
  }

  // Fallback directly via browser CORS upload hosts (supports large videos/photos up to 100 MB)
  for (const directUpload of [
    () => uploadDirectToTmpfiles(prepared),
    () => uploadDirectToUguu(prepared),
  ]) {
    try {
      return await directUpload();
    } catch {
      // Try next mirror
    }
  }

  throw new Error('Gagal mengunggah berkas. Coba lagi sebentar atau tempel URL berkas langsung.');
}

export async function uploadImageForTool(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Pilih file gambar (PNG, JPG, WebP, atau GIF).');
  }
  const uploaded = await uploadMediaForTool(file);
  return uploaded.url;
}

async function fetchHlsBuffer(url: string): Promise<ArrayBuffer> {
  const tryFetch = async (target: string): Promise<ArrayBuffer> => {
    const res = await fetch(target, {
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(60000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.arrayBuffer();
  };

  try {
    return await tryFetch(url);
  } catch {
    // Retry via server download proxy to bypass SoundCloud CDN CORS restrictions
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        return await tryFetch(buildStreamUrl(url));
      } catch (err) {
        if (attempt >= 1) throw err;
        await new Promise((ok) => setTimeout(ok, 800 * (attempt + 1)));
      }
    }
    throw new Error('Gagal mengunduh segmen HLS.');
  }
}

export async function downloadHlsAudio(
  playlistUrl: string,
  filename: string,
  onProgress?: (label: string) => void
): Promise<void> {
  onProgress?.('Menyiapkan...');
  const readText = async (u: string) => new TextDecoder().decode(await fetchHlsBuffer(u));
  const parseLines = (txt: string) =>
    txt
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

  let base = playlistUrl;
  let manifest = await readText(base);

  if (manifest.includes('#EXT-X-STREAM-INF')) {
    const lines = parseLines(manifest);
    const idx = lines.findIndex((l) => l.startsWith('#EXT-X-STREAM-INF'));
    const sub = lines.slice(idx + 1).find((l) => !l.startsWith('#'));
    if (sub) {
      base = new URL(sub, base).href;
      manifest = await readText(base);
    }
  }

  if (!manifest.startsWith('#EXTM3U')) {
    throw new Error('Playlist audio tidak valid.');
  }
  if (/#EXT-X-KEY:(?!METHOD=NONE)/.test(manifest)) {
    throw new Error('Stream audio ini terenkripsi dan tidak bisa diunduh.');
  }

  const mapMatch = manifest.match(/#EXT-X-MAP:URI="([^"]+)"/);
  const mapUri = mapMatch ? [mapMatch[1]] : [];
  const segmentUrls = mapUri
    .concat(parseLines(manifest).filter((l) => !l.startsWith('#')))
    .map((line) => new URL(line, base).href);

  if (segmentUrls.length === 0) {
    throw new Error('Segmen audio tidak ditemukan di playlist.');
  }

  const parts = new Array<ArrayBuffer>(segmentUrls.length);
  let nextIdx = 0;
  let doneCount = 0;
  let aborted = false;

  const worker = async () => {
    while (nextIdx < segmentUrls.length && !aborted) {
      const idx = nextIdx++;
      try {
        parts[idx] = await fetchHlsBuffer(segmentUrls[idx]);
      } catch (err) {
        aborted = true;
        throw err;
      }
      doneCount++;
      onProgress?.(`${Math.round((doneCount / segmentUrls.length) * 100)}%`);
    }
  };

  await Promise.all(Array.from({ length: Math.min(4, segmentUrls.length) }, worker));
  const outBlob = new Blob(parts, { type: mapUri.length > 0 ? 'audio/mp4' : 'audio/mpeg' });
  triggerBlobDownload(outBlob, filename);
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

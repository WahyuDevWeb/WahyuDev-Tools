import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Film,
  Heart,
  ImagePlus,
  KeyRound,
  Loader2,
  Maximize2,
  Music2,
  Play,
  RefreshCw,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_MAP } from '../data/toolsCatalog';
import {
  buildDownloadUrl,
  buildStreamUrl,
  callNexa,
  copyTextToClipboard,
  runLocalImageToAscii,
  runLocalPngToJpg,
  safeUrl,
  uploadImageForTool,
  type NexaMediaResult,
} from '../lib/nexaApi';
import type { ToolDefinition, ToolField } from '../types/tools';
import { DoaView, QuranView, SholatView } from './IslamiTools';
import { KomikuView } from './KomikuReader';
import { ToolIcon } from './ToolIcon';

interface ToolRunnerViewProps {
  tool: ToolDefinition;
  isFavorite: boolean;
  apiKeyConfigured: boolean;
  onToggleFavorite: () => void;
  onBack: () => void;
}

const IMAGE_TOOL_IDS = new Set([
  'iqc-dark',
  'ttqc-quote',
  'qcwa-chat',
  'fake-ml',
  'ig-story',
  'fake-call',
  'ai-imgtoprompt',
  'tools-removebg',
  'tools-removebg-v2',
  'tools-remini',
  'tools-pngtojpg',
  'tools-pngtoascii',
  'tools-upscale',
]);

const LOCAL_CONVERTER_IDS = new Set(['tools-pngtojpg', 'tools-pngtoascii']);

function isImageInputField(tool: ToolDefinition, field: ToolField): boolean {
  if (field.type === 'select' || field.type === 'textarea' || field.type === 'number') {
    return false;
  }
  const fk = field.key.toLowerCase();
  const fl = field.label.toLowerCase();
  if (
    fk === 'avatar' ||
    fk === 'photo' ||
    fk === 'pp' ||
    fk === 'ppurl' ||
    fk.includes('img') ||
    fk.includes('image') ||
    fk.includes('foto') ||
    fk.includes('pic') ||
    fk.includes('cover')
  ) {
    return true;
  }
  if (field.type === 'url' && IMAGE_TOOL_IDS.has(tool.id)) return true;
  if (
    field.type === 'url' &&
    /(foto|gambar|avatar|photo|image|png|jpg|profil)/i.test(fl)
  ) {
    return true;
  }
  return false;
}

function buildInitialValues(tool: ToolDefinition): Record<string, string> {
  const vals: Record<string, string> = {};
  for (const f of tool.fields) {
    vals[f.key] = f.defaultValue ?? '';
  }
  return vals;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca file gambar.'));
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function scoreMediaQuality(url: string, keyName: string): number {
  const s = `${keyName} ${url}`.toLowerCase();
  let score = 0;
  if (/(original|origin|fullsize|full_res|maxres|uhd|4k|1080)/.test(s)) score += 60;
  if (/(^|[_\W])hd([_\W]|$)|nowm|no_watermark|nowatermark|high|raw/.test(s)) score += 40;
  if (/(result|output|image_url|download_url|media_url)/.test(s)) score += 20;
  if (/(sd|preview|small|mini|low)/.test(s)) score -= 25;
  if (/(thumb|thumbnail|tiny)/.test(s)) score -= 45;
  return score;
}

function guessExtFromUrl(url: string, fallback: string): string {
  const m = url.toLowerCase().match(/\.([a-z0-9]{3,4})(\?|#|$)/);
  if (m && ['png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'mov', 'mp3', 'm4a', 'wav', 'ogg'].includes(m[1])) {
    return m[1];
  }
  return fallback;
}

interface MediaItem {
  url: string;
  label: string;
  meta?: string;
  ext: string;
  score: number;
}

interface CollectedMedia {
  images: string[];
  videos: MediaItem[];
  audios: MediaItem[];
  links: { label: string; url: string }[];
  cover?: string;
  title?: string;
}

function readSiblingText(parent: Record<string, unknown> | null, keys: string[]): string {
  if (!parent) return '';
  for (const k of keys) {
    const val = parent[k];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function collectMediaLinks(
  obj: unknown,
  kindHint?: ToolDefinition['kind'],
  depth = 0
): CollectedMedia {
  const rawImages: { url: string; score: number }[] = [];
  const rawVideos: MediaItem[] = [];
  const rawAudios: MediaItem[] = [];
  const links: { label: string; url: string }[] = [];
  const seen = new Set<string>();
  let cover: string | undefined;
  let title: string | undefined;

  if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
    const root = obj as Record<string, unknown>;
    const t = readSiblingText(root, ['title', 'caption', 'judul', 'name']);
    if (t) title = t;
    const nested =
      root.data && typeof root.data === 'object' && !Array.isArray(root.data)
        ? (root.data as Record<string, unknown>)
        : root.result && typeof root.result === 'object' && !Array.isArray(root.result)
        ? (root.result as Record<string, unknown>)
        : null;
    if (!title && nested) {
      const nt = readSiblingText(nested, ['title', 'caption', 'judul', 'name']);
      if (nt) title = nt;
    }
    const thumbRaw =
      readSiblingText(root, ['thumbnail', 'cover', 'poster', 'thumb']) ||
      readSiblingText(nested, ['thumbnail', 'cover', 'poster', 'thumb']);
    const safeCover = safeUrl(thumbRaw);
    if (safeCover) cover = safeCover;
  }

  const walk = (
    node: unknown,
    keyName: string,
    lvl: number,
    parent: Record<string, unknown> | null,
    parentKey: string
  ) => {
    if (lvl > 5 || node == null) return;
    if (typeof node === 'string') {
      const url = safeUrl(node);
      if (!url || seen.has(url)) return;
      const lower = url.toLowerCase();
      const lk = keyName.toLowerCase();
      const pk = parentKey.toLowerCase();
      const isTmpfilesDl = lower.includes('tmpfiles.org/dl/');

      const siblingType = readSiblingText(parent, ['type', 'label', 'text', 'title', 'name', 'format', 'mime', 'mimeType']);
      const siblingExt = readSiblingText(parent, ['extension', 'ext']).toLowerCase().replace(/^\./, '');
      const siblingQuality = readSiblingText(parent, ['quality', 'resolution', 'res']);
      const siblingSize = readSiblingText(parent, ['size', 'filesize']);
      const siblingFile = readSiblingText(parent, ['filename', 'fileName']);
      const metaParts = [siblingQuality, siblingSize].filter(Boolean);
      const meta = metaParts.length > 0 ? metaParts.join(' · ') : undefined;

      const ctx = `${lk} ${pk} ${siblingType} ${siblingExt} ${siblingFile}`.toLowerCase();
      const urlIsImage = /\.(png|jpg|jpeg|webp|gif|bmp)(\?|#|$)/.test(lower) || lower.includes('mime_type=image');
      const urlIsVideo =
        /\.(mp4|webm|mov|m3u8)(\?|#|$)/.test(lower) ||
        lower.includes('mime_type=video') ||
        lower.includes('video/mp4');
      const urlIsAudio =
        /\.(mp3|m4a|wav|ogg|flac)(\?|#|$)/.test(lower) ||
        lower.includes('mime_type=audio') ||
        lower.includes('ies-music') ||
        lower.includes('audio/mpeg');

      const labelIsAudio = /\b(mp3|m4a|wav|ogg|flac|audio|music|musik|sound|voice)\b/.test(
        `${siblingType} ${siblingExt} ${siblingFile}`.toLowerCase()
      );
      const labelIsVideo = /\b(mp4|webm|mov|video|hd|4k|uhd|1080p|720p|480p|watermark|nowm)\b/.test(
        `${siblingType} ${siblingExt} ${siblingFile}`.toLowerCase()
      );
      const labelIsImage = /\b(png|jpg|jpeg|webp|gif|photo|foto|image|gambar|cover|thumbnail)\b/.test(
        `${siblingType} ${siblingExt}`.toLowerCase()
      );

      const looksLikeVideo =
        !urlIsImage &&
        !urlIsAudio &&
        !labelIsAudio &&
        (urlIsVideo ||
          labelIsVideo ||
          lk.includes('video') ||
          lk === 'hd' ||
          lk === 'sd' ||
          lk.includes('nowm') ||
          lk.includes('play_url'));

      const looksLikeAudio =
        !urlIsImage &&
        (urlIsAudio ||
          labelIsAudio ||
          lk.includes('audio') ||
          lk.includes('music') ||
          lk.includes('mp3') ||
          lk.includes('sound'));

      const looksLikeImage =
        !looksLikeVideo &&
        !looksLikeAudio &&
        (urlIsImage ||
          (labelIsImage && !pk.includes('download')) ||
          lk.includes('avatar') ||
          lk.includes('thumb') ||
          lk.includes('cover') ||
          lk.includes('image') ||
          lk.includes('img') ||
          lk.includes('photo') ||
          lk.includes('picture') ||
          lk.includes('poster') ||
          lk.includes('screenshot') ||
          lk.includes('result') ||
          lk.includes('original') ||
          lk === 'pp' ||
          lk === 'hd_url' ||
          isTmpfilesDl ||
          (kindHint === 'image' && (lk === 'url' || lk === 'link' || lk === 'data' || lk === 'output')));

      if (looksLikeVideo) {
        seen.add(url);
        const label =
          siblingType ||
          (siblingQuality ? `Download Video MP4 (${siblingQuality})` : '') ||
          (keyName && keyName.toLowerCase() !== 'url' ? keyName : 'Download MP4 Video');
        const ext =
          siblingExt && ['mp4', 'webm', 'mov'].includes(siblingExt)
            ? siblingExt
            : guessExtFromUrl(url, 'mp4');
        const score = scoreMediaQuality(`${label} ${siblingQuality} ${url}`, lk);
        rawVideos.push({ url, label, meta, ext, score });
      } else if (looksLikeAudio) {
        seen.add(url);
        const label =
          siblingType ||
          (siblingQuality ? `Download Audio MP3 (${siblingQuality})` : '') ||
          (keyName && keyName.toLowerCase() !== 'url' ? keyName : 'Download MP3 Audio');
        const ext =
          siblingExt && ['mp3', 'm4a', 'wav', 'ogg', 'flac'].includes(siblingExt)
            ? siblingExt
            : guessExtFromUrl(url, 'mp3');
        const score = scoreMediaQuality(`${label} ${siblingQuality} ${url}`, lk);
        rawAudios.push({ url, label, meta, ext, score });
      } else if (looksLikeImage) {
        seen.add(url);
        rawImages.push({ url, score: scoreMediaQuality(url, lk) });
      } else if (
        lk.includes('url') ||
        lk.includes('link') ||
        lk.includes('download') ||
        lk === 'dl' ||
        lk === 'href' ||
        ctx.includes('download')
      ) {
        seen.add(url);
        const cleanLabel =
          siblingType ||
          (keyName && keyName.toLowerCase() !== 'url' ? keyName : 'Buka Tautan');
        links.push({ label: cleanLabel, url });
      }
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 16).forEach((item) => walk(item, keyName, lvl + 1, parent, keyName));
      return;
    }
    if (typeof node === 'object') {
      const rec = node as Record<string, unknown>;
      for (const [k, v] of Object.entries(rec)) {
        walk(v, k, lvl + 1, rec, keyName);
      }
    }
  };

  walk(obj, '', depth, null, '');

  rawImages.sort((a, b) => b.score - a.score);
  rawVideos.sort((a, b) => b.score - a.score);
  rawAudios.sort((a, b) => b.score - a.score);

  return {
    images: rawImages.map((x) => x.url).slice(0, 12),
    videos: rawVideos.slice(0, 1),
    audios: rawAudios.slice(0, 1),
    links: links.slice(0, 12),
    cover,
    title,
  };
}

function extractFlatFields(obj: unknown): { key: string; value: string }[] {
  if (!obj || typeof obj !== 'object') return [];
  const root = obj as Record<string, unknown>;
  const target =
    root.data && typeof root.data === 'object' && !Array.isArray(root.data)
      ? (root.data as Record<string, unknown>)
      : root.result && typeof root.result === 'object' && !Array.isArray(root.result)
      ? (root.result as Record<string, unknown>)
      : root;

  const rows: { key: string; value: string }[] = [];
  for (const [k, v] of Object.entries(target)) {
    if (k === 'author' || k === 'status' || k === 'creator' || k === 'raw') continue;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
      const str = String(v).trim();
      if (!str || str.startsWith('http://') || str.startsWith('https://')) continue;
      rows.push({ key: k, value: str.slice(0, 600) });
    }
  }
  return rows.slice(0, 20);
}

function extractAiMessage(payload: unknown): string {
  if (typeof payload === 'string') return payload;
  if (!payload || typeof payload !== 'object') return '';
  const root = payload as Record<string, unknown>;
  const data = (root.data || root.result || root) as Record<string, unknown>;
  for (const k of ['message', 'response', 'reply', 'answer', 'text', 'prompt', 'content', 'output']) {
    if (typeof data?.[k] === 'string' && String(data[k]).trim()) return String(data[k]).trim();
    if (typeof root?.[k] === 'string' && String(root[k]).trim()) return String(root[k]).trim();
  }
  if (typeof root.data === 'string' && root.data.trim()) return root.data.trim();
  return JSON.stringify(payload, null, 2);
}

function extractArrayItems(payload: unknown): Record<string, unknown>[] {
  if (Array.isArray(payload)) return payload as Record<string, unknown>[];
  if (!payload || typeof payload !== 'object') return [];
  const root = payload as Record<string, unknown>;
  for (const candidate of [root.data, root.result, root.results, root.posts, root.items, root.news]) {
    if (Array.isArray(candidate)) return candidate as Record<string, unknown>[];
    if (candidate && typeof candidate === 'object') {
      const nested = candidate as Record<string, unknown>;
      for (const nk of ['items', 'posts', 'list', 'results', 'articles', 'data']) {
        if (Array.isArray(nested[nk])) return nested[nk] as Record<string, unknown>[];
      }
    }
  }
  return [];
}

function makeDownloadName(toolId: string, idx: number, ext: string): string {
  const clean = toolId.replace(/[^a-z0-9-]+/gi, '-').toLowerCase();
  return `wahyudev-${clean}-${idx + 1}.${ext}`;
}

export function ToolRunnerView({
  tool,
  isFavorite,
  apiKeyConfigured,
  onToggleFavorite,
  onBack,
}: ToolRunnerViewProps) {
  const category = CATEGORY_MAP[tool.category];
  const [values, setValues] = useState<Record<string, string>>(() => buildInitialValues(tool));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mediaResult, setMediaResult] = useState<NexaMediaResult | null>(null);
  const [asciiText, setAsciiText] = useState('');
  const [jsonResult, setJsonResult] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [sfxAudio, setSfxAudio] = useState<string | null>(null);
  const [sfxLoading, setSfxLoading] = useState<string | null>(null);
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<Record<string, string>>({});
  const [localPreviews, setLocalPreviews] = useState<Record<string, string>>({});
  const [localFileNames, setLocalFileNames] = useState<Record<string, string>>({});
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxName, setLightboxName] = useState<string>('wahyudev-hd.png');
  const outputPanelRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollOutputRef = useRef(false);

  const isSpecialView =
    tool.kind === 'quran' ||
    tool.kind === 'sholat' ||
    tool.kind === 'doa' ||
    tool.kind === 'komik';

  const isLocalConverter = LOCAL_CONVERTER_IDS.has(tool.id);

  useEffect(() => {
    setValues(buildInitialValues(tool));
    setError('');
    setJsonResult(null);
    setAsciiText('');
    setShowRaw(false);
    setSfxAudio(null);
    setUploadingField(null);
    setUploadError({});
    setLocalPreviews({});
    setLocalFileNames({});
    setLightboxSrc(null);
    setMediaResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });

    if (tool.autoRun && !isSpecialView) {
      void runTool(buildInitialValues(tool), false);
    }
  }, [tool.id]);

  useEffect(() => {
    if (loading || !shouldScrollOutputRef.current) return;
    if (!mediaResult && jsonResult === null && !asciiText && !error) return;
    shouldScrollOutputRef.current = false;
    window.requestAnimationFrame(() => {
      outputPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading, mediaResult, jsonResult, asciiText, error]);

  useEffect(() => {
    return () => {
      if (mediaResult?.blobUrl) {
        URL.revokeObjectURL(mediaResult.blobUrl);
      }
    };
  }, [mediaResult]);

  useEffect(() => {
    if (!lightboxSrc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxSrc(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxSrc]);

  const handleImageUpload = async (fieldKey: string, file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setUploadError((prev) => ({
        ...prev,
        [fieldKey]: 'Format harus gambar (PNG, JPG, WebP, atau GIF).',
      }));
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setUploadError((prev) => ({
        ...prev,
        [fieldKey]: 'Ukuran foto maksimal 6 MB.',
      }));
      return;
    }

    setUploadError((prev) => {
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
    setError('');

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setLocalPreviews((prev) => ({ ...prev, [fieldKey]: dataUrl }));
      setLocalFileNames((prev) => ({ ...prev, [fieldKey]: file.name }));

      if (isLocalConverter) {
        // Local HD Canvas converters do not need external upload.
        return;
      }

      setUploadingField(fieldKey);
      const hostedUrl = await uploadImageForTool(file);
      setValues((prev) => ({ ...prev, [fieldKey]: hostedUrl }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah foto.';
      setUploadError((prev) => ({ ...prev, [fieldKey]: msg }));
    } finally {
      setUploadingField(null);
    }
  };

  const clearUploadedImage = (fieldKey: string) => {
    setLocalPreviews((prev) => {
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
    setLocalFileNames((prev) => {
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
    setUploadError((prev) => {
      const next = { ...prev };
      delete next[fieldKey];
      return next;
    });
    if (isLocalConverter) {
      setValues((prev) => ({ ...prev, [fieldKey]: '' }));
    }
  };

  const runTool = async (overrideVals?: Record<string, string>, fromUserClick = true) => {
    if (uploadingField) {
      setError('Tunggu sebentar hingga proses unggah foto selesai.');
      return;
    }

    const activeVals = overrideVals ?? values;
    for (const f of tool.fields) {
      const hasLocal = Boolean(isLocalConverter && localPreviews[f.key]);
      if (f.required && !hasLocal && !(activeVals[f.key] || '').trim()) {
        setError(`Mohon isi atau upload "${f.label}" terlebih dahulu.`);
        shouldScrollOutputRef.current = fromUserClick;
        return;
      }
    }

    shouldScrollOutputRef.current = fromUserClick;
    setLoading(true);
    setError('');
    setJsonResult(null);
    setAsciiText('');
    setSfxAudio(null);
    setMediaResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });

    try {
      if (tool.id === 'tools-pngtojpg') {
        const src = localPreviews.url || (activeVals.url || '').trim();
        const media = await runLocalPngToJpg(src);
        setMediaResult(media);
        return;
      }

      if (tool.id === 'tools-pngtoascii') {
        const src = localPreviews.url || (activeVals.url || '').trim();
        const out = await runLocalImageToAscii(src);
        setAsciiText(out.text);
        setMediaResult(out.media);
        return;
      }

      const params: Record<string, string | undefined> = {
        ...(tool.fixedParams || {}),
        ...activeVals,
      };
      const expectMedia = tool.kind === 'image' || tool.kind === 'video';
      const result = await callNexa(tool.endpoint, params, expectMedia);
      if (result.type === 'media') {
        setMediaResult(result);
      } else {
        setJsonResult(result.data);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses permintaan.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async (text: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCopyMediaUrl = async (url: string) => {
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl((curr) => (curr === url ? null : curr)), 1800);
    }
  };

  const openLightbox = (src: string, filename = 'wahyudev-hd.png') => {
    setLightboxSrc(src);
    setLightboxName(filename);
  };

  const playSfxDetail = async (rawUrl: string) => {
    setSfxLoading(rawUrl);
    try {
      const res = await callNexa('/api/soundeffect/detail', { url: rawUrl });
      if (res.type === 'json') {
        const extracted = collectMediaLinks(res.data, tool.kind);
        if (extracted.audios[0]) {
          setSfxAudio(extracted.audios[0].url);
        } else if (extracted.links[0]) {
          setSfxAudio(extracted.links[0].url);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat audio efek suara.');
    } finally {
      setSfxLoading(null);
    }
  };

  const aiText = tool.kind === 'ai' && jsonResult ? extractAiMessage(jsonResult) : '';
  const listItems =
    (tool.kind === 'news' || tool.kind === 'lahelu' || tool.kind === 'sfx') && jsonResult
      ? extractArrayItems(jsonResult)
      : [];
  const extractedMedia = jsonResult ? collectMediaLinks(jsonResult, tool.kind) : null;
  const flatFields = jsonResult ? extractFlatFields(jsonResult) : [];

  return (
    <div className="space-y-6">
      {/* Tool Header Bar */}
      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#131720] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="manga-btn-paper px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Katalog</span>
          </button>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-xs font-semibold text-[#52504A] dark:text-[#8993A6]">
              {category && (
                <span className="text-[#0A0A0A] dark:text-[#E4E8F0]">
                  {category.chapterCode}. {category.shortLabel}
                </span>
              )}
              {tool.badge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#D61F26] dark:text-[#F87171]">{tool.badge}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              {tool.requiresKey ? (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#F59E0B]/60 bg-[#F59E0B]/10 text-[#B45309] dark:text-[#FBBF24] text-[10px] font-black tracking-wider">
                  <KeyRound className="w-3 h-3" />
                  <span>VIP</span>
                  {!apiKeyConfigured && (
                    <span className="font-semibold opacity-85">· Key belum aktif</span>
                  )}
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#10B981]/50 bg-[#10B981]/10 text-[#0F7B53] dark:text-[#34D399] text-[10px] font-black tracking-wider">
                  Gratis
                </span>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-3xl text-[#0A0A0A] dark:text-[#E4E8F0] leading-tight">
              {tool.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#8993A6] font-medium">
              {tool.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleFavorite}
          className={`manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-center ${
            isFavorite ? 'bg-[#ECEAE3] dark:bg-[#191F2A] text-[#D61F26] dark:text-[#F87171]' : ''
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#D61F26] text-[#D61F26] dark:text-[#F87171]' : ''}`} />
          <span>{isFavorite ? 'Tersimpan' : 'Simpan'}</span>
        </button>
      </div>

      {/* Specialized Full-Width Interactive Views */}
      {tool.kind === 'quran' && <QuranView />}
      {tool.kind === 'sholat' && <SholatView />}
      {tool.kind === 'doa' && <DoaView />}
      {tool.kind === 'komik' && <KomikuView />}

      {/* Standard 2-Column Manga Workbench */}
      {!isSpecialView && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Inputs */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runTool();
            }}
            className="lg:col-span-5 manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#131720] space-y-4"
          >
            <div className="flex items-center gap-2.5 border-b-2 border-[#0A0A0A] dark:border-[#2B3444] pb-3">
              <div className="w-9 h-9 bg-[#0A0A0A] text-[#E4E8F0] flex items-center justify-center shrink-0">
                <ToolIcon name={tool.icon} className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#E4E8F0]">
                  Panel Input
                </h3>
                <p className="font-mono text-[10px] text-[#52504A] dark:text-[#8993A6]">
                  {tool.fields.length === 0 ? 'Otomatis dijalankan' : `${tool.fields.length} parameter`}
                </p>
              </div>
            </div>

            {tool.requiresKey && !apiKeyConfigured && (
              <div className="border-2 border-[#F59E0B]/60 bg-[#F59E0B]/10 p-3.5 text-xs text-[#B45309] dark:text-[#FBBF24] font-semibold leading-relaxed">
                Tool VIP ini membutuhkan API Key NexaDev. Aktifkan Auto-Login NexaDev di Panel Admin untuk memakai fitur ini.
              </div>
            )}

            {tool.fields.length === 0 ? (
              <p className="text-xs text-[#52504A] dark:text-[#8993A6] font-medium leading-relaxed">
                Klik tombol di bawah untuk memuat hasil terbaru secara langsung.
              </p>
            ) : (
              <div className="space-y-4">
                {tool.fields.map((field) => {
                  const acceptsImage = isImageInputField(tool, field);
                  const isUploading = uploadingField === field.key;
                  const localPreview = localPreviews[field.key];
                  const localName = localFileNames[field.key];
                  const fieldUploadErr = uploadError[field.key];

                  return (
                    <div key={field.key} className="space-y-1.5">
                      <label htmlFor={`field-${tool.id}-${field.key}`} className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] flex items-center justify-between">
                        <span>{field.label}</span>
                        {field.required && (
                          <span className="font-mono text-[10px] text-[#D61F26] dark:text-[#F87171]">WAJIB</span>
                        )}
                      </label>

                      {field.type === 'textarea' ? (
                        <textarea
                          id={`field-${tool.id}-${field.key}`}
                          rows={3}
                          value={values[field.key] ?? ''}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          placeholder={field.placeholder}
                          className="manga-input w-full px-3 py-2.5 text-xs sm:text-sm font-medium resize-y"
                        />
                      ) : field.type === 'select' ? (
                        <select
                          id={`field-${tool.id}-${field.key}`}
                          value={values[field.key] ?? field.defaultValue ?? ''}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          className="manga-input w-full px-3 py-2.5 text-xs sm:text-sm font-bold"
                        >
                          {(field.options || []).map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={`field-${tool.id}-${field.key}`}
                          type={field.type}
                          value={values[field.key] ?? ''}
                          onChange={(e) =>
                            setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                          }
                          placeholder={
                            acceptsImage && isLocalConverter
                              ? 'Atau tempel URL gambar (opsional jika upload)'
                              : field.placeholder
                          }
                          className="manga-input w-full px-3 py-2.5 text-xs sm:text-sm font-medium"
                        />
                      )}

                      {acceptsImage && (
                        <div className="space-y-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="manga-btn-paper px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer select-none">
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp,image/gif"
                                className="hidden"
                                disabled={isUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0] || null;
                                  void handleImageUpload(field.key, f);
                                  e.target.value = '';
                                }}
                              />
                              {isUploading ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5484D]" />
                                  <span>Mengunggah...</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-3.5 h-3.5 text-[#E5484D]" />
                                  <span>{localPreview ? 'Ganti Foto Galeri' : 'Upload Foto dari Galeri'}</span>
                                </>
                              )}
                            </label>
                            {isLocalConverter && (
                              <span className="font-mono text-[10px] text-[#34D399]">
                                Proses lokal HD
                              </span>
                            )}
                          </div>

                          {fieldUploadErr && (
                            <p className="text-[11px] font-semibold text-[#F87171]">{fieldUploadErr}</p>
                          )}

                          {localPreview && (
                            <div className="flex items-center gap-3 p-2 border border-[#2B3444] bg-[#0C0F14]">
                              <img
                                src={localPreview}
                                alt={localName || 'Preview foto'}
                                className="w-12 h-12 object-cover border border-[#2B3444] shrink-0"
                              />
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] font-bold text-[#E4E8F0] truncate">
                                  {localName || 'Foto terpilih'}
                                </p>
                                <p className="font-mono text-[10px] text-[#34D399]">
                                  {isUploading
                                    ? 'Menyiapkan tautan HD...'
                                    : isLocalConverter
                                    ? 'Siap diproses HD'
                                    : fieldUploadErr
                                    ? 'Gagal unggah'
                                    : 'Foto HD siap digunakan'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => clearUploadedImage(field.key)}
                                aria-label="Hapus foto"
                                className="p-1.5 text-[#8993A6] hover:text-[#F87171] cursor-pointer"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      {field.helper && (
                        <span className="block text-[10px] text-[#52504A] dark:text-[#8993A6]">{field.helper}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <button
              type="submit"
              disabled={loading || Boolean(uploadingField)}
              className="manga-btn-crimson w-full py-3 px-5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses...</span>
                </>
              ) : uploadingField ? (
                <>
                  <ImagePlus className="w-4 h-4 animate-pulse" />
                  <span>Mengunggah Foto...</span>
                </>
              ) : (
                <>
                  {tool.autoRun ? <RefreshCw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  <span>{tool.autoRun ? 'Muat Ulang' : 'Jalankan Tool'}</span>
                </>
              )}
            </button>
          </form>

          {/* Right Panel: Output Stage */}
          <div
            ref={outputPanelRef}
            className="lg:col-span-7 manga-panel p-5 sm:p-6 bg-[#FAF8F3] dark:bg-[#0C0F14] screentone-light space-y-4 min-h-[300px] scroll-mt-24"
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#0A0A0A] dark:border-[#2B3444] pb-3 bg-[#FFFFFF] dark:bg-[#131720] -mx-5 -mt-5 sm:-mx-6 sm:-mt-6 px-5 py-3.5 sm:px-6">
              <span className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#E4E8F0]">
                Hasil Output
              </span>
              <div className="flex items-center gap-2">
                {jsonResult !== null && (
                  <button
                    type="button"
                    onClick={() => setShowRaw((s) => !s)}
                    className="manga-tap px-2.5 py-1 border border-[#0A0A0A] dark:border-[#2B3444] bg-[#FAF8F3] dark:bg-[#0C0F14] font-mono text-[10px] font-bold cursor-pointer"
                  >
                    {showRaw ? 'Tampilan Rapi' : 'Data Mentah'}
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="border-2 border-[#0A0A0A] dark:border-[#E5484D]/60 bg-[#FAF8F3] dark:bg-[#191F2A] text-[#D61F26] dark:text-[#F87171] p-4 text-xs font-bold shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A]">
                {error}
              </div>
            )}

            {loading && (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#D61F26] dark:text-[#E5484D]" />
                <p className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8993A6]">
                  {isLocalConverter ? 'Merender hasil HD di browser...' : 'Menghubungi layanan WahyuDev Tools...'}
                </p>
              </div>
            )}

            {!loading && !error && !mediaResult && !asciiText && jsonResult === null && (
              <div className="py-16 text-center space-y-2">
                <div className="w-12 h-12 mx-auto bg-[#0A0A0A] text-[#E4E8F0] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[3px_3px_0px_#E5484D] flex items-center justify-center">
                  <ToolIcon name={tool.icon} className="w-5 h-5" />
                </div>
                <p className="font-display text-base text-[#0A0A0A] dark:text-[#E4E8F0]">Siap Dijalankan</p>
                <p className="text-xs text-[#52504A] dark:text-[#8993A6] max-w-xs mx-auto font-medium">
                  Lengkapi kolom di panel sebelah kiri lalu tekan <strong>Jalankan Tool</strong>.
                </p>
              </div>
            )}

            {/* Binary Media Result (and Local HD Converters) */}
            {!loading && mediaResult && (
              <div className="space-y-4">
                <div className="relative border-[3px] border-[#0A0A0A] dark:border-[#2B3444] shadow-[5px_5px_0px_#0A0A0A] dark:shadow-[5px_5px_0px_#05070A] bg-[#0C0F14] overflow-hidden group">
                  {mediaResult.mime.startsWith('video/') ? (
                    <video
                      src={mediaResult.blobUrl}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="w-full max-h-[600px] mx-auto"
                    />
                  ) : mediaResult.mime.startsWith('audio/') ? (
                    <div className="p-6 bg-[#FFFFFF] dark:bg-[#131720]">
                      <audio src={mediaResult.blobUrl} controls className="w-full" />
                    </div>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => openLightbox(mediaResult.blobUrl, mediaResult.filename)}
                        className="block w-full cursor-zoom-in"
                        title="Klik untuk perbesar HD"
                      >
                        <img
                          src={mediaResult.blobUrl}
                          alt={tool.title}
                          decoding="async"
                          className="w-full h-auto max-h-[680px] object-contain mx-auto bg-[#0C0F14]"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openLightbox(mediaResult.blobUrl, mediaResult.filename)}
                        className="absolute top-2.5 right-2.5 px-2.5 py-1.5 bg-[#0C0F14]/85 border border-[#2B3444] text-[#E4E8F0] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:border-[#E5484D]"
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>Perbesar HD</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={mediaResult.blobUrl}
                    download={mediaResult.filename}
                    className="manga-btn-ink px-5 py-2.5 text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh HD ({mediaResult.filename.split('.').pop()?.toUpperCase()})</span>
                  </a>
                  {asciiText && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(asciiText)}
                      className="manga-btn-paper px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? <Check className="w-4 h-4 text-[#34D399]" /> : <Copy className="w-4 h-4" />}
                      <span>{copied ? 'Teks ASCII Disalin' : 'Salin Teks ASCII'}</span>
                    </button>
                  )}
                </div>

                {asciiText && (
                  <pre className="bg-[#0C0F14] text-[#E4E8F0] border-2 border-[#2B3444] p-3.5 text-[9px] sm:text-[10px] leading-[1.15] font-mono overflow-x-auto max-h-[380px] select-all">
                    {asciiText}
                  </pre>
                )}
              </div>
            )}

            {/* Raw JSON View */}
            {!loading && jsonResult !== null && showRaw && (
              <div className="space-y-3">
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => void handleCopy(JSON.stringify(jsonResult, null, 2))}
                    className="manga-btn-paper px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#0F7B53] dark:text-[#34D399]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <pre className="bg-[#0C0F14] text-[#E4E8F0] border-2 border-[#0A0A0A] dark:border-[#2B3444] p-4 text-[11px] font-mono overflow-x-auto max-h-[460px]">
                  {JSON.stringify(jsonResult, null, 2)}
                </pre>
              </div>
            )}

            {/* AI Response Card */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'ai' && (
              <div className="bg-[#FFFFFF] dark:bg-[#131720] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[4px_4px_0px_#0A0A0A] dark:shadow-[4px_4px_0px_#05070A] p-5 space-y-4">
                <div className="whitespace-pre-wrap text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E4E8F0] leading-relaxed font-medium">
                  {aiText}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(aiText)}
                  className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Jawaban Disalin' : 'Salin Jawaban'}</span>
                </button>
              </div>
            )}

            {/* News List Renderer */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'news' && (
              <div className="space-y-3">
                {listItems.slice(0, 15).map((item, idx) => {
                  const title = String(item.title || item.judul || item.headline || `Berita ${idx + 1}`);
                  const desc = item.desc || item.description || item.summary || item.subtitle || item.date || item.waktu;
                  const link = safeUrl(item.link || item.url);
                  const img = safeUrl(item.image || item.thumbnail || item.thumb || item.img);
                  return (
                    <div
                      key={idx}
                      className="bg-[#FFFFFF] dark:bg-[#131720] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] p-4 flex gap-3 items-start"
                    >
                      {img && (
                        <button
                          type="button"
                          onClick={() => openLightbox(img, makeDownloadName(tool.id, idx, guessExtFromUrl(img, 'jpg')))}
                          className="shrink-0 cursor-zoom-in"
                        >
                          <img
                            src={img}
                            alt={title}
                            loading="lazy"
                            decoding="async"
                            referrerPolicy="no-referrer"
                            className="w-24 h-20 object-cover border border-[#0A0A0A] dark:border-[#2B3444]"
                          />
                        </button>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <h4 className="font-bold text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E4E8F0] leading-snug">
                          {title}
                        </h4>
                        {Boolean(desc) && (
                          <p className="text-[11px] text-[#52504A] dark:text-[#8993A6] line-clamp-2">{String(desc)}</p>
                        )}
                        {link && (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D61F26] dark:text-[#F87171] hover:underline pt-1"
                          >
                            <span>Baca Selengkapnya</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Lahelu Meme Grid */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'lahelu' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {listItems.slice(0, 8).map((item, idx) => {
                  const title = String(item.title || `Meme #${idx + 1}`);
                  const media = safeUrl(item.media || item.url || item.image || item.video);
                  const isVid = Boolean(media && /\.(mp4|webm)(\?|$)/i.test(media));
                  const dlName = makeDownloadName(tool.id, idx, isVid ? 'mp4' : guessExtFromUrl(media || '', 'jpg'));
                  return (
                    <div key={idx} className="bg-[#FFFFFF] dark:bg-[#131720] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] overflow-hidden flex flex-col">
                      <div className="p-3 border-b border-[#0A0A0A]/15 dark:border-[#2B3444] text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0]">
                        {title}
                      </div>
                      {media && (
                        isVid ? (
                          <video src={media} controls className="w-full max-h-[420px] bg-[#0C0F14]" />
                        ) : (
                          <button
                            type="button"
                            onClick={() => openLightbox(media, dlName)}
                            className="block w-full cursor-zoom-in bg-[#0C0F14]"
                          >
                            <img
                              src={media}
                              alt={title}
                              loading="lazy"
                              decoding="async"
                              referrerPolicy="no-referrer"
                              className="w-full h-auto max-h-[420px] object-contain mx-auto"
                            />
                          </button>
                        )
                      )}
                      {media && (
                        <a
                          href={buildDownloadUrl(media, dlName)}
                          download={dlName}
                          className="mt-auto flex items-center justify-center gap-1.5 py-2 text-[11px] font-bold bg-[#191F2A] text-[#E4E8F0] hover:bg-[#E5484D] transition-colors border-t border-[#2B3444]"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh Meme</span>
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* SFX Renderer */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'sfx' && (
              <div className="space-y-3">
                {sfxAudio && (
                  <div className="bg-[#0C0F14] p-4 border-2 border-[#2B3444] shadow-[4px_4px_0px_#E5484D] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold text-[#E4E8F0]">
                      <span className="inline-flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-[#E5484D]" />
                        <span>PEMUTAR EFEK SUARA</span>
                      </span>
                      <a
                        href={buildDownloadUrl(sfxAudio, makeDownloadName(tool.id, 0, guessExtFromUrl(sfxAudio, 'mp3')))}
                        download={makeDownloadName(tool.id, 0, guessExtFromUrl(sfxAudio, 'mp3'))}
                        className="inline-flex items-center gap-1 text-[#34D399] hover:underline"
                      >
                        <Download className="w-3 h-3" />
                        <span>Unduh MP3</span>
                      </a>
                    </div>
                    <audio src={sfxAudio} controls autoPlay className="w-full h-10" />
                  </div>
                )}
                <div className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2B3444] border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720]">
                  {listItems.slice(0, 12).map((item, idx) => {
                    const title = String(item.title || item.name || `SFX #${idx + 1}`);
                    const rawUrl = typeof item.url === 'string' ? item.url : typeof item.link === 'string' ? item.link : '';
                    return (
                      <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] truncate">{title}</span>
                        {rawUrl && (
                          <button
                            type="button"
                            onClick={() => void playSfxDetail(rawUrl)}
                            disabled={sfxLoading === rawUrl}
                            className="manga-btn-ink px-3 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {sfxLoading === rawUrl ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
                            <span>Putar</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Generic Smart JSON Renderer */}
            {!loading &&
              jsonResult !== null &&
              !showRaw &&
              tool.kind !== 'ai' &&
              tool.kind !== 'news' &&
              tool.kind !== 'lahelu' &&
              tool.kind !== 'sfx' && (
                <div className="space-y-4">
                  {(() => {
                    const hasPlayableMedia =
                      Boolean(extractedMedia && (extractedMedia.videos.length > 0 || extractedMedia.audios.length > 0));
                    const nonCoverImages =
                      extractedMedia && hasPlayableMedia
                        ? extractedMedia.images.filter((img) => img !== extractedMedia.cover)
                        : extractedMedia?.images || [];
                    const showMetaFields = flatFields.filter((row) => {
                      if (!hasPlayableMedia) return true;
                      return !['title', 'caption', 'judul', 'filename', 'extension', 'quality', 'size'].includes(
                        row.key.toLowerCase()
                      );
                    });

                    return (
                      <>
                        {hasPlayableMedia && (extractedMedia?.cover || extractedMedia?.title) && (
                          <div className="border-2 border-[#2B3444] bg-[#131720] p-3.5 sm:p-4 flex items-center gap-3.5">
                            {extractedMedia?.cover && (
                              <button
                                type="button"
                                onClick={() =>
                                  openLightbox(
                                    extractedMedia.cover!,
                                    makeDownloadName(tool.id, 0, guessExtFromUrl(extractedMedia.cover!, 'jpg'))
                                  )
                                }
                                className="shrink-0 cursor-zoom-in border border-[#2B3444] bg-[#0C0F14] overflow-hidden"
                              >
                                <img
                                  src={extractedMedia.cover}
                                  alt={extractedMedia.title || tool.title}
                                  decoding="async"
                                  referrerPolicy="no-referrer"
                                  className="w-16 h-20 sm:w-20 sm:h-24 object-cover"
                                />
                              </button>
                            )}
                            <div className="min-w-0 flex-1 space-y-1.5">
                              {extractedMedia?.title && (
                                <p className="text-xs sm:text-sm font-bold text-[#E4E8F0] leading-snug line-clamp-3">
                                  {extractedMedia.title}
                                </p>
                              )}
                              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-[#8993A6]">
                                {extractedMedia?.videos.length ? (
                                  <span className="text-[#34D399] font-bold">
                                    {extractedMedia.videos.length} Video MP4 siap unduh
                                  </span>
                                ) : null}
                                {extractedMedia?.videos.length && extractedMedia?.audios.length ? (
                                  <span aria-hidden="true">·</span>
                                ) : null}
                                {extractedMedia?.audios.length ? (
                                  <span className="text-[#FBBF24] font-bold">
                                    {extractedMedia.audios.length} Audio MP3 siap unduh
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        )}

                        {extractedMedia && extractedMedia.videos.length > 0 && (
                          <div className="space-y-3.5">
                            {extractedMedia.videos.map((item, i) => {
                              const dlName = makeDownloadName(tool.id, i, item.ext || 'mp4');
                              const streamSrc = buildStreamUrl(item.url, dlName);
                              const dlSrc = buildDownloadUrl(item.url, dlName);
                              const isCopied = copiedUrl === item.url;
                              return (
                                <div
                                  key={`${item.url}-${i}`}
                                  className="border-2 border-[#2B3444] bg-[#131720] shadow-[3px_3px_0px_#05070A] overflow-hidden"
                                >
                                  <div className="px-4 py-3 border-b border-[#2B3444] flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-8 h-8 bg-[#0C0F14] border border-[#E5484D]/60 text-[#E5484D] flex items-center justify-center shrink-0">
                                        <Film className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-bold text-[#E4E8F0] leading-tight">
                                          {item.label}
                                        </p>
                                        {item.meta && (
                                          <p className="font-mono text-[10px] text-[#34D399] font-semibold mt-0.5">
                                            {item.meta}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <a
                                        href={dlSrc}
                                        download={dlName}
                                        title="Unduh Video"
                                        aria-label={`Unduh ${item.label}`}
                                        className="w-9 h-9 bg-[#E5484D] text-[#FFFFFF] hover:bg-[#DC2626] flex items-center justify-center transition-colors"
                                      >
                                        <Download className="w-4 h-4" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyMediaUrl(item.url)}
                                        title="Salin Link Video"
                                        aria-label={`Salin link ${item.label}`}
                                        className="w-9 h-9 bg-[#0C0F14] border border-[#2B3444] text-[#BFC6D4] hover:text-[#E4E8F0] hover:border-[#E5484D] flex items-center justify-center cursor-pointer transition-colors"
                                      >
                                        {isCopied ? (
                                          <Check className="w-4 h-4 text-[#34D399]" />
                                        ) : (
                                          <Copy className="w-4 h-4" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  <div className="bg-[#0C0F14] p-3">
                                    <video
                                      src={streamSrc}
                                      poster={extractedMedia.cover}
                                      controls
                                      playsInline
                                      preload="metadata"
                                      className="w-full max-h-[460px] mx-auto bg-[#05070A]"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {extractedMedia && extractedMedia.audios.length > 0 && (
                          <div className="space-y-3">
                            {extractedMedia.audios.map((item, i) => {
                              const dlName = makeDownloadName(tool.id, i, item.ext || 'mp3');
                              const streamSrc = buildStreamUrl(item.url, dlName);
                              const dlSrc = buildDownloadUrl(item.url, dlName);
                              const isCopied = copiedUrl === item.url;
                              return (
                                <div
                                  key={`${item.url}-${i}`}
                                  className="border-2 border-[#2B3444] bg-[#131720] shadow-[3px_3px_0px_#05070A] overflow-hidden"
                                >
                                  <div className="px-4 py-3 border-b border-[#2B3444] flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <div className="w-8 h-8 bg-[#0C0F14] border border-[#F59E0B]/60 text-[#FBBF24] flex items-center justify-center shrink-0">
                                        <Music2 className="w-4 h-4" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="text-xs sm:text-sm font-bold text-[#E4E8F0] leading-tight">
                                          {item.label}
                                        </p>
                                        {item.meta && (
                                          <p className="font-mono text-[10px] text-[#FBBF24] font-semibold mt-0.5">
                                            {item.meta}
                                          </p>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                      <a
                                        href={dlSrc}
                                        download={dlName}
                                        title="Unduh Audio MP3"
                                        aria-label={`Unduh ${item.label}`}
                                        className="w-9 h-9 bg-[#191F2A] border border-[#F59E0B]/60 text-[#FBBF24] hover:bg-[#F59E0B] hover:text-[#0C0F14] flex items-center justify-center transition-colors"
                                      >
                                        <Download className="w-4 h-4" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyMediaUrl(item.url)}
                                        title="Salin Link Audio"
                                        aria-label={`Salin link ${item.label}`}
                                        className="w-9 h-9 bg-[#0C0F14] border border-[#2B3444] text-[#BFC6D4] hover:text-[#E4E8F0] hover:border-[#F59E0B] flex items-center justify-center cursor-pointer transition-colors"
                                      >
                                        {isCopied ? (
                                          <Check className="w-4 h-4 text-[#34D399]" />
                                        ) : (
                                          <Copy className="w-4 h-4" />
                                        )}
                                      </button>
                                    </div>
                                  </div>
                                  <div className="p-3 bg-[#0C0F14]">
                                    <audio
                                      src={streamSrc}
                                      controls
                                      preload="metadata"
                                      className="w-full h-10"
                                    />
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {nonCoverImages.length > 0 && (
                          <div
                            className={`grid gap-3 ${
                              nonCoverImages.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
                            }`}
                          >
                            {nonCoverImages.map((src, i) => {
                              const dlName = makeDownloadName(tool.id, i, guessExtFromUrl(src, 'png'));
                              const proxyImg = src.toLowerCase().includes('tmpfiles.org/dl/')
                                ? buildDownloadUrl(src, dlName)
                                : src;
                              return (
                                <div
                                  key={i}
                                  className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#0C0F14] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] overflow-hidden flex flex-col"
                                >
                                  <div className="relative group">
                                    <button
                                      type="button"
                                      onClick={() => openLightbox(proxyImg, dlName)}
                                      className="block w-full cursor-zoom-in"
                                      title="Klik untuk perbesar HD"
                                    >
                                      <img
                                        src={proxyImg}
                                        alt={`Hasil HD ${i + 1}`}
                                        decoding="async"
                                        referrerPolicy="no-referrer"
                                        className="w-full h-auto max-h-[560px] object-contain mx-auto bg-[#0C0F14]"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openLightbox(proxyImg, dlName)}
                                      aria-label="Perbesar gambar HD"
                                      className="absolute top-2 right-2 p-1.5 bg-[#0C0F14]/85 border border-[#2B3444] text-[#E4E8F0] hover:border-[#E5484D] cursor-pointer"
                                    >
                                      <Maximize2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <a
                                    href={buildDownloadUrl(src, dlName)}
                                    download={dlName}
                                    className="mt-auto flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold bg-[#191F2A] text-[#E4E8F0] hover:bg-[#E5484D] transition-colors border-t border-[#2B3444]"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                    <span>Unduh Gambar HD</span>
                                  </a>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {showMetaFields.length > 0 && (
                          <div className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] divide-y divide-[#0A0A0A]/15 dark:divide-[#2B3444]">
                            {showMetaFields.map((row) => (
                              <div key={row.key} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                                <span className="font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#8993A6]">
                                  {row.key}
                                </span>
                                <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] sm:text-right break-words max-w-md whitespace-pre-wrap">
                                  {row.value}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    );
                  })()}

                  {extractedMedia && extractedMedia.links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {extractedMedia.links.map((lk, i) => {
                        const isDirectFile =
                          /\.(zip|rar|7z|apk|pdf|mp3|mp4|png|jpg|jpeg|webp|gif|xml|json)(\?|$)/i.test(lk.url) ||
                          lk.label.toLowerCase().includes('download') ||
                          lk.url.toLowerCase().includes('tmpfiles.org/dl/');
                        const dlName = makeDownloadName(tool.id, i, guessExtFromUrl(lk.url, 'bin'));
                        return (
                          <div key={i} className="inline-flex items-center gap-1">
                            {isDirectFile ? (
                              <a
                                href={buildDownloadUrl(lk.url, dlName)}
                                download={dlName}
                                className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>{lk.label.toUpperCase()}</span>
                              </a>
                            ) : (
                              <a
                                href={lk.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span>{lk.label.toUpperCase()}</span>
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      )}

      {/* HD Image Lightbox */}
      {lightboxSrc && (
        <div
          className="fixed inset-0 z-50 bg-[#05070A]/95 flex flex-col items-center justify-center p-4 sm:p-6"
          onClick={() => setLightboxSrc(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Gambar HD"
        >
          <div className="w-full max-w-5xl flex items-center justify-between gap-3 pb-3" onClick={(e) => e.stopPropagation()}>
            <span className="font-mono text-[11px] font-bold text-[#BFC6D4] truncate">
              {lightboxName}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <a
                href={
                  lightboxSrc.startsWith('blob:') || lightboxSrc.startsWith('/api/nexa/download')
                    ? lightboxSrc
                    : buildDownloadUrl(lightboxSrc, lightboxName)
                }
                download={lightboxName}
                className="manga-btn-crimson px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Unduh HD</span>
              </a>
              <button
                type="button"
                onClick={() => setLightboxSrc(null)}
                aria-label="Tutup pratinjau"
                className="manga-btn-paper px-2.5 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </button>
            </div>
          </div>
          <div
            className="flex-1 w-full max-w-5xl flex items-center justify-center min-h-0"
            onClick={(e) => e.stopPropagation()}
          >
            <img
              src={lightboxSrc}
              alt={lightboxName}
              className="max-w-full max-h-[82vh] w-auto h-auto object-contain border-2 border-[#2B3444] bg-[#0C0F14]"
            />
          </div>
        </div>
      )}
    </div>
  );
}

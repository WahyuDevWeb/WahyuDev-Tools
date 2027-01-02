import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  BadgeCheck,
  Check,
  ClipboardPaste,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileDown,
  Film,
  Gamepad2,
  Heart,
  ImagePlus,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  MapPin,
  Maximize2,
  Music2,
  Newspaper,
  Play,
  RefreshCw,
  Share2,
  Shield,
  Shuffle,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import { CATEGORY_MAP } from '../data/toolsCatalog';
import {
  applyFieldNormalizer,
  buildDownloadUrl,
  buildStreamUrl,
  callNexa,
  copyTextToClipboard,
  downloadHlsAudio,
  extractPrimaryMediaUrl,
  runLocalImageToAscii,
  runLocalPngToJpg,
  safeUrl,
  uploadMediaForTool,
  wsrvProxyUrl,
  type NexaMediaResult,
} from '../lib/nexaApi';
import {
  cleanSoundTitle,
  extractSfxDetailAudio,
  extractSlugTitle,
  parseStructuredTool,
  type ParsedToolCard,
} from '../lib/nexaParsers';
import type { ToolDefinition, ToolField } from '../types/tools';
import { AnimeViewer } from './AnimeViewer';
import { BotStikerView } from './BotStikerView';
import { QuranView, SholatView } from './IslamiTools';
import { KomikuView } from './KomikuReader';
import { ToolIcon } from './ToolIcon';
import { UploaderView } from './UploaderView';

interface ToolRunnerViewProps {
  tool: ToolDefinition;
  isFavorite: boolean;
  apiKeyConfigured: boolean;
  isVipAccess?: boolean;
  onUpgradeVip?: () => void;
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
  'tools-removebg',
  'tools-removebg-v2',
  'tools-autotrace',
  'tools-pngtojpg',
  'tools-pngtoascii',
  'tools-wink',
]);

const LOCAL_CONVERTER_IDS = new Set(['tools-pngtojpg', 'tools-pngtoascii']);

function getFieldMediaType(tool: ToolDefinition, field: ToolField): 'image' | 'video' | null {
  if (field.mediaType === 'video') return 'video';
  if (field.mediaType === 'image') return 'image';
  if (field.type === 'select' || field.type === 'textarea' || field.type === 'number') {
    return null;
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
    return 'image';
  }
  if (field.type === 'url' && IMAGE_TOOL_IDS.has(tool.id)) return 'image';
  if (field.type === 'url' && /(foto|gambar|avatar|photo|image|png|jpg|profil)/i.test(fl)) {
    return 'image';
  }
  return null;
}

function buildInitialValues(tool: ToolDefinition): Record<string, string> {
  const vals: Record<string, string> = {};
  for (const f of tool.fields) {
    vals[f.key] = f.defaultValue ?? '';
  }
  return vals;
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
  const m = url.toLowerCase().match(/\.([a-z0-9]{2,5})(\?|#|$)/);
  if (
    m &&
    [
      'png',
      'jpg',
      'jpeg',
      'webp',
      'gif',
      'mp4',
      'webm',
      'mov',
      'mp3',
      'm4a',
      'wav',
      'ogg',
      'xml',
      'zip',
    ].includes(m[1])
  ) {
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

      const siblingType = readSiblingText(parent, [
        'type',
        'label',
        'text',
        'title',
        'name',
        'format',
        'mime',
        'mimeType',
      ]);
      const siblingExt = readSiblingText(parent, ['extension', 'ext'])
        .toLowerCase()
        .replace(/^\./, '');
      const siblingQuality = readSiblingText(parent, ['quality', 'resolution', 'res']);
      const siblingSize = readSiblingText(parent, ['size', 'filesize']);
      const siblingFile = readSiblingText(parent, ['filename', 'fileName']);
      const metaParts = [siblingQuality, siblingSize].filter(Boolean);
      const meta = metaParts.length > 0 ? metaParts.join(' · ') : undefined;

      const ctx = `${lk} ${pk} ${siblingType} ${siblingExt} ${siblingFile}`.toLowerCase();
      const urlIsImage =
        /\.(png|jpg|jpeg|webp|gif|bmp)(\?|#|$)/.test(lower) || lower.includes('mime_type=image');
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
          (kindHint === 'image' &&
            (lk === 'url' || lk === 'link' || lk === 'data' || lk === 'output')));

      if (looksLikeVideo) {
        seen.add(url);
        const label =
          siblingType ||
          (siblingQuality ? `Video MP4 (${siblingQuality})` : '') ||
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
          (siblingQuality ? `Audio MP3 (${siblingQuality})` : '') ||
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
      node.slice(0, 20).forEach((item) => walk(item, keyName, lvl + 1, parent, keyName));
      return;
    }
    if (typeof node === 'object') {
      const recObj = node as Record<string, unknown>;
      for (const [k, v] of Object.entries(recObj)) {
        walk(v, k, lvl + 1, recObj, keyName);
      }
    }
  };

  walk(obj, '', depth, null, '');

  rawImages.sort((a, b) => b.score - a.score);
  rawVideos.sort((a, b) => b.score - a.score);
  rawAudios.sort((a, b) => b.score - a.score);

  return {
    images: rawImages.map((x) => x.url).slice(0, 12),
    videos: rawVideos.slice(0, 8),
    audios: rawAudios.slice(0, 8),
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
  const walk = (o: Record<string, unknown>, prefix = '') => {
    for (const [k, v] of Object.entries(o)) {
      if (['author', 'status', 'creator', 'raw'].includes(k) && !prefix) continue;
      const keyName = prefix ? `${prefix}.${k}` : k;
      if (v && typeof v === 'object' && !Array.isArray(v) && keyName.split('.').length < 3) {
        walk(v as Record<string, unknown>, keyName);
      } else if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        const str = String(v).trim();
        if (!str || str.startsWith('http://') || str.startsWith('https://')) continue;
        rows.push({ key: keyName, value: str });
      }
    }
  };
  walk(target);
  return rows.slice(0, 24);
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
      for (const nk of ['postInfos', 'posts', 'items', 'list', 'results', 'articles', 'data']) {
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

function FallbackImg({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [proxy, setProxy] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    setProxy(false);
    setGone(false);
  }, [src]);

  if (!src || gone) return null;

  return (
    <img
      src={proxy ? wsrvProxyUrl(src) : src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (!proxy && !src.startsWith('https://wsrv.nl/')) setProxy(true);
        else setGone(true);
      }}
      className={className}
    />
  );
}

export function ToolRunnerView({
  tool,
  isFavorite,
  apiKeyConfigured,
  isVipAccess = false,
  onUpgradeVip,
  onToggleFavorite,
  onBack,
}: ToolRunnerViewProps) {
  const category = CATEGORY_MAP[tool.category];
  const [values, setValues] = useState<Record<string, string>>(() => buildInitialValues(tool));
  const [loading, setLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState('');
  const [mediaResult, setMediaResult] = useState<NexaMediaResult | null>(null);
  const [remoteMedia, setRemoteMedia] = useState<{ url: string; kind: 'image' | 'video' } | null>(
    null
  );
  const [bgTheme, setBgTheme] = useState<'chk' | 'white' | 'black'>('chk');
  const [asciiText, setAsciiText] = useState('');
  const [jsonResult, setJsonResult] = useState<unknown>(null);
  const [laheluItems, setLaheluItems] = useState<Record<string, unknown>[]>([]);
  const [laheluPage, setLaheluPage] = useState<number>(1);
  const [laheluHasMore, setLaheluHasMore] = useState<boolean>(false);
  const [laheluLoadingMore, setLaheluLoadingMore] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [showRaw, setShowRaw] = useState(false);
  const [sfxAudio, setSfxAudio] = useState<string | null>(null);
  const [sfxAudioProxied, setSfxAudioProxied] = useState(false);
  const [sfxLoading, setSfxLoading] = useState<string | null>(null);
  const [hlsProgress, setHlsProgress] = useState<Record<string, string>>({});
  const [uploadingField, setUploadingField] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<Record<string, string>>({});
  const [localPreviews, setLocalPreviews] = useState<Record<string, { url: string; type: 'image' | 'video' }>>({});
  const [localFileNames, setLocalFileNames] = useState<Record<string, string>>({});
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const [lightboxName, setLightboxName] = useState<string>('wahyudev-hd.png');
  const [searchPage, setSearchPage] = useState<number>(1);
  const outputPanelRef = useRef<HTMLDivElement | null>(null);
  const shouldScrollOutputRef = useRef(false);
  const localPreviewsRef = useRef<Record<string, { url: string; type: 'image' | 'video' }>>({});

  const revokePreviewUrl = (url?: string) => {
    if (url && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }
  };

  useEffect(() => {
    localPreviewsRef.current = localPreviews;
  }, [localPreviews]);

  useEffect(() => {
    return () => {
      Object.values(localPreviewsRef.current).forEach((item) => revokePreviewUrl(item.url));
    };
  }, []);

  const isSpecialView =
    tool.kind === 'quran' ||
    tool.kind === 'sholat' ||
    tool.kind === 'stiker' ||
    tool.kind === 'komik' ||
    tool.kind === 'anime' ||
    tool.kind === 'uploader';

  const isLocalConverter = LOCAL_CONVERTER_IDS.has(tool.id);

  useEffect(() => {
    setValues(buildInitialValues(tool));
    setError('');
    setJsonResult(null);
    setRemoteMedia(null);
    setBgTheme('chk');
    setLaheluItems([]);
    setLaheluPage(1);
    setLaheluHasMore(false);
    setSearchPage(1);
    setAsciiText('');
    setShowRaw(false);
    setSfxAudio(null);
    setSfxAudioProxied(false);
    setHlsProgress({});
    setUploadingField(null);
    setUploadError({});
    setLocalPreviews((prev) => {
      Object.values(prev).forEach((item) => revokePreviewUrl(item.url));
      return {};
    });
    setLocalFileNames({});
    setLightboxSrc(null);
    setMediaResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });

    if (tool.autoRun && !isSpecialView) {
      void runTool(buildInitialValues(tool), false, 1);
    }
  }, [tool.id]);

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const t0 = Date.now();
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - t0) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [loading]);

  useEffect(() => {
    if (loading || !shouldScrollOutputRef.current) return;
    if (!mediaResult && !remoteMedia && jsonResult === null && !asciiText && !error) return;
    shouldScrollOutputRef.current = false;
    window.requestAnimationFrame(() => {
      outputPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [loading, mediaResult, remoteMedia, jsonResult, asciiText, error]);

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

  const handleMediaUpload = async (
    field: ToolField,
    expectedType: 'image' | 'video',
    file: File | null
  ) => {
    if (!file) return;
    const isVideoFile =
      file.type.startsWith('video/') ||
      (!file.type && /\.(mp4|webm|mov|m4v|3gp|mkv)$/i.test(file.name));
    const isImageFile =
      file.type.startsWith('image/') ||
      (!file.type && /\.(png|jpe?g|webp|gif|bmp|avif|heic|heif)$/i.test(file.name));

    if (expectedType === 'video' && !isVideoFile) {
      setUploadError((prev) => ({
        ...prev,
        [field.key]: 'Pilih file video (MP4, WEBM, MOV).',
      }));
      return;
    }
    if (expectedType === 'image' && !isImageFile) {
      setUploadError((prev) => ({
        ...prev,
        [field.key]: 'Format harus gambar (PNG, JPG, WebP, atau GIF).',
      }));
      return;
    }
    if (
      field.accept === 'image/png' &&
      ((file.type && file.type !== 'image/png') || (!file.type && !/\.png$/i.test(file.name)))
    ) {
      setUploadError((prev) => ({
        ...prev,
        [field.key]: 'Harap pilih file gambar berformat PNG.',
      }));
      return;
    }
    if (file.size > 100 * 1024 * 1024) {
      setUploadError((prev) => ({
        ...prev,
        [field.key]: 'Ukuran berkas maksimal 100 MB.',
      }));
      return;
    }

    setUploadError((prev) => {
      const next = { ...prev };
      delete next[field.key];
      return next;
    });
    setError('');

    try {
      const previewUrl = URL.createObjectURL(file);
      setLocalPreviews((prev) => {
        revokePreviewUrl(prev[field.key]?.url);
        return {
          ...prev,
          [field.key]: { url: previewUrl, type: expectedType },
        };
      });
      setLocalFileNames((prev) => ({ ...prev, [field.key]: file.name }));

      if (isLocalConverter && expectedType === 'image') {
        // Local HD Canvas converters operate directly on the local blob URL
        return;
      }

      setUploadingField(field.key);
      const uploaded = await uploadMediaForTool(file);
      setValues((prev) => ({ ...prev, [field.key]: uploaded.url }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal mengunggah berkas.';
      setUploadError((prev) => ({ ...prev, [field.key]: msg }));
    } finally {
      setUploadingField(null);
    }
  };

  const clearUploadedMedia = (fieldKey: string) => {
    setLocalPreviews((prev) => {
      const next = { ...prev };
      revokePreviewUrl(next[fieldKey]?.url);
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

  const handlePasteField = async (fieldKey: string) => {
    try {
      const txt = await navigator.clipboard.readText();
      if (txt.trim()) {
        setValues((prev) => ({ ...prev, [fieldKey]: txt.trim() }));
      }
    } catch {
      setError('Izin clipboard ditolak browser. Tempel secara manual.');
    }
  };

  const runTool = async (overrideVals?: Record<string, string>, fromUserClick = true, pageOverride?: number) => {
    if (uploadingField) {
      setError('Tunggu sebentar hingga proses unggah berkas selesai.');
      return;
    }

    const rawVals = { ...(overrideVals ?? values) };
    const activeVals: Record<string, string> = {};
    for (const f of tool.fields) {
      const normalized = applyFieldNormalizer(rawVals[f.key] ?? '', f.normalizer);
      activeVals[f.key] = normalized;
    }
    if (!overrideVals) {
      setValues((prev) => ({ ...prev, ...activeVals }));
    }

    for (const f of tool.fields) {
      const hasLocal = Boolean(isLocalConverter && localPreviews[f.key]);
      if (f.required && !hasLocal && !activeVals[f.key]) {
        setError(
          f.uploadRequired
            ? `Upload gambar terlebih dahulu pada "${f.label}".`
            : `Mohon isi atau upload "${f.label}" terlebih dahulu.`
        );
        shouldScrollOutputRef.current = fromUserClick;
        return;
      }
    }

    const targetPage = Math.max(1, pageOverride ?? 1);
    setSearchPage(targetPage);

    shouldScrollOutputRef.current = fromUserClick;
    setLoading(true);
    setError('');
    setJsonResult(null);
    setRemoteMedia(null);
    setLaheluItems([]);
    setLaheluPage(1);
    setLaheluHasMore(false);
    setAsciiText('');
    setSfxAudio(null);
    setSfxAudioProxied(false);
    setMediaResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });

    try {
      const params: Record<string, string | undefined> = {
        ...(tool.fixedParams || {}),
      };
      for (const f of tool.fields) {
        const val = activeVals[f.key];
        if (val) {
          params[f.key] = val;
          if (f.aliasKey) params[f.aliasKey] = val;
        }
      }
      if (tool.paginatedQuery && targetPage > 1) {
        params.page = String(targetPage);
      }
      if (tool.autoRun) {
        params._ = String(Date.now());
      }

      if (tool.id === 'tools-pngtojpg') {
        const src = localPreviews.url?.url || activeVals.url || '';
        try {
          const media = await runLocalPngToJpg(src);
          setMediaResult(media);
          return;
        } catch (localErr) {
          if (activeVals.url) {
            const fallbackRes = await callNexa(tool.endpoint, params, true);
            if (fallbackRes.type === 'media') {
              setMediaResult(fallbackRes);
              return;
            }
            const u = extractPrimaryMediaUrl(fallbackRes.data);
            if (u) {
              setRemoteMedia({ url: u, kind: 'image' });
              return;
            }
          }
          throw localErr;
        }
      }

      if (tool.id === 'tools-pngtoascii') {
        const src = localPreviews.url?.url || activeVals.url || '';
        try {
          const out = await runLocalImageToAscii(src);
          setAsciiText(out.text);
          setMediaResult(out.media);
          return;
        } catch (localErr) {
          if (activeVals.url) {
            const fallbackRes = await callNexa(tool.endpoint, params, true);
            if (fallbackRes.type === 'media') {
              setMediaResult(fallbackRes);
              return;
            }
            const u = extractPrimaryMediaUrl(fallbackRes.data);
            if (u) {
              setRemoteMedia({ url: u, kind: 'image' });
              return;
            }
          }
          throw localErr;
        }
      }

      const expectMedia = tool.kind === 'image' || tool.kind === 'video';
      const result = await callNexa(tool.endpoint, params, expectMedia);
      if (result.type === 'media') {
        setMediaResult(result);
      } else {
        if (expectMedia) {
          const directMedia = extractPrimaryMediaUrl(result.data);
          if (directMedia) {
            const isVid =
              /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(directMedia) ||
              (tool.kind === 'video' &&
                !/\.(gif|webp|png|jpe?g|avif)(\?|#|$)/i.test(directMedia));
            setRemoteMedia({ url: directMedia, kind: isVid ? 'video' : 'image' });
            return;
          }
        }
        setJsonResult(result.data);
        if (tool.kind === 'lahelu') {
          const j = (result.data || {}) as Record<string, unknown>;
          const d =
            j.data && typeof j.data === 'object' && !Array.isArray(j.data)
              ? (j.data as Record<string, unknown>)
              : {};
          const items = extractArrayItems(result.data);
          setLaheluItems(items);
          const more = d.hasMore !== false && items.length > 0;
          const nextPg = Math.max(parseInt(String(d.nextPage ?? d.nextCursor ?? ''), 10) || 0, 1);
          setLaheluHasMore(more);
          setLaheluPage(nextPg);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses permintaan.');
    } finally {
      setLoading(false);
    }
  };

  const loadMoreLahelu = async () => {
    const qVal = applyFieldNormalizer(values.query || values.q || '');
    if (!qVal || laheluLoadingMore) return;
    setLaheluLoadingMore(true);
    try {
      const result = await callNexa(tool.endpoint, {
        query: qVal,
        page: String(laheluPage),
      });
      if (result.type === 'json') {
        const j = (result.data || {}) as Record<string, unknown>;
        const d =
          j.data && typeof j.data === 'object' && !Array.isArray(j.data)
            ? (j.data as Record<string, unknown>)
            : {};
        const nextItems = extractArrayItems(result.data);
        const existingKeys = new Set(
          laheluItems.map((x) => String(x.postId || x.postID || x.media || x.title || ''))
        );
        const uniqueNew = nextItems.filter((x) => {
          const k = String(x.postId || x.postID || x.media || x.title || '');
          if (existingKeys.has(k)) return false;
          existingKeys.add(k);
          return true;
        });
        setLaheluItems((prev) => [...prev, ...uniqueNew]);
        const more = d.hasMore !== false && uniqueNew.length > 0;
        const nextPg = Math.max(
          parseInt(String(d.nextPage ?? d.nextCursor ?? ''), 10) || 0,
          laheluPage + 1
        );
        setLaheluHasMore(more);
        setLaheluPage(nextPg);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat meme tambahan.');
    } finally {
      setLaheluLoadingMore(false);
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

  const handleShareWhatsApp = async (srcUrl: string, dlName: string) => {
    try {
      const fetchTarget = srcUrl.startsWith('blob:') ? srcUrl : buildDownloadUrl(srcUrl, dlName);
      const res = await fetch(fetchTarget);
      const blob = await res.blob();
      const file = new File([blob], dlName || 'foto-live.gif', { type: blob.type || 'image/gif' });
      const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        await nav.share({ files: [file], title: tool.title });
        return;
      }
    } catch {
      // fallback below
    }
    const shareText = encodeURIComponent(
      !srcUrl.startsWith('blob:') ? `${tool.title}: ${srcUrl}` : `${tool.title} dari WahyuDev Tools`
    );
    const waLink = document.createElement('a');
    waLink.href = `https://wa.me/?text=${shareText}`;
    waLink.target = '_blank';
    waLink.rel = 'noopener noreferrer';
    document.body.appendChild(waLink);
    waLink.click();
    waLink.remove();
  };

  const openLightbox = (src: string, filename = 'wahyudev-hd.png') => {
    setLightboxSrc(src);
    setLightboxName(filename);
  };

  const playSfxDetail = async (rawUrl: string) => {
    setSfxLoading(rawUrl);
    setError('');
    try {
      const res = await callNexa('/api/soundeffect/detail', { url: rawUrl });
      if (res.type === 'json') {
        const directMp3 = extractSfxDetailAudio(res.data);
        if (directMp3) {
          setSfxAudio(directMp3);
          setSfxAudioProxied(false);
        } else {
          setError('File MP3 tidak ditemukan.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat audio efek suara.');
    } finally {
      setSfxLoading(null);
    }
  };

  const handleHlsDownload = async (url: string, filename: string) => {
    setHlsProgress((prev) => ({ ...prev, [url]: 'Menyiapkan...' }));
    try {
      await downloadHlsAudio(url, filename, (label) => {
        setHlsProgress((prev) => ({ ...prev, [url]: label }));
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh audio HLS.');
    } finally {
      setHlsProgress((prev) => {
        const next = { ...prev };
        delete next[url];
        return next;
      });
    }
  };

  const aiText = tool.kind === 'ai' && jsonResult ? extractAiMessage(jsonResult) : '';
  const listItems =
    (tool.kind === 'news' || tool.kind === 'sfx') && jsonResult
      ? extractArrayItems(jsonResult)
      : [];

  const dedupedSfxItems = (() => {
    if (tool.kind !== 'sfx') return [];
    const seen = new Set<string>();
    return listItems.filter((item) => {
      const u = safeUrl(item.url || item.link);
      if (!u || seen.has(u)) return false;
      seen.add(u);
      return true;
    });
  })();

  const structuredCard: ParsedToolCard | null =
    jsonResult && !showRaw && tool.kind !== 'ai' && tool.kind !== 'news' && tool.kind !== 'lahelu' && tool.kind !== 'sfx'
      ? parseStructuredTool(tool.id, jsonResult)
      : null;

  const extractedMedia =
    jsonResult && !structuredCard ? collectMediaLinks(jsonResult, tool.kind) : null;
  const flatFields = jsonResult && !structuredCard ? extractFlatFields(jsonResult) : [];

  const bgPreviewClass =
    bgTheme === 'chk'
      ? 'bg-checkerboard'
      : bgTheme === 'white'
      ? 'bg-[#FFFFFF]'
      : 'bg-[#0A0A0A]';

  return (
    <div className="space-y-6">
      {/* Tool Header Bar */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 460, damping: 32, mass: 0.65 }}
        className="manga-panel manga-crop-panel screentone-light p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#131720] space-y-4"
      >
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#0A0A0A]/15 dark:border-[#2B3444]">
          <button
            type="button"
            onClick={onBack}
            className="manga-btn-paper px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Katalog</span>
          </button>

          <button
            type="button"
            onClick={onToggleFavorite}
            className={`manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer shrink-0 ${
              isFavorite ? 'bg-[#ECEAE3] dark:bg-[#191F2A] text-[#0077FF] dark:text-[#38BDF8]' : ''
            }`}
          >
            <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#0077FF] text-[#0077FF] dark:text-[#38BDF8]' : ''}`} />
            <span>{isFavorite ? 'Tersimpan' : 'Simpan'}</span>
          </button>
        </div>

        <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
          <div
            className="w-12 h-12 sm:w-14 sm:h-14 border-2 border-[#0A0A0A] dark:border-[#2E3646] text-white flex items-center justify-center shrink-0 shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A]"
            style={{ backgroundColor: category?.accent || '#0A0A0A' }}
          >
            <ToolIcon name={tool.icon} className="w-6 h-6 sm:w-7 sm:h-7" />
          </div>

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
                  <span className="text-[#0077FF] dark:text-[#38BDF8]">{tool.badge}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-[#0077FF]/60 bg-[#0077FF]/12 text-[#0077FF] dark:text-[#38BDF8] text-[10px] font-black tracking-wider">
                <BadgeCheck className="w-3 h-3" />
                <span>Akses Vip</span>
                {tool.requiresKey && !apiKeyConfigured && (
                  <span className="font-semibold opacity-85">· Key belum aktif</span>
                )}
              </span>
            </div>
            <h2 className="font-display text-xl sm:text-3xl text-[#0A0A0A] dark:text-[#E4E8F0] leading-tight">
              {tool.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#8993A6] font-medium">
              {tool.subtitle}
            </p>
          </div>
        </div>
      </motion.div>

      {/* VIP Access Gate */}
      {!isVipAccess ? (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="manga-panel manga-crop-panel screentone-light p-6 sm:p-10 bg-[#FFFFFF] dark:bg-[#131720] text-center space-y-4"
        >
          <div className="w-16 h-16 mx-auto bg-[#0077FF]/15 border-[3px] border-[#0077FF] flex items-center justify-center shadow-[4px_4px_0px_#0077FF]">
            <Lock className="w-7 h-7 text-[#0077FF] dark:text-[#38BDF8]" />
          </div>
          <div className="space-y-2 max-w-lg mx-auto">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 border-2 border-[#0077FF] bg-[#0077FF]/10 text-[#0077FF] dark:text-[#38BDF8] font-mono text-[11px] font-bold">
              <BadgeCheck className="w-3.5 h-3.5" />
              <span>KHUSUS AKUN AKSES VIP / CENTANG BIRU</span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl text-[#0A0A0A] dark:text-[#E6E9EF]">
              {tool.title} Terkunci
            </h3>
            <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#8B95A7] font-medium leading-relaxed">
              Seluruh tools di WahyuDev Tools hanya bisa digunakan oleh akun <strong>Akses Vip / Centang Biru</strong> (Paket VIP Mingguan atau Paket VIP Permanen). Upgrade akun Anda sekarang untuk langsung membuka semua tools tanpa batas.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {onUpgradeVip && (
              <button
                type="button"
                onClick={onUpgradeVip}
                className="manga-btn-crimson px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
              >
                <Crown className="w-4 h-4" />
                <span>Upgrade Akses Vip</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBack}
              className="manga-btn-paper px-5 py-2.5 text-xs inline-flex items-center gap-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali ke Katalog</span>
            </button>
          </div>
        </motion.div>
      ) : (
        <>
          {/* Specialized Full-Width Interactive Views */}
          {tool.kind === 'quran' && <QuranView key={tool.id} />}
          {tool.kind === 'sholat' && <SholatView key={tool.id} />}
          {tool.kind === 'stiker' && (
            tool.externalUrl ? (
              <div className="manga-panel bg-white dark:bg-[#12151B] p-6 sm:p-8 text-center space-y-4">
                <h3 className="font-display text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  {tool.title}
                </h3>
                <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#8B95A7] max-w-md mx-auto">
                  {tool.subtitle}
                </p>
                <a
                  href={tool.externalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="manga-btn-crimson px-5 py-3 text-xs inline-flex items-center gap-2 no-underline"
                >
                  <span>Buka Web Bot Resmi</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              </div>
            ) : (
              <BotStikerView key={tool.id} defaultMode={tool.botMode} />
            )
          )}
          {tool.kind === 'komik' && <KomikuView key={tool.id} />}
          {tool.kind === 'anime' && <AnimeViewer key={tool.id} />}
          {tool.kind === 'uploader' && <UploaderView key={tool.id} />}

          {/* Standard 2-Column Manga Workbench */}
          {!isSpecialView && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Panel: Inputs */}
          <motion.form
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 440, damping: 30, mass: 0.68, delay: 0.03 }}
            onSubmit={(e) => {
              e.preventDefault();
              void runTool(undefined, true, 1);
            }}
            className="lg:col-span-5 manga-panel manga-crop-panel screentone-light p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#131720] space-y-4"
          >
            <div className="flex items-center gap-2.5 border-b-2 border-[#0A0A0A] dark:border-[#2B3444] pb-3">
              <div
                className="w-9 h-9 border-2 border-[#0A0A0A] dark:border-[#2E3646] text-white flex items-center justify-center shrink-0 shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]"
                style={{ backgroundColor: category?.accent || '#0A0A0A' }}
              >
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
                Tool ini membutuhkan konfigurasi API Key pada Panel Admin sebelum dapat digunakan.
              </div>
            )}

            {tool.fields.length === 0 ? (
              <p className="text-xs text-[#52504A] dark:text-[#8993A6] font-medium leading-relaxed">
                Klik tombol di bawah untuk memuat hasil terbaru secara langsung.
              </p>
            ) : (
              <div className="space-y-4">
                {tool.fields.map((field) => {
                  const mediaKind = getFieldMediaType(tool, field);
                  const isUploading = uploadingField === field.key;
                  const localPreview = localPreviews[field.key];
                  const localName = localFileNames[field.key];
                  const fieldUploadErr = uploadError[field.key];
                  const isPasteable =
                    (field.type === 'url' || field.mediaType === 'image') && !field.uploadRequired;

                  return (
                    <div key={field.key} className="space-y-1.5">
                      <label
                        htmlFor={`field-${tool.id}-${field.key}`}
                        className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] flex items-center justify-between"
                      >
                        <span>{field.label}</span>
                        {field.required ? (
                          <span className="font-mono text-[10px] text-[#0077FF] dark:text-[#38BDF8]">
                            WAJIB
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] text-[#8993A6]">OPSIONAL</span>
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
                        <div className="flex items-center gap-2">
                          <input
                            id={`field-${tool.id}-${field.key}`}
                            type={field.type}
                            readOnly={Boolean(field.uploadRequired)}
                            value={values[field.key] ?? ''}
                            onChange={(e) =>
                              setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                            }
                            placeholder={
                              mediaKind && isLocalConverter
                                ? 'Atau tempel URL gambar (opsional jika upload)'
                                : field.placeholder
                            }
                            className={`manga-input w-full px-3 py-2.5 text-xs sm:text-sm font-medium ${
                              field.uploadRequired ? 'opacity-80 cursor-not-allowed' : ''
                            }`}
                          />
                          {isPasteable && (
                            <button
                              type="button"
                              onClick={() => void handlePasteField(field.key)}
                              title="Tempel dari Clipboard"
                              className="manga-btn-paper px-3 py-2.5 text-xs inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <ClipboardPaste className="w-3.5 h-3.5" />
                              <span className="hidden sm:inline">Tempel</span>
                            </button>
                          )}
                        </div>
                      )}

                      {mediaKind && (
                        <div className="space-y-2 pt-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              className={`${
                                field.uploadRequired ? 'manga-btn-crimson' : 'manga-btn-paper'
                              } px-3 py-1.5 text-[11px] inline-flex items-center gap-1.5 cursor-pointer select-none`}
                            >
                              <input
                                type="file"
                                accept={
                                  field.accept ||
                                  (mediaKind === 'video'
                                    ? 'video/*'
                                    : 'image/png,image/jpeg,image/webp,image/gif')
                                }
                                className="hidden"
                                disabled={isUploading}
                                onChange={(e) => {
                                  const f = e.target.files?.[0] || null;
                                  void handleMediaUpload(field, mediaKind, f);
                                  e.target.value = '';
                                }}
                              />
                              {isUploading ? (
                                <>
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  <span>Mengunggah...</span>
                                </>
                              ) : (
                                <>
                                  <Upload className="w-3.5 h-3.5" />
                                  <span>
                                    {localPreview
                                      ? mediaKind === 'video'
                                        ? 'Ganti Video'
                                        : 'Ganti Foto Galeri'
                                      : mediaKind === 'video'
                                      ? 'Upload Video (Maks 100MB)'
                                      : 'Upload Foto Galeri'}
                                  </span>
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
                            <motion.p
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="text-[11px] font-semibold text-[#38BDF8]"
                            >
                              {fieldUploadErr}
                            </motion.p>
                          )}

                          <AnimatePresence>
                            {localPreview && (
                              <motion.div
                                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                exit={{ opacity: 0, scale: 0.97 }}
                                transition={{ type: 'spring', stiffness: 460, damping: 32 }}
                                className="flex items-center gap-3 p-2 border border-[#2B3444] bg-[#0C0F14]"
                              >
                                {localPreview.type === 'video' ? (
                                  <video
                                    src={localPreview.url}
                                    muted
                                    playsInline
                                    preload="metadata"
                                    className="w-16 h-12 object-cover border border-[#2B3444] shrink-0 bg-black"
                                  />
                                ) : (
                                  <img
                                    src={localPreview.url}
                                    alt={localName || 'Preview foto'}
                                    className="w-12 h-12 object-cover border border-[#2B3444] shrink-0"
                                  />
                                )}
                                <div className="min-w-0 flex-1">
                                  <p className="text-[11px] font-bold text-[#E4E8F0] break-all">
                                    {localName || 'Berkas terpilih'}
                                  </p>
                                  <p
                                    className={`font-mono text-[10px] ${
                                      fieldUploadErr ? 'text-[#FBBF24]' : 'text-[#34D399]'
                                    }`}
                                  >
                                    {isUploading
                                      ? 'Mengompres & mengunggah...'
                                      : isLocalConverter
                                      ? 'Siap diproses HD'
                                      : fieldUploadErr
                                      ? 'Gagal unggah — coba pilih ulang atau tempel URL'
                                      : 'Siap digunakan'}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => clearUploadedMedia(field.key)}
                                  aria-label="Hapus berkas"
                                  className="p-1.5 text-[#8993A6] hover:text-[#38BDF8] cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      )}

                      {field.helper && (
                        <span className="block text-[10px] text-[#52504A] dark:text-[#8993A6]">
                          {field.helper}
                        </span>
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
                  <span>Memproses{elapsedSec > 0 ? `... ${elapsedSec}s` : '...'}</span>
                </>
              ) : uploadingField ? (
                <>
                  <ImagePlus className="w-4 h-4 animate-pulse" />
                  <span>Mengunggah Berkas...</span>
                </>
              ) : (
                <>
                  {tool.id === 'hiburan-anime' || tool.id === 'hiburan-pap' ? (
                    <>
                      <Shuffle className="w-4 h-4" />
                      <span>Acak lagi</span>
                    </>
                  ) : (
                    <>
                      {tool.autoRun ? <RefreshCw className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      <span>{tool.autoRun ? 'Muat Ulang' : 'Jalankan Tool'}</span>
                    </>
                  )}
                </>
              )}
            </button>
          </motion.form>

          {/* Right Panel: Output Stage */}
          <motion.div
            ref={outputPanelRef}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: 'spring', stiffness: 440, damping: 30, mass: 0.68, delay: 0.06 }}
            className="lg:col-span-7 manga-panel manga-crop-panel p-5 sm:p-6 bg-[#FAF8F3] dark:bg-[#0C0F14] screentone-light space-y-4 min-h-[300px] scroll-mt-24"
          >
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#0A0A0A] dark:border-[#2B3444] pb-3 bg-[#FFFFFF] dark:bg-[#131720] -mx-5 -mt-5 sm:-mx-6 sm:-mt-6 px-5 py-3.5 sm:px-6">
              <span className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#E4E8F0] inline-flex items-center gap-2">
                <span className="font-mono text-[10px] font-bold px-1.5 py-0.5 bg-[#0077FF] text-white">PANEL 02</span>
                <span>Hasil Output</span>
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
              <div className="border-2 border-[#0A0A0A] dark:border-[#00D4FF]/60 bg-[#FAF8F3] dark:bg-[#191F2A] text-[#0077FF] dark:text-[#38BDF8] p-4 text-xs font-bold shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] flex items-center justify-between gap-3">
                <span>{error}</span>
                <button
                  type="button"
                  onClick={() => void runTool()}
                  className="manga-btn-paper px-3 py-1.5 text-[11px] shrink-0 cursor-pointer"
                >
                  Coba Lagi
                </button>
              </div>
            )}

            {loading && (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#0077FF] dark:text-[#00D4FF]" />
                <p className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8993A6]">
                  {isLocalConverter
                    ? 'Merender hasil HD di browser...'
                    : `Menghubungi layanan WahyuDev Tools${elapsedSec > 0 ? ` (${elapsedSec}s)` : ''}...`}
                </p>
              </div>
            )}

            {!loading &&
              !error &&
              !mediaResult &&
              !remoteMedia &&
              !asciiText &&
              jsonResult === null && (
                <div className="py-16 text-center space-y-2">
                  <div className="w-12 h-12 mx-auto bg-[#0A0A0A] text-[#E4E8F0] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[3px_3px_0px_#00D4FF] flex items-center justify-center">
                    <ToolIcon name={tool.icon} className="w-5 h-5" />
                  </div>
                  <p className="font-display text-base text-[#0A0A0A] dark:text-[#E4E8F0]">
                    Siap Dijalankan
                  </p>
                  <p className="text-xs text-[#52504A] dark:text-[#8993A6] max-w-xs mx-auto font-medium">
                    Lengkapi kolom di panel sebelah kiri lalu tekan <strong>Jalankan Tool</strong>.
                  </p>
                </div>
              )}

            {/* Binary Media Result (and Local HD Converters) */}
            {!loading && mediaResult && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                className="space-y-4"
              >
                {tool.transparentChecker && !mediaResult.mime.startsWith('video/') && (
                  <div className="flex items-center gap-2">
                    {(
                      [
                        ['chk', 'Transparan'],
                        ['white', 'Putih'],
                        ['black', 'Hitam'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setBgTheme(k)}
                        className={`px-3 py-1 text-[11px] font-bold border-2 cursor-pointer ${
                          bgTheme === k
                            ? 'bg-[#0077FF] text-white border-[#0A0A0A]'
                            : 'manga-btn-paper'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  className={`relative border-[3px] border-[#0A0A0A] dark:border-[#2B3444] shadow-[5px_5px_0px_#0A0A0A] dark:shadow-[5px_5px_0px_#05070A] overflow-hidden group ${
                    tool.transparentChecker && !mediaResult.mime.startsWith('video/')
                      ? bgPreviewClass
                      : 'bg-[#0C0F14]'
                  }`}
                >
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
                          className="w-full h-auto max-h-[680px] object-contain mx-auto"
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => openLightbox(mediaResult.blobUrl, mediaResult.filename)}
                        className="absolute top-2.5 right-2.5 px-2.5 py-1.5 bg-[#0C0F14]/85 border border-[#2B3444] text-[#E4E8F0] font-mono text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer hover:border-[#00D4FF]"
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
                    className="manga-btn-ink manga-tap px-5 py-2.5 text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh HD ({mediaResult.filename.split('.').pop()?.toUpperCase()})</span>
                  </a>
                  {tool.shareWa && (
                    <button
                      type="button"
                      onClick={() => void handleShareWhatsApp(mediaResult.blobUrl, mediaResult.filename)}
                      className="manga-btn-paper manga-tap px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-[#0F7B53]" />
                      <span>Share ke WhatsApp</span>
                    </button>
                  )}
                  {asciiText && (
                    <button
                      type="button"
                      onClick={() => void handleCopy(asciiText)}
                      className="manga-btn-paper manga-tap px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copied ? (
                        <Check className="w-4 h-4 text-[#34D399]" />
                      ) : (
                        <Copy className="w-4 h-4" />
                      )}
                      <span>{copied ? 'Teks ASCII Disalin' : 'Salin Teks ASCII'}</span>
                    </button>
                  )}
                </div>

                {asciiText && (
                  <pre className="bg-[#0C0F14] text-[#E4E8F0] border-2 border-[#2B3444] p-3.5 text-[9px] sm:text-[10px] leading-[1.15] font-mono overflow-x-auto max-h-[380px] select-all">
                    {asciiText}
                  </pre>
                )}
              </motion.div>
            )}

            {/* JSON-Wrapped Image/Video Output Fallback */}
            {!loading && remoteMedia && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 450, damping: 30 }}
                className="space-y-4"
              >
                {tool.transparentChecker && remoteMedia.kind === 'image' && (
                  <div className="flex items-center gap-2">
                    {(
                      [
                        ['chk', 'Transparan'],
                        ['white', 'Putih'],
                        ['black', 'Hitam'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setBgTheme(k)}
                        className={`px-3 py-1 text-[11px] font-bold border-2 cursor-pointer ${
                          bgTheme === k
                            ? 'bg-[#0077FF] text-white border-[#0A0A0A]'
                            : 'manga-btn-paper'
                        }`}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                )}

                <div
                  className={`border-[3px] border-[#0A0A0A] dark:border-[#2B3444] shadow-[5px_5px_0px_#0A0A0A] overflow-hidden ${
                    tool.transparentChecker && remoteMedia.kind === 'image'
                      ? bgPreviewClass
                      : 'bg-[#0C0F14]'
                  }`}
                >
                  {remoteMedia.kind === 'video' ? (
                    <video
                      src={remoteMedia.url}
                      controls
                      playsInline
                      loop
                      preload="metadata"
                      className="w-full max-h-[600px] mx-auto"
                    />
                  ) : (
                    <FallbackImg
                      src={remoteMedia.url}
                      alt={tool.title}
                      className="w-full h-auto max-h-[680px] object-contain mx-auto"
                    />
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={buildDownloadUrl(
                      remoteMedia.url,
                      makeDownloadName(
                        tool.id,
                        0,
                        guessExtFromUrl(
                          remoteMedia.url,
                          remoteMedia.kind === 'video' ? 'mp4' : 'png'
                        )
                      )
                    )}
                    download
                    className="manga-btn-crimson manga-tap px-5 py-2.5 text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Unduh {remoteMedia.kind === 'video' ? 'Video' : 'Gambar'}</span>
                  </a>
                  {tool.shareWa && (
                    <button
                      type="button"
                      onClick={() =>
                        void handleShareWhatsApp(
                          remoteMedia.url,
                          makeDownloadName(tool.id, 0, guessExtFromUrl(remoteMedia.url, 'gif'))
                        )
                      }
                      className="manga-btn-paper manga-tap px-4 py-2.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4 text-[#0F7B53]" />
                      <span>Share ke WhatsApp</span>
                    </button>
                  )}
                  <a
                    href={remoteMedia.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="manga-btn-paper manga-tap px-4 py-2.5 text-xs inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Buka Link</span>
                  </a>
                </div>
              </motion.div>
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
                    {copied ? (
                      <Check className="w-3.5 h-3.5 text-[#0F7B53] dark:text-[#34D399]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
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

            {/* News List Renderer (Detik, Kompas, FF News) */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'news' && (
              <div className="space-y-3">
                {listItems.length === 0 ? (
                  <p className="text-xs font-bold text-[#38BDF8]">Tidak ada berita ditemukan.</p>
                ) : (
                  listItems.slice(0, 20).map((item, idx) => {
                    const link = safeUrl(item.url || item.link);
                    const rawTitle = String(item.alt || item.title || item.judul || item.headline || '').trim();
                    const isBareDetik = /^detik\w*$/i.test(rawTitle);
                    const title =
                      (isBareDetik && link ? extractSlugTitle(link) : '') ||
                      rawTitle ||
                      (link ? extractSlugTitle(link) : '') ||
                      `Berita ${idx + 1}`;
                    const meta = [
                      isBareDetik ? rawTitle : null,
                      item.category,
                      item.time || item.date || item.waktu,
                    ]
                      .filter(Boolean)
                      .join(' · ');
                    const desc = item.desc || item.description || item.summary || item.subtitle;
                    const img = safeUrl(item.image || item.thumbnail || item.thumb || item.img);
                    return (
                      <div
                        key={idx}
                        className="bg-[#FFFFFF] dark:bg-[#131720] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] p-4 flex gap-3 items-start"
                      >
                        {img ? (
                          <button
                            type="button"
                            onClick={() =>
                              openLightbox(
                                img,
                                makeDownloadName(tool.id, idx, guessExtFromUrl(img, 'jpg'))
                              )
                            }
                            className="shrink-0 cursor-zoom-in"
                          >
                            <FallbackImg
                              src={img}
                              alt={title}
                              className="w-24 h-20 object-cover border border-[#0A0A0A] dark:border-[#2B3444]"
                            />
                          </button>
                        ) : (
                          <div className="w-10 h-10 bg-[#0A0A0A] text-[#E4E8F0] flex items-center justify-center shrink-0">
                            <Newspaper className="w-4 h-4" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1 space-y-1">
                          <h4 className="font-bold text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E4E8F0] leading-snug">
                            {title}
                          </h4>
                          {meta && (
                            <p className="font-mono text-[10px] font-bold text-[#0077FF] dark:text-[#38BDF8]">
                              {meta}
                            </p>
                          )}
                          {Boolean(desc) && (
                            <p className="text-[11px] text-[#52504A] dark:text-[#8993A6] break-words leading-relaxed">
                              {String(desc)}
                            </p>
                          )}
                          {link && (
                            <a
                              href={link}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0077FF] dark:text-[#38BDF8] hover:underline pt-1"
                            >
                              <span>Baca Selengkapnya</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}

                {tool.paginatedQuery && (listItems.length > 0 || searchPage > 1) && (
                  <div className="flex items-center justify-between gap-2 pt-2">
                    {searchPage > 1 ? (
                      <button
                        type="button"
                        onClick={() => void runTool(undefined, true, searchPage - 1)}
                        className="manga-btn-paper manga-tap px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Sebelumnya</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <span className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8993A6]">
                      Hal. {searchPage}
                    </span>
                    {listItems.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => void runTool(undefined, true, searchPage + 1)}
                        className="manga-btn-paper manga-tap px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Berikutnya</span>
                        <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Lahelu Meme Grid with Pagination */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'lahelu' && (
              <div className="space-y-4">
                {laheluItems.length === 0 ? (
                  <p className="text-xs font-bold text-[#38BDF8]">
                    Tidak ada meme ditemukan untuk kata kunci ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {laheluItems.map((item, idx) => {
                      const contentArr = Array.isArray(item.content) ? item.content : [];
                      const contentVid = contentArr.find(
                        (c) =>
                          c &&
                          typeof c === 'object' &&
                          /\.(mp4|webm|mov)(\?|$)/i.test(String((c as Record<string, unknown>).value || ''))
                      ) as Record<string, unknown> | undefined;
                      const firstContent = contentArr[0] as Record<string, unknown> | undefined;
                      const media = safeUrl(
                        item.media ||
                          contentVid?.value ||
                          firstContent?.value ||
                          item.url ||
                          item.image ||
                          item.video
                      );
                      const isVid = Boolean(media && /\.(mp4|webm|mov|m3u8)(\?|$)/i.test(media));
                      const userInfo = (item.userInfo || {}) as Record<string, unknown>;
                      const username = String(item.userUsername || userInfo.username || '');
                      const avatar = safeUrl(item.userAvatar);
                      const tags = (Array.isArray(item.hashtags) ? item.hashtags : [])
                        .filter(Boolean)
                        .slice(0, 6);
                      const postId = String(item.postId || item.postID || '');
                      const title = String(item.title || `Meme #${idx + 1}`);
                      const dlName = makeDownloadName(
                        tool.id,
                        idx,
                        isVid ? 'mp4' : guessExtFromUrl(media || '', 'jpg')
                      );
                      return (
                        <div
                          key={`${postId || idx}`}
                          className="bg-[#FFFFFF] dark:bg-[#131720] border-2 border-[#0A0A0A] dark:border-[#2B3444] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] overflow-hidden flex flex-col"
                        >
                          <div className="p-3 border-b border-[#0A0A0A]/15 dark:border-[#2B3444] flex items-center gap-2.5">
                            {avatar && (
                              <FallbackImg
                                src={avatar}
                                alt={username}
                                className="w-8 h-8 rounded-full object-cover border border-[#0A0A0A]"
                              />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] break-words">
                                {title}
                              </p>
                              {username && (
                                <p className="font-mono text-[10px] text-[#8993A6]">@{username}</p>
                              )}
                            </div>
                          </div>
                          {media &&
                            (isVid ? (
                              <video
                                src={media}
                                poster={safeUrl(item.mediaThumbnail) || undefined}
                                controls
                                playsInline
                                preload="none"
                                className="w-full max-h-[420px] bg-[#0C0F14]"
                              />
                            ) : (
                              <button
                                type="button"
                                onClick={() => openLightbox(media, dlName)}
                                className="block w-full cursor-zoom-in bg-[#0C0F14]"
                              >
                                <FallbackImg
                                  src={media}
                                  alt={title}
                                  className="w-full h-auto max-h-[420px] object-contain mx-auto"
                                />
                              </button>
                            ))}
                          {tags.length > 0 && (
                            <div className="px-3 py-2 flex flex-wrap gap-1">
                              {tags.map((tag) => (
                                <span
                                  key={String(tag)}
                                  className="px-1.5 py-0.5 text-[10px] font-mono border border-[#0A0A0A]/25 dark:border-[#2B3444]"
                                >
                                  #{String(tag)}
                                </span>
                              ))}
                            </div>
                          )}
                          <div className="mt-auto px-3 py-2 border-t border-[#2B3444] bg-[#191F2A] text-[#E4E8F0] flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-mono text-[10px]">
                              ▲ {Number(item.totalUpvotes || 0)} · {Number(item.totalComments || 0)} komentar
                            </span>
                            <div className="flex items-center gap-1.5">
                              {media && (
                                <a
                                  href={buildDownloadUrl(media, dlName)}
                                  download={dlName}
                                  className="px-2 py-1 bg-[#0077FF] text-white font-bold inline-flex items-center gap-1 hover:bg-[#005CE6]"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Unduh</span>
                                </a>
                              )}
                              {postId && (
                                <a
                                  href={`https://lahelu.com/post/${encodeURIComponent(postId)}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label="Buka di Lahelu"
                                  className="p-1 border border-white/25 hover:border-[#00D4FF]"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {laheluHasMore && (
                  <button
                    type="button"
                    disabled={laheluLoadingMore}
                    onClick={() => void loadMoreLahelu()}
                    className="manga-btn-paper w-full py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {laheluLoadingMore ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <RefreshCw className="w-4 h-4" />
                    )}
                    <span>{laheluLoadingMore ? 'Memuat...' : 'Muat Postingan Lainnya'}</span>
                  </button>
                )}
              </div>
            )}

            {/* SFX Renderer */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'sfx' && (
              <div className="space-y-3">
                {sfxAudio && (
                  <div className="bg-[#0C0F14] p-4 border-2 border-[#2B3444] shadow-[4px_4px_0px_#00D4FF] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px] font-bold text-[#E4E8F0]">
                      <span className="inline-flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5 text-[#00D4FF]" />
                        <span>PEMUTAR EFEK SUARA</span>
                      </span>
                      <a
                        href={buildDownloadUrl(
                          sfxAudio,
                          makeDownloadName(tool.id, 0, guessExtFromUrl(sfxAudio, 'mp3'))
                        )}
                        download={makeDownloadName(tool.id, 0, guessExtFromUrl(sfxAudio, 'mp3'))}
                        className="inline-flex items-center gap-1 text-[#34D399] hover:underline"
                      >
                        <Download className="w-3 h-3" />
                        <span>Unduh MP3</span>
                      </a>
                    </div>
                    <audio
                      key={`${sfxAudio}-${sfxAudioProxied ? 'proxy' : 'direct'}`}
                      src={sfxAudioProxied ? buildStreamUrl(sfxAudio, 'sfx.mp3') : sfxAudio}
                      controls
                      autoPlay
                      onError={() => {
                        if (!sfxAudioProxied) setSfxAudioProxied(true);
                      }}
                      className="w-full h-10"
                    />
                  </div>
                )}
                <div className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2B3444] border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720]">
                  {dedupedSfxItems.map((item, idx) => {
                    const title = cleanSoundTitle(item.title || item.name || `SFX #${idx + 1}`);
                    const rawUrl = safeUrl(item.url || item.link) || '';
                    return (
                      <div key={idx} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] break-words min-w-0 flex-1">
                          {title}
                        </span>
                        {rawUrl && (
                          <button
                            type="button"
                            onClick={() => void playSfxDetail(rawUrl)}
                            disabled={sfxLoading === rawUrl}
                            className="manga-btn-ink manga-tap px-3 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {sfxLoading === rawUrl ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <Play className="w-3 h-3" />
                            )}
                            <span>Putar</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>

                {tool.paginatedQuery && (dedupedSfxItems.length > 0 || searchPage > 1) && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    {searchPage > 1 ? (
                      <button
                        type="button"
                        onClick={() => void runTool(undefined, true, searchPage - 1)}
                        className="manga-btn-paper manga-tap px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>Sebelumnya</span>
                      </button>
                    ) : (
                      <span />
                    )}
                    <span className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8993A6]">
                      Hal. {searchPage}
                    </span>
                    {dedupedSfxItems.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => void runTool(undefined, true, searchPage + 1)}
                        className="manga-btn-paper manga-tap px-3 py-1.5 text-xs inline-flex items-center gap-1 cursor-pointer"
                      >
                        <span>Berikutnya</span>
                        <ArrowLeft className="w-3.5 h-3.5 rotate-180" />
                      </button>
                    ) : (
                      <span />
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Structured Tool Card Renderer (Gempa, SoundCloud, Stalkers, Downloaders, Auto Trace, etc.) */}
            {!loading && jsonResult !== null && !showRaw && structuredCard && (
              <div className="space-y-4">
                {/* Info Gempa Card */}
                {structuredCard.gempa && (
                  <div className="space-y-4">
                    <div className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-4 flex items-center gap-4">
                      <div className="w-20 h-20 bg-[#0077FF] text-white border-2 border-[#0A0A0A] flex flex-col items-center justify-center shrink-0">
                        <Activity className="w-4 h-4 mb-0.5" />
                        <span className="font-display text-2xl leading-none">
                          {structuredCard.gempa.magnitude}
                        </span>
                        <span className="font-mono text-[9px] uppercase mt-0.5">Magnitudo</span>
                      </div>
                      <div className="min-w-0">
                        <h4 className="font-bold text-sm sm:text-base text-[#0A0A0A] dark:text-[#E4E8F0]">
                          {structuredCard.gempa.location}
                        </h4>
                        {structuredCard.gempa.dateTime && (
                          <p className="font-mono text-xs text-[#52504A] dark:text-[#8993A6] mt-1">
                            {structuredCard.gempa.dateTime}
                          </p>
                        )}
                      </div>
                    </div>

                    {structuredCard.gempa.rows.length > 0 && (
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] divide-y divide-[#0A0A0A]/15 dark:divide-[#2B3444]">
                        {structuredCard.gempa.rows.map(([k, v]) => (
                          <div
                            key={k}
                            className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                          >
                            <span className="font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#8993A6]">
                              {k}
                            </span>
                            <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] sm:text-right">
                              {v}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {structuredCard.gempa.shakemap && (
                      <div className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#0C0F14] overflow-hidden">
                        <FallbackImg
                          src={structuredCard.gempa.shakemap}
                          alt="Shakemap BMKG"
                          className="w-full h-auto max-h-[420px] object-contain mx-auto"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {structuredCard.gempa.mapUrl && (
                        <a
                          href={structuredCard.gempa.mapUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Lihat di Peta</span>
                        </a>
                      )}
                      {structuredCard.gempa.shakemap && (
                        <a
                          href={buildDownloadUrl(
                            structuredCard.gempa.shakemap,
                            `shakemap-${structuredCard.gempa.rawDate}.jpg`
                          )}
                          download={`shakemap-${structuredCard.gempa.rawDate}.jpg`}
                          className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>Unduh Shakemap</span>
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {/* Head / Thumbnail / Tags / Stats */}
                {(structuredCard.title || structuredCard.thumb) && !structuredCard.gempa && (
                  <div className="border-2 border-[#2B3444] bg-[#131720] p-4 flex items-center gap-4">
                    {structuredCard.thumb && (
                      <button
                        type="button"
                        onClick={() =>
                          openLightbox(structuredCard.thumb!, `${tool.id}-cover.jpg`)
                        }
                        className="shrink-0 cursor-zoom-in border border-[#2B3444] bg-[#0C0F14] overflow-hidden"
                      >
                        <FallbackImg
                          src={structuredCard.thumb}
                          alt={structuredCard.title || tool.title}
                          className="w-16 h-16 sm:w-20 sm:h-20 object-cover"
                        />
                      </button>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-sm sm:text-base font-bold text-[#E4E8F0]">
                          {structuredCard.title}
                        </h4>
                        {(structuredCard.tags || []).map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 text-[10px] font-mono font-bold bg-[#0077FF] text-white"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                      {structuredCard.sub && (
                        <p className="text-xs text-[#8993A6] break-words leading-relaxed">{structuredCard.sub}</p>
                      )}
                    </div>
                  </div>
                )}

                {structuredCard.stats && structuredCard.stats.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5">
                    {structuredCard.stats.map(([label, val]) => (
                      <div
                        key={label}
                        className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-3 text-center"
                      >
                        <b className="block font-display text-lg text-[#0A0A0A] dark:text-[#E4E8F0]">
                          {val}
                        </b>
                        <span className="font-mono text-[10px] uppercase text-[#52504A] dark:text-[#8993A6]">
                          {label}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {structuredCard.desc && (
                  <details
                    open
                    className="border-2 border-[#0A0A0A]/25 dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-3.5"
                  >
                    <summary className="font-mono text-xs font-bold uppercase text-[#0A0A0A] dark:text-[#E4E8F0] cursor-pointer">
                      {structuredCard.descLabel || 'Deskripsi'}
                    </summary>
                    <p className="mt-2 text-xs text-[#35332E] dark:text-[#BFC6D4] whitespace-pre-line leading-relaxed">
                      {structuredCard.desc}
                    </p>
                  </details>
                )}

                {structuredCard.info && structuredCard.info.length > 0 && (
                  <div className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] divide-y divide-[#0A0A0A]/15 dark:divide-[#2B3444]">
                    {structuredCard.info.map(([k, v], idx) =>
                      k === '#' ? (
                        <div
                          key={`sec-${v}-${idx}`}
                          className="px-4 py-2 bg-[#0A0A0A] text-[#38BDF8] font-mono text-[11px] font-bold uppercase tracking-wider"
                        >
                          {v}
                        </div>
                      ) : (
                        <div
                          key={`${k}-${idx}`}
                          className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                        >
                          <span className="font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#8993A6]">
                            {k}
                          </span>
                          <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#E4E8F0] sm:text-right break-words max-w-md">
                            {v}
                          </span>
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Gallery Images inside structuredCard */}
                {structuredCard.dl &&
                  structuredCard.dl.filter((x) => x.type === 'image').length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {structuredCard.dl
                        .filter((x) => x.type === 'image')
                        .map((imgItem, idx) => {
                          const fn = imgItem.filename || makeDownloadName(tool.id, idx, 'png');
                          return (
                            <div
                              key={`${imgItem.url}-${idx}`}
                              className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#0C0F14] overflow-hidden flex flex-col"
                            >
                              <button
                                type="button"
                                onClick={() => openLightbox(imgItem.url, fn)}
                                className="block w-full cursor-zoom-in"
                              >
                                <FallbackImg
                                  src={imgItem.url}
                                  alt={imgItem.label}
                                  className="w-full h-auto max-h-72 object-contain mx-auto"
                                />
                              </button>
                              <a
                                href={buildDownloadUrl(imgItem.url, fn)}
                                download={fn}
                                className="mt-auto flex items-center justify-center gap-1.5 py-2 text-[11px] font-bold bg-[#191F2A] text-[#E4E8F0] hover:bg-[#0077FF] border-t border-[#2B3444]"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>{imgItem.label}</span>
                              </a>
                            </div>
                          );
                        })}
                    </div>
                  )}

                {/* Video / Audio / File / Link Rows */}
                {structuredCard.dl &&
                  structuredCard.dl.filter((x) => x.type !== 'image').length > 0 && (
                    <div className="space-y-3">
                      {structuredCard.dl
                        .filter((x) => x.type !== 'image')
                        .map((item, idx) => {
                          const fn = item.filename || makeDownloadName(tool.id, idx, 'bin');
                          const isCopying = copiedUrl === item.url;
                          const hlsStatus = hlsProgress[item.url];
                          return (
                            <div
                              key={`${item.url}-${idx}`}
                              className="border-2 border-[#2B3444] bg-[#131720] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-3">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <div className="w-8 h-8 bg-[#0C0F14] border border-[#2B3444] text-[#00D4FF] flex items-center justify-center shrink-0">
                                    {item.type === 'video' ? (
                                      <Film className="w-4 h-4" />
                                    ) : item.type === 'audio' ? (
                                      <Music2 className="w-4 h-4 text-[#FBBF24]" />
                                    ) : item.type === 'link' ? (
                                      <Link2 className="w-4 h-4 text-[#60A5FA]" />
                                    ) : (
                                      <FileDown className="w-4 h-4 text-[#34D399]" />
                                    )}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="text-xs sm:text-sm font-bold text-[#E4E8F0] break-words">
                                      {item.label}
                                    </p>
                                    {item.sub && (
                                      <p className="font-mono text-[10px] text-[#8993A6]">
                                        {item.sub}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {item.type === 'link' ? (
                                    <a
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="manga-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                      <span>Buka</span>
                                    </a>
                                  ) : item.isHls ? (
                                    <button
                                      type="button"
                                      disabled={Boolean(hlsStatus)}
                                      onClick={() => void handleHlsDownload(item.url, fn)}
                                      className="manga-btn-crimson px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      {hlsStatus ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <Download className="w-3.5 h-3.5" />
                                      )}
                                      <span>{hlsStatus || 'Unduh'}</span>
                                    </button>
                                  ) : item.direct ? (
                                    <a
                                      href={item.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      download={fn}
                                      className="manga-btn-crimson px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Unduh</span>
                                    </a>
                                  ) : (
                                    <a
                                      href={buildDownloadUrl(item.url, fn)}
                                      download={fn}
                                      className="manga-btn-crimson px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>Unduh</span>
                                    </a>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() => void handleCopyMediaUrl(item.url)}
                                    title="Salin Link"
                                    className="p-2 border border-[#2B3444] bg-[#0C0F14] text-[#BFC6D4] hover:border-[#00D4FF] cursor-pointer"
                                  >
                                    {isCopying ? (
                                      <Check className="w-3.5 h-3.5 text-[#34D399]" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {item.type === 'video' && (
                                <video
                                  src={buildStreamUrl(item.url, fn)}
                                  controls
                                  playsInline
                                  preload="metadata"
                                  className="w-full max-h-[420px] bg-black"
                                />
                              )}
                              {item.type === 'audio' && !item.isHls && (
                                <audio
                                  src={buildStreamUrl(item.url, fn)}
                                  controls
                                  preload="none"
                                  className="w-full h-10"
                                />
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}

                {/* Roblox Games */}
                {structuredCard.extraGames && structuredCard.extraGames.length > 0 && (
                  <div className="space-y-2.5">
                    <h5 className="font-mono text-xs font-bold uppercase text-[#0A0A0A] dark:text-[#E4E8F0]">
                      Game Roblox ({structuredCard.extraGames.length})
                    </h5>
                    <div className="space-y-2">
                      {structuredCard.extraGames.slice(0, 8).map((g, i) => {
                        const content = (
                          <>
                            <div className="flex items-center gap-2.5 min-w-0">
                              <Gamepad2 className="w-4 h-4 text-[#38BDF8] shrink-0" />
                              <div className="min-w-0">
                                <b className="block text-xs text-[#0A0A0A] dark:text-[#E4E8F0] break-words">
                                  {g.name}
                                </b>
                                <span className="font-mono text-[10px] text-[#8993A6]">
                                  {g.visits} kunjungan · update {g.updated}
                                </span>
                              </div>
                            </div>
                            {g.url && <ExternalLink className="w-3.5 h-3.5 text-[#8993A6] shrink-0" />}
                          </>
                        );
                        return g.url ? (
                          <a
                            key={i}
                            href={g.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-3 flex items-center justify-between gap-3 hover:border-[#0077FF]"
                          >
                            {content}
                          </a>
                        ) : (
                          <div
                            key={i}
                            className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-3 flex items-center justify-between gap-3"
                          >
                            {content}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Roblox Limited Inventory */}
                {structuredCard.extraInventory && structuredCard.extraInventory.length > 0 && (
                  <div className="space-y-2.5">
                    <h5 className="font-mono text-xs font-bold uppercase text-[#0A0A0A] dark:text-[#E4E8F0]">
                      Limited ({structuredCard.extraInventory.length})
                      {structuredCard.totalRap ? ` · Total RAP ${structuredCard.totalRap}` : ''}
                    </h5>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {structuredCard.extraInventory.slice(0, 12).map((inv, i) => {
                        const content = (
                          <>
                            <b className="block text-xs text-[#0A0A0A] dark:text-[#E4E8F0] break-words">
                              {inv.name}
                            </b>
                            <span className="block font-mono text-xs font-bold text-[#0F7B53] dark:text-[#34D399]">
                              R$ {inv.rap}
                            </span>
                            <span className="block font-mono text-[10px] text-[#8993A6]">
                              Stok {inv.stock} · Awal R$ {inv.originalPrice}
                              {inv.serial ? ` · ${inv.serial}` : ''}
                            </span>
                          </>
                        );
                        return inv.url ? (
                          <a
                            key={i}
                            href={inv.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-3 space-y-1 hover:border-[#0077FF]"
                          >
                            {content}
                          </a>
                        ) : (
                          <div
                            key={i}
                            className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-3 space-y-1"
                          >
                            {content}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* COC Clan Search Cards */}
                {structuredCard.cocClans && structuredCard.cocClans.length > 0 && (
                  <div className="space-y-3">
                    {structuredCard.cocClans.slice(0, 10).map((clan, i) => (
                      <div
                        key={`${clan.tag}-${i}`}
                        className="border-2 border-[#0A0A0A] dark:border-[#2B3444] bg-[#FFFFFF] dark:bg-[#131720] p-4 space-y-3"
                      >
                        <div className="flex items-center gap-3">
                          {clan.badge ? (
                            <FallbackImg
                              src={clan.badge}
                              alt={clan.name}
                              className="w-12 h-12 object-contain shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 bg-[#0A0A0A] text-white flex items-center justify-center shrink-0">
                              <Shield className="w-5 h-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <b className="text-sm text-[#0A0A0A] dark:text-[#E4E8F0] break-words">
                                {clan.name}
                              </b>
                              <span className="px-1.5 py-0.5 font-mono text-[10px] font-bold bg-[#0077FF] text-white">
                                Lv.{clan.level}
                              </span>
                            </div>
                            <p className="font-mono text-[11px] text-[#8993A6]">
                              {[clan.tag, clan.location].filter(Boolean).join(' · ')}
                            </p>
                          </div>
                        </div>

                        {clan.chips.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {clan.chips.map((ch) => (
                              <span
                                key={ch}
                                className="px-2 py-0.5 text-[10px] font-mono border border-[#0A0A0A]/25 dark:border-[#2B3444]"
                              >
                                {ch}
                              </span>
                            ))}
                          </div>
                        )}

                        {clan.rows.length > 0 && (
                          <details className="border border-[#0A0A0A]/20 dark:border-[#2B3444] p-2.5">
                            <summary className="font-mono text-[11px] font-bold cursor-pointer">
                              Detail Clan
                            </summary>
                            <div className="mt-2 divide-y divide-[#0A0A0A]/10 dark:divide-[#2B3444]">
                              {clan.rows.map(([rk, rv]) => (
                                <div key={rk} className="py-1.5 flex justify-between text-xs gap-2">
                                  <span className="font-mono text-[#8993A6]">{rk}</span>
                                  <span className="font-bold text-right">{rv}</span>
                                </div>
                              ))}
                            </div>
                          </details>
                        )}

                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => void handleCopyMediaUrl(clan.tag)}
                            className="manga-btn-paper px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {copiedUrl === clan.tag ? (
                              <Check className="w-3.5 h-3.5 text-[#34D399]" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedUrl === clan.tag ? 'Tag Disalin' : 'Salin Tag'}</span>
                          </button>
                          <a
                            href={clan.gameUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="manga-btn-ink px-3 py-1.5 text-xs inline-flex items-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Buka di Game</span>
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Generic Smart JSON Renderer */}
            {!loading &&
              jsonResult !== null &&
              !showRaw &&
              !structuredCard &&
              tool.kind !== 'ai' &&
              tool.kind !== 'news' &&
              tool.kind !== 'lahelu' &&
              tool.kind !== 'sfx' && (
                <div className="space-y-4">
                  {(() => {
                    const hasPlayableMedia = Boolean(
                      extractedMedia &&
                        (extractedMedia.videos.length > 0 || extractedMedia.audios.length > 0)
                    );
                    const nonCoverImages =
                      extractedMedia && hasPlayableMedia
                        ? extractedMedia.images.filter((img) => img !== extractedMedia.cover)
                        : extractedMedia?.images || [];
                    const showMetaFields = flatFields.filter((row) => {
                      if (!hasPlayableMedia) return true;
                      return ![
                        'title',
                        'caption',
                        'judul',
                        'filename',
                        'extension',
                        'quality',
                        'size',
                      ].includes(row.key.toLowerCase());
                    });

                    return (
                      <>
                        {hasPlayableMedia &&
                          (extractedMedia?.cover || extractedMedia?.title) && (
                            <div className="border-2 border-[#2B3444] bg-[#131720] p-3.5 sm:p-4 flex items-center gap-3.5">
                              {extractedMedia?.cover && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    openLightbox(
                                      extractedMedia.cover!,
                                      makeDownloadName(
                                        tool.id,
                                        0,
                                        guessExtFromUrl(extractedMedia.cover!, 'jpg')
                                      )
                                    )
                                  }
                                  className="shrink-0 cursor-zoom-in border border-[#2B3444] bg-[#0C0F14] overflow-hidden"
                                >
                                  <FallbackImg
                                    src={extractedMedia.cover}
                                    alt={extractedMedia.title || tool.title}
                                    className="w-16 h-20 sm:w-20 sm:h-24 object-cover"
                                  />
                                </button>
                              )}
                              <div className="min-w-0 flex-1 space-y-1.5">
                                {extractedMedia?.title && (
                                  <p className="text-xs sm:text-sm font-bold text-[#E4E8F0] leading-snug break-words">
                                    {extractedMedia.title}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[10px] text-[#8993A6]">
                                  {extractedMedia?.videos.length ? (
                                    <span className="text-[#34D399] font-bold">
                                      {extractedMedia.videos.length} Video MP4 siap unduh
                                    </span>
                                  ) : null}
                                  {extractedMedia?.videos.length &&
                                  extractedMedia?.audios.length ? (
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
                                      <div className="w-8 h-8 bg-[#0C0F14] border border-[#00D4FF]/60 text-[#00D4FF] flex items-center justify-center shrink-0">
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
                                        className="w-9 h-9 bg-[#0077FF] text-[#FFFFFF] hover:bg-[#005CE6] flex items-center justify-center transition-colors"
                                      >
                                        <Download className="w-4 h-4" />
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() => void handleCopyMediaUrl(item.url)}
                                        title="Salin Link Video"
                                        aria-label={`Salin link ${item.label}`}
                                        className="w-9 h-9 bg-[#0C0F14] border border-[#2B3444] text-[#BFC6D4] hover:text-[#E4E8F0] hover:border-[#00D4FF] flex items-center justify-center cursor-pointer transition-colors"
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
                              nonCoverImages.length === 1
                                ? 'grid-cols-1'
                                : 'grid-cols-1 sm:grid-cols-2'
                            }`}
                          >
                            {nonCoverImages.map((src, i) => {
                              const dlName = makeDownloadName(
                                tool.id,
                                i,
                                guessExtFromUrl(src, 'png')
                              );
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
                                      <FallbackImg
                                        src={proxyImg}
                                        alt={`Hasil HD ${i + 1}`}
                                        className="w-full h-auto max-h-[560px] object-contain mx-auto bg-[#0C0F14]"
                                      />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openLightbox(proxyImg, dlName)}
                                      aria-label="Perbesar gambar HD"
                                      className="absolute top-2 right-2 p-1.5 bg-[#0C0F14]/85 border border-[#2B3444] text-[#E4E8F0] hover:border-[#00D4FF] cursor-pointer"
                                    >
                                      <Maximize2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                  <a
                                    href={buildDownloadUrl(src, dlName)}
                                    download={dlName}
                                    className="mt-auto flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-bold bg-[#191F2A] text-[#E4E8F0] hover:bg-[#0077FF] transition-colors border-t border-[#2B3444]"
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
                              <div
                                key={row.key}
                                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                              >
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
                          /\.(zip|rar|7z|apk|pdf|mp3|mp4|png|jpg|jpeg|webp|gif|xml|json)(\?|$)/i.test(
                            lk.url
                          ) ||
                          lk.label.toLowerCase().includes('download') ||
                          lk.url.toLowerCase().includes('tmpfiles.org/dl/');
                        const dlName = makeDownloadName(
                          tool.id,
                          i,
                          guessExtFromUrl(lk.url, 'bin')
                        );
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
          </motion.div>
        </div>
      )}
        </>
      )}

      {/* HD Image Lightbox */}
      <AnimatePresence>
        {lightboxSrc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 bg-[#05070A]/95 flex flex-col items-center justify-center p-4 sm:p-6"
            onClick={() => setLightboxSrc(null)}
            role="dialog"
            aria-modal="true"
            aria-label="Pratinjau Gambar HD"
          >
            <div
              className="w-full max-w-5xl flex items-center justify-between gap-3 pb-3"
              onClick={(e) => e.stopPropagation()}
            >
              <span className="font-mono text-[11px] font-bold text-[#BFC6D4] break-all">
                {lightboxName}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={
                    lightboxSrc.startsWith('blob:') ||
                    lightboxSrc.startsWith('/api/nexa/download')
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
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="flex-1 w-full max-w-5xl flex items-center justify-center min-h-0"
              onClick={(e) => e.stopPropagation()}
            >
              <img
                src={lightboxSrc}
                alt={lightboxName}
                className="max-w-full max-h-[82vh] w-auto h-auto object-contain border-2 border-[#2B3444] bg-[#0C0F14]"
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

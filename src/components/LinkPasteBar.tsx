import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  Check,
  ClipboardPaste,
  ImagePlus,
  Link2,
  Loader2,
  Search,
  Share2,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  FALLBACK_PREVIEW_BY_STYLE,
  PLATFORM_LABELS,
  type AspectRatioId,
  type MotionStyleId,
  type TemplateCategory,
  type TemplateClipSpec,
  type TemplatePlatform,
  type VideoFilterId,
  type VideoTemplate,
} from '../data/videoTemplates';
import { formatFetchError, safeFetch } from '../lib/safeFetch';

interface ResolvedLinkResponse {
  ok: boolean;
  error?: string;
  platform?: TemplatePlatform;
  title?: string;
  author?: string;
  thumbnailUrl?: string;
  originalUrl?: string;
  musicTitle?: string;
  previewAudioUrl?: string;
  usesLabel?: string;
  engineBadge?: string;
  detectedReason?: string;
  suggestedPreset?: {
    category: Exclude<TemplateCategory, 'Semua'>;
    motionStyle: MotionStyleId;
    bpm: number;
    durationSec: number;
    slotCount: number;
    aspectRatio: AspectRatioId;
    defaultFilter: VideoFilterId;
    defaultOverlayTitle: string;
    defaultOverlaySubtitle: string;
    effectTags?: string[];
    beatIntensity?: number;
    clipSpecs?: TemplateClipSpec[];
  };
}

interface SearchPresetsResponse {
  ok: boolean;
  error?: string;
  platform?: 'capcut' | 'alight-motion';
  results?: VideoTemplate[];
}

interface LinkPasteBarProps {
  authHeader: string;
  onOpenResolvedTemplate: (tpl: VideoTemplate) => void;
  onTemplateShared?: () => void;
  compact?: boolean;
}

type LinkMode = 'auto' | 'capcut' | 'alight-motion';

export function LinkPasteBar({
  authHeader,
  onOpenResolvedTemplate,
  onTemplateShared,
  compact = false,
}: LinkPasteBarProps) {
  const [urlInput, setUrlInput] = useState('');
  const [mode, setMode] = useState<LinkMode>('auto');
  const [loading, setLoading] = useState(false);
  const [searchingPlatform, setSearchingPlatform] = useState<'capcut' | 'alight-motion' | null>(null);
  const [sharing, setSharing] = useState(false);
  const [shareMsg, setShareMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [error, setError] = useState('');
  const [resolved, setResolved] = useState<VideoTemplate | null>(null);
  const [searchResults, setSearchResults] = useState<VideoTemplate[]>([]);

  const handlePasteClipboard = async () => {
    setError('');
    try {
      const txt = await navigator.clipboard.readText();
      if (txt && txt.trim()) {
        setUrlInput(txt.trim());
      } else {
        setError('Clipboard kosong. Salin link TikTok, CapCut, atau Alight Motion dulu.');
      }
    } catch {
      setError('Izin tempel otomatis ditolak browser. Tempel manual ke kolom di atas.');
    }
  };

  const runSearchPresets = async (targetPlatform: 'capcut' | 'alight-motion', customQuery?: string) => {
    setMode(targetPlatform);
    setSearchingPlatform(targetPlatform);
    setError('');
    setResolved(null);
    setSearchResults([]);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GalaxyHub',
      };
      if (authHeader) headers.Authorization = authHeader;

      const resp = await safeFetch(
        '/api/templates/search-presets',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({
            query: (customQuery ?? urlInput).trim(),
            platform: targetPlatform,
          }),
        },
        { timeoutMs: 16000, retries: 1 }
      );
      const data = (await resp.json().catch(() => ({}))) as SearchPresetsResponse;
      if (!resp.ok || !data.ok) {
        setError(data.error || 'Gagal mencari preset. Coba tempel link langsung.');
        return;
      }
      const list = Array.isArray(data.results) ? data.results : [];
      if (list.length === 0) {
        setError(
          targetPlatform === 'alight-motion'
            ? 'Tidak terdeteksi adanya Preset Alight Motion yang cocok. Pastikan kata kunci merujuk pada preset AM atau tempel langsung link Alight Motion / TikTok preset.'
            : 'Tidak terdeteksi adanya Template CapCut yang cocok. Coba kata kunci lain atau tempel langsung link CapCut / TikTok template di atas.'
        );
        return;
      }
      setSearchResults(list);
    } catch (err) {
      setError(formatFetchError(err, 'Gagal mencari preset asli. Periksa koneksi internet Anda.'));
    } finally {
      setSearchingPlatform(null);
    }
  };

  const selectPlatformMode = (nextMode: LinkMode) => {
    setMode(nextMode);
    setError('');
    setResolved(null);
    setSearchResults([]);
  };

  const handleResolve = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setError('Ketik kata kunci pencarian atau tempel link TikTok / CapCut / Alight Motion.');
      return;
    }

    // If user typed search keywords instead of a URL, run real CapCut / AM search
    if (!/^https?:\/\//i.test(trimmed)) {
      const target = mode === 'alight-motion' ? 'alight-motion' : 'capcut';
      await runSearchPresets(target, trimmed);
      return;
    }

    setLoading(true);
    setError('');
    setResolved(null);
    setSearchResults([]);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GalaxyHub',
      };
      if (authHeader) headers.Authorization = authHeader;

      const resp = await safeFetch(
        '/api/templates/resolve-link',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ url: trimmed, preferredPlatform: mode }),
        },
        { timeoutMs: 14000, retries: 1 }
      );
      const data = (await resp.json().catch(() => ({}))) as ResolvedLinkResponse;
      if (!resp.ok || !data.ok || !data.platform || !data.suggestedPreset) {
        setError(
          data.error ||
            'Link tidak terdeteksi Preset Alight Motion ataupun Template CapCut sehingga tidak dapat digunakan.'
        );
        return;
      }

      const preset = data.suggestedPreset;
      const fallbackImg = FALLBACK_PREVIEW_BY_STYLE[preset.motionStyle];
      const tpl: VideoTemplate = {
        id: `link_${Date.now()}`,
        title: (data.title || `Preset ${PLATFORM_LABELS[data.platform]}`).slice(0, 72),
        platform: data.platform,
        category: preset.category,
        description:
          data.detectedReason ||
          `Diambil dari tautan ${PLATFORM_LABELS[data.platform]}${
            data.author ? ` oleh ${data.author}` : ''
          }. Efek & musik otomatis terbawa — tinggal pasang fotomu lalu simpan MP4.`,
        author: data.author || PLATFORM_LABELS[data.platform],
        bpm: preset.bpm,
        durationSec: preset.durationSec,
        slotCount: preset.slotCount,
        aspectRatio: preset.aspectRatio,
        motionStyle: preset.motionStyle,
        defaultFilter: preset.defaultFilter,
        defaultOverlayTitle: preset.defaultOverlayTitle,
        defaultOverlaySubtitle: preset.defaultOverlaySubtitle,
        accentColor: data.platform === 'alight-motion' ? '#D61F26' : '#0F7B53',
        usesLabel: data.usesLabel || 'Dari Link',
        previewImage: data.thumbnailUrl || fallbackImg,
        sourceUrl: data.originalUrl || trimmed,
        musicTitle: data.musicTitle,
        previewAudioUrl: data.previewAudioUrl,
        effectTags: preset.effectTags,
        engineBadge: data.engineBadge,
        detectedReason: data.detectedReason,
        defaultBeatIntensity: preset.beatIntensity ?? 1.0,
        clipSpecs: preset.clipSpecs,
        isCustom: true,
      };
      setResolved(tpl);
      setShareMsg(null);
    } catch (err) {
      setError(formatFetchError(err, 'Gagal membaca link. Periksa koneksi internet Anda.'));
    } finally {
      setLoading(false);
    }
  };

  const handleShareToPublicCatalog = async () => {
    if (!resolved?.sourceUrl) return;
    setSharing(true);
    setShareMsg(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'GalaxyHub',
      };
      if (authHeader) headers.Authorization = authHeader;

      const resp = await safeFetch(
        '/api/templates/submit-public',
        {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({
            url: resolved.sourceUrl,
            title: resolved.title,
            editorName: resolved.author,
          }),
        },
        { timeoutMs: 14000, retries: 1 }
      );
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok) {
        setShareMsg({
          type: 'err',
          text: data?.error || 'Gagal membagikan ke katalog publik. Pastikan Anda sudah login.',
        });
        return;
      }
      setShareMsg({
        type: 'ok',
        text: data.alreadyExists
          ? 'Template ini sudah ada di katalog publik dan siap dipakai semua user.'
          : 'Berhasil masuk katalog publik! Semua user langsung bisa memakai preset ini secara real-time.',
      });
      onTemplateShared?.();
    } catch (err) {
      setShareMsg({
        type: 'err',
        text: formatFetchError(err, 'Koneksi gagal saat membagikan ke katalog publik.'),
      });
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className={compact ? 'space-y-3 min-w-0' : 'manga-panel p-4 sm:p-5 bg-[#FFFFFF] space-y-3 min-w-0 mr-[4px] sm:mr-0'}>
      {/* Mode & Real Preset Search Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 font-mono text-[11px] font-bold text-[#0A0A0A]">
          <Link2 className="w-3.5 h-3.5 text-[#D61F26]" />
          <span>Cari atau Tempel Link Template CapCut &amp; Alight Motion</span>
        </div>
        <button
          type="button"
          onClick={() => selectPlatformMode('auto')}
          className={`px-2 py-1 text-[10px] font-mono font-bold border border-[#0A0A0A] cursor-pointer ${
            mode === 'auto' ? 'bg-[#0A0A0A] text-white' : 'bg-[#FAF8F3] text-[#52504A]'
          }`}
        >
          Deteksi Otomatis
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={loading || searchingPlatform !== null}
          onClick={() => selectPlatformMode('capcut')}
          className={`px-3 py-2.5 border-2 border-[#0A0A0A] font-display text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mode === 'capcut'
              ? 'bg-[#0F7B53] text-white shadow-[3px_3px_0px_#0A0A0A]'
              : 'bg-[#FAF8F3] text-[#0A0A0A] hover:bg-[#E9F7F1]'
          }`}
        >
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span>Template CapCut</span>
        </button>

        <button
          type="button"
          disabled={loading || searchingPlatform !== null}
          onClick={() => selectPlatformMode('alight-motion')}
          className={`px-3 py-2.5 border-2 border-[#0A0A0A] font-display text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            mode === 'alight-motion'
              ? 'bg-[#D61F26] text-white shadow-[3px_3px_0px_#0A0A0A]'
              : 'bg-[#FAF8F3] text-[#0A0A0A] hover:bg-[#FEE2E2]'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 shrink-0" />
          <span>Alight Motion</span>
        </button>
      </div>

      <form onSubmit={handleResolve} className="space-y-2.5">
        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1 min-w-0 flex items-stretch">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (error) setError('');
              }}
              placeholder={
                mode === 'capcut'
                  ? 'Tempel link Template CapCut atau ketik judul...'
                  : mode === 'alight-motion'
                    ? 'Tempel link Preset Alight Motion atau ketik kata kunci...'
                    : 'Tempel link Template CapCut / Preset Alight Motion...'
              }
              className="manga-input w-full pl-3.5 pr-10 py-2.5 text-xs sm:text-sm font-medium min-h-[44px]"
              aria-label="Tempel link video atau cari preset"
            />
            {urlInput ? (
              <button
                type="button"
                onClick={() => {
                  setUrlInput('');
                  setResolved(null);
                  setSearchResults([]);
                  setError('');
                }}
                aria-label="Bersihkan kolom"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#52504A] hover:text-[#0A0A0A] p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePasteClipboard}
                aria-label="Tempel dari clipboard"
                title="Tempel dari clipboard"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-[#52504A] hover:text-[#D61F26] p-1.5 cursor-pointer"
              >
                <ClipboardPaste className="w-4 h-4" />
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading || searchingPlatform !== null}
            className="manga-btn-crimson w-full sm:w-auto px-5 py-2.5 text-xs sm:text-sm min-h-[44px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
          >
            {loading || searchingPlatform !== null ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>{searchingPlatform !== null ? 'Mencari...' : 'Mendeteksi Link...'}</span>
              </>
            ) : (
              <>
                <span>Proses Link / Cari</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>
      </form>

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="border-2 border-[#0A0A0A] bg-[#FEE2E2] text-[#991B1B] px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2"
          >
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </motion.div>
        )}

        {resolved && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="border-[2.5px] border-[#0A0A0A] bg-[#FAF8F3] p-3.5 flex flex-col sm:flex-row sm:items-center gap-3.5"
          >
            <div className="w-24 sm:w-28 aspect-[3/4] shrink-0 border-2 border-[#0A0A0A] bg-[#0A0A0A] overflow-hidden relative">
              <img
                src={resolved.previewImage}
                alt={resolved.title}
                referrerPolicy="no-referrer"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src =
                    FALLBACK_PREVIEW_BY_STYLE[resolved.motionStyle];
                }}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-1 left-1 right-1 bg-[#0A0A0A]/85 text-white font-mono text-[9px] font-bold px-1.5 py-0.5 text-center truncate">
                {resolved.engineBadge || PLATFORM_LABELS[resolved.platform]}
              </span>
            </div>

            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono font-bold">
                <span className="px-2 py-0.5 bg-[#D61F26] text-white border border-[#0A0A0A]">
                  {PLATFORM_LABELS[resolved.platform]}
                </span>
                <span className="px-2 py-0.5 bg-white text-[#0A0A0A] border border-[#0A0A0A]">
                  {resolved.durationSec}s · {resolved.bpm} BPM · {resolved.slotCount} Slot Foto
                </span>
              </div>
              <div className="font-display text-sm sm:text-base text-[#0A0A0A] line-clamp-2">
                {resolved.title}
              </div>
              <div className="text-xs text-[#52504A] font-medium truncate">
                Kreator: {resolved.author}
                {resolved.musicTitle ? ` · Musik: ${resolved.musicTitle}` : ''}
              </div>
              {resolved.detectedReason && (
                <div className="text-[11px] font-semibold text-[#0F7B53] leading-snug">
                  {resolved.detectedReason}
                </div>
              )}
              {resolved.effectTags && resolved.effectTags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {resolved.effectTags.map((tag) => (
                    <span
                      key={tag}
                      className="px-1.5 py-0.5 bg-[#ECEAE3] border border-[#0A0A0A] font-mono text-[9px] font-bold text-[#0A0A0A]"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap sm:flex-col gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onOpenResolvedTemplate({
                    ...resolved,
                    autoPlayWithSound: true,
                  })
                }
                className="manga-btn-ink px-4 py-2.5 text-xs inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[42px]"
              >
                <ImagePlus className="w-3.5 h-3.5 text-[#19C37D]" />
                <span>Pasang Foto &amp; Putar</span>
              </button>
              <button
                type="button"
                disabled={sharing || shareMsg?.type === 'ok'}
                onClick={handleShareToPublicCatalog}
                className="manga-btn-crimson px-3 py-2 text-[11px] inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer disabled:opacity-65"
              >
                {sharing ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : shareMsg?.type === 'ok' ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <Share2 className="w-3 h-3" />
                )}
                <span>{shareMsg?.type === 'ok' ? 'Sudah Dibagikan' : 'Masuk Katalog Publik'}</span>
              </button>
            </div>
          </motion.div>
        )}

        {searchResults.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className="space-y-2.5 pt-1"
          >
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono font-bold text-[#0A0A0A]">
              <span>
                Hasil Pencarian ({searchResults.length})
              </span>
              <button
                type="button"
                onClick={() => setSearchResults([])}
                className="text-[#D61F26] hover:underline cursor-pointer"
              >
                Tutup
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {searchResults.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() =>
                    onOpenResolvedTemplate({
                      ...item,
                      autoPlayWithSound: true,
                    })
                  }
                  className="border-2 border-[#0A0A0A] bg-[#FAF8F3] hover:bg-white p-2.5 flex items-center gap-3 text-left cursor-pointer transition-colors"
                >
                  <div className="w-16 aspect-[3/4] shrink-0 border-2 border-[#0A0A0A] bg-[#0A0A0A] overflow-hidden">
                    <img
                      src={item.previewImage || FALLBACK_PREVIEW_BY_STYLE[item.motionStyle]}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        (e.currentTarget as HTMLImageElement).src =
                          FALLBACK_PREVIEW_BY_STYLE[item.motionStyle];
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1 text-[9px] font-mono font-bold">
                      <span
                        className={`px-1.5 py-0.5 border border-[#0A0A0A] ${
                          item.platform === 'alight-motion'
                            ? 'bg-[#D61F26] text-white'
                            : 'bg-[#0F7B53] text-white'
                        }`}
                      >
                        {PLATFORM_LABELS[item.platform]}
                      </span>
                      <span className="px-1.5 py-0.5 bg-white border border-[#0A0A0A] text-[#0A0A0A]">
                        {item.slotCount} Foto · {item.durationSec}s
                      </span>
                    </div>
                    <div className="font-display text-xs sm:text-sm text-[#0A0A0A] line-clamp-2">
                      {item.title}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-[#D61F26] inline-flex items-center gap-1">
                      <ImagePlus className="w-3 h-3" />
                      <span>Pakai &amp; Pasang Foto</span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {shareMsg && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            className={`border-2 border-[#0A0A0A] px-3.5 py-2 text-xs font-bold ${
              shareMsg.type === 'ok'
                ? 'bg-[#E6F7F0] text-[#0F7B53]'
                : 'bg-[#FEE2E2] text-[#991B1B]'
            }`}
          >
            {shareMsg.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

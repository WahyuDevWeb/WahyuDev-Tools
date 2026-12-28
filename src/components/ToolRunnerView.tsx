import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Download,
  ExternalLink,
  Heart,
  KeyRound,
  Loader2,
  Play,
  RefreshCw,
  Volume2,
} from 'lucide-react';
import { CATEGORY_MAP } from '../data/toolsCatalog';
import {
  callNexa,
  copyTextToClipboard,
  safeUrl,
  type NexaMediaResult,
} from '../lib/nexaApi';
import type { ToolDefinition } from '../types/tools';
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

function buildInitialValues(tool: ToolDefinition): Record<string, string> {
  const vals: Record<string, string> = {};
  for (const f of tool.fields) {
    vals[f.key] = f.defaultValue ?? '';
  }
  return vals;
}

function collectMediaLinks(obj: unknown, depth = 0): { images: string[]; videos: string[]; audios: string[]; links: { label: string; url: string }[] } {
  const images: string[] = [];
  const videos: string[] = [];
  const audios: string[] = [];
  const links: { label: string; url: string }[] = [];
  const seen = new Set<string>();

  const walk = (node: unknown, keyName: string, lvl: number) => {
    if (lvl > 5 || node == null) return;
    if (typeof node === 'string') {
      const url = safeUrl(node);
      if (!url || seen.has(url)) return;
      const lower = url.toLowerCase();
      const lk = keyName.toLowerCase();
      if (/\.(png|jpg|jpeg|webp|gif)(\?|$)/.test(lower) || lk.includes('avatar') || lk.includes('thumb') || lk.includes('cover') || lk.includes('image') || lk.includes('photo') || lk === 'pp') {
        seen.add(url);
        images.push(url);
      } else if (/\.(mp4|webm|mov)(\?|$)/.test(lower) || lk.includes('video') || lk === 'hd' || lk === 'sd') {
        seen.add(url);
        videos.push(url);
      } else if (/\.(mp3|m4a|wav|ogg)(\?|$)/.test(lower) || lk.includes('audio') || lk.includes('music') || lk.includes('mp3')) {
        seen.add(url);
        audios.push(url);
      } else if (lk.includes('url') || lk.includes('link') || lk.includes('download')) {
        seen.add(url);
        links.push({ label: keyName || 'Buka Tautan', url });
      }
      return;
    }
    if (Array.isArray(node)) {
      node.slice(0, 16).forEach((item) => walk(item, keyName, lvl + 1));
      return;
    }
    if (typeof node === 'object') {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        walk(v, k, lvl + 1);
      }
    }
  };

  walk(obj, '', depth);
  return { images: images.slice(0, 8), videos: videos.slice(0, 4), audios: audios.slice(0, 4), links: links.slice(0, 10) };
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
  const [jsonResult, setJsonResult] = useState<unknown>(null);
  const [copied, setCopied] = useState(false);
  const [showRaw, setShowRaw] = useState(false);
  const [sfxAudio, setSfxAudio] = useState<string | null>(null);
  const [sfxLoading, setSfxLoading] = useState<string | null>(null);

  const isSpecialView =
    tool.kind === 'quran' ||
    tool.kind === 'sholat' ||
    tool.kind === 'doa' ||
    tool.kind === 'komik';

  useEffect(() => {
    setValues(buildInitialValues(tool));
    setError('');
    setJsonResult(null);
    setShowRaw(false);
    setSfxAudio(null);
    setMediaResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });

    if (tool.autoRun && !isSpecialView) {
      void runTool(buildInitialValues(tool));
    }
  }, [tool.id]);

  useEffect(() => {
    return () => {
      if (mediaResult?.blobUrl) {
        URL.revokeObjectURL(mediaResult.blobUrl);
      }
    };
  }, [mediaResult]);

  const runTool = async (overrideVals?: Record<string, string>) => {
    const activeVals = overrideVals ?? values;
    for (const f of tool.fields) {
      if (f.required && !(activeVals[f.key] || '').trim()) {
        setError(`Mohon isi kolom "${f.label}" terlebih dahulu.`);
        return;
      }
    }

    setLoading(true);
    setError('');
    setJsonResult(null);
    setSfxAudio(null);
    setMediaResult((prev) => {
      if (prev?.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return null;
    });

    try {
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

  const playSfxDetail = async (rawUrl: string) => {
    setSfxLoading(rawUrl);
    try {
      const res = await callNexa('/api/soundeffect/detail', { url: rawUrl });
      if (res.type === 'json') {
        const extracted = collectMediaLinks(res.data);
        if (extracted.audios[0]) {
          setSfxAudio(extracted.audios[0]);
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
  const extractedMedia = jsonResult ? collectMediaLinks(jsonResult) : null;
  const flatFields = jsonResult ? extractFlatFields(jsonResult) : [];

  return (
    <div className="space-y-6">
      {/* Tool Header Bar */}
      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#1A1A18] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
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
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-semibold text-[#52504A] dark:text-[#A6A196]">
              {category && (
                <span className="text-[#0A0A0A] dark:text-[#F3EFE6]">
                  {category.chapterCode}. {category.shortLabel}
                </span>
              )}
              {tool.badge && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#D61F26] dark:text-[#FF6B6B]">{tool.badge}</span>
                </>
              )}
              {tool.requiresKey && (
                <>
                  <span aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      apiKeyConfigured ? 'text-[#0F7B53] dark:text-[#22C58B]' : 'text-[#B45309] dark:text-[#F59E0B]'
                    }`}
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>{apiKeyConfigured ? 'Key aktif' : 'Perlu server key'}</span>
                  </span>
                </>
              )}
            </div>
            <h2 className="font-display text-xl sm:text-3xl text-[#0A0A0A] dark:text-[#F3EFE6] leading-tight">
              {tool.title}
            </h2>
            <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#A6A196] font-medium">
              {tool.subtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleFavorite}
          className={`manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-2 cursor-pointer shrink-0 self-start sm:self-center ${
            isFavorite ? 'bg-[#ECEAE3] dark:bg-[#252522] text-[#D61F26] dark:text-[#FF6B6B]' : ''
          }`}
        >
          <Heart className={`w-4 h-4 ${isFavorite ? 'fill-[#D61F26] text-[#D61F26] dark:text-[#FF6B6B]' : ''}`} />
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
            className="lg:col-span-5 manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#1A1A18] space-y-4"
          >
            <div className="flex items-center gap-2.5 border-b-2 border-[#0A0A0A] dark:border-[#EBE6DA] pb-3">
              <div className="w-9 h-9 bg-[#0A0A0A] text-[#FAF8F3] flex items-center justify-center shrink-0">
                <ToolIcon name={tool.icon} className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#F3EFE6]">
                  Panel Input
                </h3>
                <p className="font-mono text-[10px] text-[#52504A] dark:text-[#A6A196]">
                  {tool.fields.length === 0 ? 'Otomatis dijalankan' : `${tool.fields.length} parameter`}
                </p>
              </div>
            </div>

            {tool.requiresKey && !apiKeyConfigured && (
              <div className="border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FAF8F3] dark:bg-[#111110] p-3.5 text-xs text-[#B45309] dark:text-[#F59E0B] font-semibold leading-relaxed">
                Fitur ini membutuhkan API Key NexaDev. Silakan aktifkan Auto-Login NexaDev di Panel Admin atau atur variabel{' '}
                <code className="font-mono bg-white dark:bg-[#1A1A18] px-1 border border-[#0A0A0A]/20 dark:border-[#EBE6DA]/20">NEXA_API_KEY</code> di server.
              </div>
            )}

            {tool.fields.length === 0 ? (
              <p className="text-xs text-[#52504A] dark:text-[#A6A196] font-medium leading-relaxed">
                Klik tombol di bawah untuk memuat hasil terbaru secara langsung.
              </p>
            ) : (
              <div className="space-y-3.5">
                {tool.fields.map((field) => (
                  <label key={field.key} className="block space-y-1.5">
                    <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#F3EFE6] flex items-center justify-between">
                      <span>{field.label}</span>
                      {field.required && (
                        <span className="font-mono text-[10px] text-[#D61F26] dark:text-[#FF6B6B]">WAJIB</span>
                      )}
                    </span>
                    {field.type === 'textarea' ? (
                      <textarea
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
                        type={field.type}
                        value={values[field.key] ?? ''}
                        onChange={(e) =>
                          setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        className="manga-input w-full px-3 py-2.5 text-xs sm:text-sm font-medium"
                      />
                    )}
                    {field.helper && (
                      <span className="block text-[10px] text-[#52504A] dark:text-[#A6A196]">{field.helper}</span>
                    )}
                  </label>
                ))}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="manga-btn-crimson w-full py-3 px-5 text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Memproses...</span>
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
          <div className="lg:col-span-7 manga-panel p-5 sm:p-6 bg-[#FAF8F3] dark:bg-[#111110] screentone-light space-y-4 min-h-[300px]">
            <div className="flex items-center justify-between gap-2 border-b-2 border-[#0A0A0A] dark:border-[#EBE6DA] pb-3 bg-[#FFFFFF] dark:bg-[#1A1A18] -mx-5 -mt-5 sm:-mx-6 sm:-mt-6 px-5 py-3.5 sm:px-6">
              <span className="font-display text-sm sm:text-base text-[#0A0A0A] dark:text-[#F3EFE6]">
                Hasil Output
              </span>
              <div className="flex items-center gap-2">
                {jsonResult !== null && (
                  <button
                    type="button"
                    onClick={() => setShowRaw((s) => !s)}
                    className="manga-tap px-2.5 py-1 border border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FAF8F3] dark:bg-[#111110] font-mono text-[10px] font-bold cursor-pointer"
                  >
                    {showRaw ? 'Tampilan Rapi' : 'Data Mentah'}
                  </button>
                )}
              </div>
            </div>

            {error && (
              <div className="border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FAF8F3] dark:bg-[#111110] text-[#D61F26] dark:text-[#FF6B6B] p-4 text-xs font-bold shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#3D3B35]">
                {error}
              </div>
            )}

            {loading && (
              <div className="py-16 text-center space-y-3">
                <Loader2 className="w-8 h-8 animate-spin mx-auto text-[#D61F26] dark:text-[#FF6B6B]" />
                <p className="font-mono text-xs font-bold text-[#52504A] dark:text-[#A6A196]">
                  Menghubungi layanan WahyuDev Tools...
                </p>
              </div>
            )}

            {!loading && !error && !mediaResult && jsonResult === null && (
              <div className="py-16 text-center space-y-2">
                <div className="w-12 h-12 mx-auto bg-[#0A0A0A] text-[#FAF8F3] border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[3px_3px_0px_#D61F26] flex items-center justify-center">
                  <ToolIcon name={tool.icon} className="w-5 h-5" />
                </div>
                <p className="font-display text-base text-[#0A0A0A] dark:text-[#F3EFE6]">Siap Dijalankan</p>
                <p className="text-xs text-[#52504A] dark:text-[#A6A196] max-w-xs mx-auto font-medium">
                  Lengkapi kolom di panel sebelah kiri lalu tekan <strong>Jalankan Tool</strong>.
                </p>
              </div>
            )}

            {/* Binary Media Result */}
            {!loading && mediaResult && (
              <div className="space-y-4">
                <div className="border-[3px] border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[5px_5px_0px_#0A0A0A] dark:shadow-[5px_5px_0px_#3D3B35] bg-[#0A0A0A] overflow-hidden">
                  {mediaResult.mime.startsWith('video/') ? (
                    <video
                      src={mediaResult.blobUrl}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="w-full max-h-[520px] mx-auto"
                    />
                  ) : mediaResult.mime.startsWith('audio/') ? (
                    <div className="p-6 bg-[#FFFFFF] dark:bg-[#1A1A18]">
                      <audio src={mediaResult.blobUrl} controls className="w-full" />
                    </div>
                  ) : (
                    <img
                      src={mediaResult.blobUrl}
                      alt={tool.title}
                      className="w-full h-auto max-h-[540px] object-contain mx-auto bg-[#FFFFFF] dark:bg-[#1A1A18]"
                    />
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={mediaResult.blobUrl}
                    download={mediaResult.filename}
                    className="manga-btn-ink px-5 py-2.5 text-xs inline-flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    <span>Simpan File</span>
                  </a>
                </div>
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
                    {copied ? <Check className="w-3.5 h-3.5 text-[#0F7B53] dark:text-[#22C58B]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <pre className="bg-[#0A0A0A] text-[#FAF8F3] border-2 border-[#0A0A0A] dark:border-[#EBE6DA] p-4 text-[11px] font-mono overflow-x-auto max-h-[460px]">
                  {JSON.stringify(jsonResult, null, 2)}
                </pre>
              </div>
            )}

            {/* AI Response Card */}
            {!loading && jsonResult !== null && !showRaw && tool.kind === 'ai' && (
              <div className="bg-[#FFFFFF] dark:bg-[#1A1A18] border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[4px_4px_0px_#0A0A0A] dark:shadow-[4px_4px_0px_#3D3B35] p-5 space-y-4">
                <div className="whitespace-pre-wrap text-xs sm:text-sm text-[#0A0A0A] dark:text-[#F3EFE6] leading-relaxed font-medium">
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
                      className="bg-[#FFFFFF] dark:bg-[#1A1A18] border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#3D3B35] p-4 flex gap-3 items-start"
                    >
                      {img && (
                        <img
                          src={img}
                          alt={title}
                          referrerPolicy="no-referrer"
                          className="w-20 h-20 object-cover border border-[#0A0A0A] dark:border-[#EBE6DA] shrink-0"
                        />
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <h4 className="font-bold text-xs sm:text-sm text-[#0A0A0A] dark:text-[#F3EFE6] leading-snug">
                          {title}
                        </h4>
                        {Boolean(desc) && (
                          <p className="text-[11px] text-[#52504A] dark:text-[#A6A196] line-clamp-2">{String(desc)}</p>
                        )}
                        {link && (
                          <a
                            href={link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-bold text-[#D61F26] dark:text-[#FF6B6B] hover:underline pt-1"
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
                  return (
                    <div key={idx} className="bg-[#FFFFFF] dark:bg-[#1A1A18] border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#3D3B35] overflow-hidden">
                      <div className="p-3 border-b border-[#0A0A0A]/15 dark:border-[#EBE6DA]/15 text-xs font-bold text-[#0A0A0A] dark:text-[#F3EFE6]">
                        {title}
                      </div>
                      {media && (
                        isVid ? (
                          <video src={media} controls className="w-full max-h-72 bg-[#0A0A0A]" />
                        ) : (
                          <img src={media} alt={title} referrerPolicy="no-referrer" className="w-full h-auto max-h-72 object-contain bg-[#FAF8F3] dark:bg-[#111110]" />
                        )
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
                  <div className="bg-[#0A0A0A] p-4 border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[4px_4px_0px_#D61F26] space-y-2">
                    <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#FAF8F3]">
                      <Volume2 className="w-3.5 h-3.5 text-[#FF6B6B]" />
                      <span>PEMUTAR EFEK SUARA</span>
                    </div>
                    <audio src={sfxAudio} controls autoPlay className="w-full h-10" />
                  </div>
                )}
                <div className="divide-y divide-[#0A0A0A]/15 dark:divide-[#EBE6DA]/15 border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FFFFFF] dark:bg-[#1A1A18]">
                  {listItems.slice(0, 12).map((item, idx) => {
                    const title = String(item.title || item.name || `SFX #${idx + 1}`);
                    const rawUrl = typeof item.url === 'string' ? item.url : typeof item.link === 'string' ? item.link : '';
                    return (
                      <div key={idx} className="px-4 py-3 flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#F3EFE6] truncate">{title}</span>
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
                  {extractedMedia && extractedMedia.images.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {extractedMedia.images.map((src, i) => (
                        <div key={i} className="border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FFFFFF] dark:bg-[#1A1A18] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#3D3B35] overflow-hidden">
                          <img
                            src={src}
                            alt={`Preview ${i + 1}`}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-72 object-contain bg-[#FAF8F3] dark:bg-[#111110]"
                          />
                          <a
                            href={src}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block text-center py-2 text-[11px] font-bold bg-[#0A0A0A] text-[#FAF8F3] hover:bg-[#D61F26] transition-colors"
                          >
                            Buka / Unduh Gambar
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  {extractedMedia && extractedMedia.videos.length > 0 && (
                    <div className="space-y-3">
                      {extractedMedia.videos.map((src, i) => (
                        <div key={i} className="border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#0A0A0A] shadow-[3px_3px_0px_#D61F26] overflow-hidden">
                          <video src={src} controls className="w-full max-h-96" />
                          <a
                            href={src}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-center gap-1.5 py-2 text-xs font-bold bg-[#FAF8F3] dark:bg-[#111110] text-[#0A0A0A] dark:text-[#F3EFE6] border-t-2 border-[#0A0A0A] dark:border-[#EBE6DA]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Unduh Video #{i + 1}</span>
                          </a>
                        </div>
                      ))}
                    </div>
                  )}

                  {extractedMedia && extractedMedia.audios.length > 0 && (
                    <div className="space-y-2">
                      {extractedMedia.audios.map((src, i) => (
                        <div key={i} className="p-3 border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FFFFFF] dark:bg-[#1A1A18]">
                          <audio src={src} controls className="w-full h-10" />
                        </div>
                      ))}
                    </div>
                  )}

                  {flatFields.length > 0 && (
                    <div className="border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FFFFFF] dark:bg-[#1A1A18] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#3D3B35] divide-y divide-[#0A0A0A]/15 dark:divide-[#EBE6DA]/15">
                      {flatFields.map((row) => (
                        <div key={row.key} className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                          <span className="font-mono text-[10px] font-bold uppercase text-[#52504A] dark:text-[#A6A196]">
                            {row.key}
                          </span>
                          <span className="text-xs font-bold text-[#0A0A0A] dark:text-[#F3EFE6] sm:text-right break-words max-w-md whitespace-pre-wrap">
                            {row.value}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {extractedMedia && extractedMedia.links.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {extractedMedia.links.map((lk, i) => (
                        <a
                          key={i}
                          href={lk.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{lk.label.toUpperCase()}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              )}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Clock,
  CloudUpload,
  Copy,
  ExternalLink,
  FileText,
  Film,
  Headphones,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { uploadMediaForTool, type UploadedFileMeta } from '../lib/nexaApi';

interface UploadItem {
  id: string;
  fileName: string;
  fileType: string;
  status: 'uploading' | 'done' | 'error';
  meta?: UploadedFileMeta;
  error?: string;
  expiresAtMs?: number | null;
}

const pad2 = (n: number) => String(n).padStart(2, '0');

function formatDurationLeft(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${d ? `${d} hari ` : ''}${pad2(h)}:${pad2(m)}:${pad2(s % 60)}`;
}

export function UploaderView() {
  const [items, setItems] = useState<UploadItem[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const hasActiveExpiry = items.some((it) => it.status === 'done' && it.expiresAtMs && !it.meta?.permanent);
    if (!hasActiveExpiry) return;
    const t = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(t);
  }, [items]);

  const handleFiles = (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;

    files.forEach(async (file) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setItems((prev) => [
        { id, fileName: file.name, fileType: file.type, status: 'uploading' },
        ...prev,
      ]);
      try {
        const meta = await uploadMediaForTool(file);
        let expiresAtMs: number | null = null;
        if (meta.remainingSeconds != null && !Number.isNaN(Number(meta.remainingSeconds))) {
          expiresAtMs = Date.now() + Number(meta.remainingSeconds) * 1000;
        } else if (meta.expiresAtUnix) {
          expiresAtMs = Number(meta.expiresAtUnix) * 1000;
        } else if (meta.expiresAt) {
          const parsed = Date.parse(meta.expiresAt);
          if (!Number.isNaN(parsed)) expiresAtMs = parsed;
        }
        setItems((prev) =>
          prev.map((it) =>
            it.id === id ? { ...it, status: 'done', meta, expiresAtMs } : it
          )
        );
      } catch (err) {
        setItems((prev) =>
          prev.map((it) =>
            it.id === id
              ? {
                  ...it,
                  status: 'error',
                  error: err instanceof Error ? err.message : 'Gagal mengunggah berkas.',
                }
              : it
          )
        );
      }
    });
  };

  const copyLink = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="manga-panel p-6 sm:p-8 bg-[#FFFFFF] dark:bg-[#12151B] space-y-5">
        <div className="text-center space-y-2 max-w-xl mx-auto">
          <div className="w-14 h-14 mx-auto bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0A0A0A] flex items-center justify-center">
            <CloudUpload className="w-7 h-7" />
          </div>
          <h3 className="font-display text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#E6E9EF]">
            Pusat Unggah Berkas
          </h3>
          <p className="text-xs sm:text-sm text-[#52504A] dark:text-[#8B95A7] font-medium">
            Unggah <b>gambar</b> (JPG, PNG, WEBP, GIF), <b>video</b> (MP4, WEBM, MOV), atau{' '}
            <b>audio</b> (MP3, WAV, OGG, M4A, FLAC) hingga <b>100 MB</b> per berkas untuk
            mendapatkan URL langsung.
          </p>
        </div>

        <div
          onDragEnter={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            setDragOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`border-[3px] border-dashed p-8 sm:p-10 text-center cursor-pointer transition-colors ${
            dragOver
              ? 'border-[#0077FF] bg-[#0077FF]/10'
              : 'border-[#0A0A0A]/40 dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] hover:border-[#0077FF]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*"
            onChange={(e) => {
              if (e.target.files) handleFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
          <CloudUpload className="w-10 h-10 mx-auto text-[#38BDF8] mb-3" />
          <p className="text-sm font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
            Seret &amp; lepas berkas di sini, atau{' '}
            <span className="underline text-[#38BDF8]">pilih file</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 mt-4">
            <span className="px-2.5 py-1 text-[11px] font-mono font-bold border border-[#0A0A0A]/30 dark:border-[#2E3646] inline-flex items-center gap-1">
              <ImageIcon className="w-3.5 h-3.5" /> Gambar
            </span>
            <span className="px-2.5 py-1 text-[11px] font-mono font-bold border border-[#0A0A0A]/30 dark:border-[#2E3646] inline-flex items-center gap-1">
              <Film className="w-3.5 h-3.5" /> Video
            </span>
            <span className="px-2.5 py-1 text-[11px] font-mono font-bold border border-[#0A0A0A]/30 dark:border-[#2E3646] inline-flex items-center gap-1">
              <Headphones className="w-3.5 h-3.5" /> Audio
            </span>
            <span className="px-2.5 py-1 text-[11px] font-mono font-bold border border-[#0A0A0A]/30 dark:border-[#2E3646]">
              Maks. 100 MB
            </span>
          </div>
        </div>
      </div>

      {items.length > 0 && (
        <div className="space-y-3">
          {items.map((item) => {
            const m = item.meta;
            const url = m?.url || '';
            const mime = m?.mime || item.fileType || '';
            const kind =
              /^video\//.test(mime) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(url)
                ? 'video'
                : /^audio\//.test(mime) || /\.(mp3|wav|ogg|m4a|flac)(\?|$)/i.test(url)
                ? 'audio'
                : /^image\//.test(mime) || /\.(jpe?g|png|webp|gif|avif)(\?|$)/i.test(url)
                ? 'image'
                : 'file';

            const leftSeconds =
              item.expiresAtMs != null ? (item.expiresAtMs - nowMs) / 1000 : null;
            const expired = leftSeconds != null && leftSeconds <= 0;

            return (
              <div
                key={item.id}
                className="manga-panel p-4 sm:p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-3"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 shrink-0">
                    {item.status === 'uploading' ? (
                      <Loader2 className="w-5 h-5 animate-spin text-[#38BDF8]" />
                    ) : item.status === 'error' ? (
                      <AlertTriangle className="w-5 h-5 text-[#38BDF8]" />
                    ) : (
                      <Check className="w-5 h-5 text-[#0F7B53]" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <h4 className="font-bold text-sm text-[#0A0A0A] dark:text-[#E6E9EF] break-all">
                      {m?.name || item.fileName}
                    </h4>
                    {item.status === 'uploading' && (
                      <p className="font-mono text-xs text-[#52504A] dark:text-[#8B95A7]">
                        Sedang mengunggah ke server...
                      </p>
                    )}
                    {item.status === 'error' && (
                      <p className="font-mono text-xs font-bold text-[#38BDF8]">
                        {item.error}
                      </p>
                    )}
                    {item.status === 'done' && m && (
                      <>
                        <p className="font-mono text-xs text-[#0077FF] dark:text-[#38BDF8] break-all">
                          {url}
                        </p>
                        {(m.sizeHuman || m.extension || m.expiresIn) && (
                          <p className="font-mono text-[11px] text-[#52504A] dark:text-[#8B95A7]">
                            {[
                              m.sizeHuman,
                              m.extension?.toUpperCase(),
                              m.expiresIn && !m.permanent ? `Disimpan ${m.expiresIn}` : '',
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        )}
                        {m.permanent ? (
                          <p className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#0F7B53]">
                            <Check className="w-3.5 h-3.5" />
                            <span>Permanen</span>
                          </p>
                        ) : leftSeconds != null ? (
                          <p
                            className={`inline-flex items-center gap-1 font-mono text-[11px] font-bold ${
                              expired ? 'text-[#38BDF8]' : 'text-[#0F7B53]'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5" />
                            <span>
                              {expired
                                ? 'Sudah kedaluwarsa'
                                : `${m.autoDelete ? 'Terhapus otomatis dalam' : 'Kedaluwarsa dalam'} ${formatDurationLeft(
                                    leftSeconds
                                  )}`}
                            </span>
                          </p>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>

                {item.status === 'done' && url && (
                  <>
                    {kind === 'image' && (
                      <img
                        src={url}
                        alt={m?.name || item.fileName}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        className="max-h-72 border-2 border-[#0A0A0A] dark:border-[#2E3646] object-contain bg-[#FAF8F3] dark:bg-[#0B0D10]"
                      />
                    )}
                    {kind === 'video' && (
                      <video
                        src={url}
                        controls
                        playsInline
                        preload="metadata"
                        className="max-h-72 w-full border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-black"
                      />
                    )}
                    {kind === 'audio' && (
                      <audio controls preload="none" src={url} className="w-full h-10" />
                    )}

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void copyLink(item.id, url)}
                        className="manga-btn-crimson px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedId === item.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedId === item.id ? 'Disalin' : 'Salin Link'}</span>
                      </button>
                      <a
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="manga-btn-paper px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Buka</span>
                      </a>
                      {m?.infoUrl && (
                        <a
                          href={m.infoUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="manga-btn-paper px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>Info File</span>
                        </a>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

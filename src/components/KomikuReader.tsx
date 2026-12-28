import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Search,
} from 'lucide-react';
import { callNexa, safeUrl } from '../lib/nexaApi';

interface KomikSummary {
  title?: string;
  judul?: string;
  slug?: string;
  thumb?: string;
  thumbnail?: string;
  image?: string;
  cover?: string;
  type?: string;
  tipe?: string;
  chapter?: string;
  latestChapter?: string;
  update?: string;
}

interface KomikChapterItem {
  title?: string;
  slug?: string;
  chapter?: string;
  date?: string;
}

interface KomikDetail {
  title?: string;
  thumb?: string;
  thumbnail?: string;
  image?: string;
  synopsis?: string;
  sinopsis?: string;
  author?: string;
  status?: string;
  type?: string;
  genres?: string[];
  chapters?: KomikChapterItem[];
}

function extractKomikList(payload: unknown): KomikSummary[] {
  const root = payload as Record<string, unknown>;
  const data = (root?.data || root) as Record<string, unknown>;
  const arr =
    (Array.isArray(data?.latest) && data.latest) ||
    (Array.isArray(data?.manga) && data.manga) ||
    (Array.isArray(data?.results) && data.results) ||
    (Array.isArray(data?.list) && data.list) ||
    (Array.isArray(data) && data) ||
    (Array.isArray(root?.results) && root.results) ||
    [];
  return arr as KomikSummary[];
}

function extractChapterImages(payload: unknown): string[] {
  const root = payload as Record<string, unknown>;
  const data = (root?.data || root) as Record<string, unknown>;
  const rawList =
    (Array.isArray(data?.images) && data.images) ||
    (Array.isArray(data?.pages) && data.pages) ||
    (Array.isArray(data?.gambar) && data.gambar) ||
    (Array.isArray(data) && data) ||
    [];
  return rawList
    .map((item) => {
      if (typeof item === 'string') return safeUrl(item);
      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        return safeUrl(obj.url || obj.src || obj.image || obj.link);
      }
      return null;
    })
    .filter((u): u is string => Boolean(u));
}

export function KomikuView() {
  const [mode, setMode] = useState<'list' | 'detail' | 'reader'>('list');
  const [list, setList] = useState<KomikSummary[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState<KomikDetail | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [chapters, setChapters] = useState<KomikChapterItem[]>([]);
  const [chapterIndex, setChapterIndex] = useState<number>(0);
  const [chapterTitle, setChapterTitle] = useState<string>('');
  const [pages, setPages] = useState<string[]>([]);

  const loadHome = async () => {
    setLoading(true);
    setError('');
    setMode('list');
    try {
      const res = await callNexa('/komiku/home', {});
      if (res.type === 'json') {
        setList(extractKomikList(res.data));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat katalog komik.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadHome();
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      void loadHome();
      return;
    }
    setLoading(true);
    setError('');
    setMode('list');
    try {
      const res = await callNexa('/komiku/search', { q: query.trim() });
      if (res.type === 'json') {
        const found = extractKomikList(res.data);
        setList(found);
        if (found.length === 0) setError(`Komik "${query.trim()}" tidak ditemukan.`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mencari komik.');
    } finally {
      setLoading(false);
    }
  };

  const openDetail = async (slug: string) => {
    if (!slug) return;
    setLoading(true);
    setError('');
    setSelectedSlug(slug);
    setMode('detail');
    try {
      const res = await callNexa('/komiku/details', { slug });
      if (res.type === 'json') {
        const root = res.data as Record<string, unknown>;
        const d = (root?.data || root) as KomikDetail;
        setDetail(d);
        setChapters(Array.isArray(d.chapters) ? d.chapters : []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail komik.');
    } finally {
      setLoading(false);
    }
  };

  const openChapter = async (ch: KomikChapterItem, idx: number) => {
    if (!ch.slug) return;
    setLoading(true);
    setError('');
    setChapterIndex(idx);
    setChapterTitle(ch.title || ch.chapter || `Chapter ${idx + 1}`);
    setMode('reader');
    setPages([]);
    try {
      const res = await callNexa('/komiku/chapter', { slug: ch.slug });
      if (res.type === 'json') {
        const imgs = extractChapterImages(res.data);
        setPages(imgs);
        if (imgs.length === 0) {
          setError('Halaman chapter tidak tersedia atau sedang tidak dapat dimuat.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat chapter komik.');
    } finally {
      setLoading(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="space-y-5">
      {/* Search & Header Bar */}
      <div className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#1A1A18] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {mode !== 'list' ? (
            <button
              type="button"
              onClick={() => setMode(mode === 'reader' ? 'detail' : 'list')}
              className="manga-btn-paper px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Kembali</span>
            </button>
          ) : (
            <div className="w-11 h-11 bg-[#D61F26] text-white border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#3D3B35] flex items-center justify-center shrink-0">
              <BookMarked className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#F3EFE6] truncate">
              {mode === 'reader' ? chapterTitle : mode === 'detail' ? detail?.title || 'Detail Komik' : 'Komiku Reader'}
            </h3>
            <p className="text-xs text-[#52504A] dark:text-[#A6A196] font-medium">
              Baca manga, manhwa, dan manhua langsung tanpa pindah aplikasi.
            </p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="flex items-center gap-2 w-full md:w-auto">
          <div className="relative flex-1 md:w-64">
            <Search className="w-4 h-4 text-[#52504A] dark:text-[#A6A196] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari judul komik..."
              className="manga-input w-full pl-9 pr-3 py-2 text-xs font-medium"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="manga-btn-crimson px-4 py-2 text-xs cursor-pointer shrink-0"
          >
            Cari
          </button>
        </form>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FAF8F3] dark:bg-[#111110] text-[#D61F26] dark:text-[#FF6B6B] p-4 text-xs font-bold">
          {error}
        </div>
      )}

      {loading && (
        <div className="manga-panel p-14 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#D61F26] dark:text-[#FF6B6B]" />
          <p className="mt-3 font-mono text-xs font-bold text-[#52504A] dark:text-[#A6A196]">Memuat data komik...</p>
        </div>
      )}

      {/* List Mode */}
      {!loading && mode === 'list' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {list.map((item, idx) => {
            const img = safeUrl(item.thumb || item.thumbnail || item.image || item.cover);
            const title = item.title || item.judul || `Komik ${idx + 1}`;
            const ch = item.chapter || item.latestChapter || item.update;
            return (
              <button
                key={item.slug || idx}
                type="button"
                onClick={() => item.slug && void openDetail(item.slug)}
                className="manga-card text-left flex flex-col overflow-hidden cursor-pointer group"
              >
                <div className="relative aspect-[3/4] w-full bg-[#0A0A0A] overflow-hidden border-b-2 border-[#0A0A0A] dark:border-[#EBE6DA]">
                  {img ? (
                    <img
                      src={img}
                      alt={title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full screentone-dark flex items-center justify-center text-white/60 font-mono text-xs">
                      NO COVER
                    </div>
                  )}
                  {(item.type || item.tipe) && (
                    <span className="absolute top-2 left-2 bg-[#0A0A0A]/85 text-white px-2 py-0.5 font-mono text-[10px] font-semibold">
                      {String(item.type || item.tipe)}
                    </span>
                  )}
                </div>
                <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                  <h4 className="font-bold text-xs sm:text-sm text-[#0A0A0A] dark:text-[#F3EFE6] line-clamp-2 leading-snug">
                    {title}
                  </h4>
                  {ch && (
                    <p className="font-mono text-[10px] font-bold text-[#D61F26] dark:text-[#FF6B6B] truncate">
                      {ch}
                    </p>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Detail Mode */}
      {!loading && mode === 'detail' && detail && (
        <div className="space-y-5">
          <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#1A1A18] grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-4 lg:col-span-3">
              <div className="aspect-[3/4] bg-[#0A0A0A] border-2 border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[4px_4px_0px_#D61F26] overflow-hidden">
                {safeUrl(detail.thumb || detail.thumbnail || detail.image) && (
                  <img
                    src={safeUrl(detail.thumb || detail.thumbnail || detail.image) || ''}
                    alt={detail.title || selectedSlug}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>
            <div className="md:col-span-8 lg:col-span-9 space-y-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-semibold text-[#52504A] dark:text-[#A6A196]">
                {detail.type && <span className="text-[#D61F26] dark:text-[#FF6B6B]">{detail.type}</span>}
                {detail.status && (
                  <>
                    {detail.type && <span aria-hidden="true">·</span>}
                    <span className="text-[#0A0A0A] dark:text-[#F3EFE6]">{detail.status}</span>
                  </>
                )}
                {detail.author && (
                  <>
                    {(detail.type || detail.status) && <span aria-hidden="true">·</span>}
                    <span>{detail.author}</span>
                  </>
                )}
              </div>
              <h4 className="font-display text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#F3EFE6]">
                {detail.title}
              </h4>
              {(detail.synopsis || detail.sinopsis) && (
                <p className="text-xs sm:text-sm text-[#35332E] dark:text-[#D7D2C6] leading-relaxed font-medium">
                  {detail.synopsis || detail.sinopsis}
                </p>
              )}
              {Array.isArray(detail.genres) && detail.genres.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {detail.genres.map((g) => (
                    <span
                      key={g}
                      className="px-2 py-0.5 text-[10px] font-bold border border-[#0A0A0A] dark:border-[#EBE6DA] bg-[#FAF8F3] dark:bg-[#111110]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="manga-panel bg-[#FFFFFF] dark:bg-[#1A1A18] overflow-hidden">
            <div className="bg-[#0A0A0A] text-[#FAF8F3] px-5 py-3 flex items-center justify-between">
              <span className="font-mono text-xs font-bold">DAFTAR CHAPTER</span>
              <span className="font-mono text-xs text-[#FF6B6B] font-bold">
                {chapters.length} CH
              </span>
            </div>
            <div className="max-h-[440px] overflow-y-auto divide-y divide-[#0A0A0A]/15 dark:divide-[#EBE6DA]/15">
              {chapters.map((ch, idx) => (
                <button
                  key={ch.slug || idx}
                  type="button"
                  onClick={() => void openChapter(ch, idx)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F3] dark:hover:bg-[#22221F] transition-colors cursor-pointer"
                >
                  <span className="text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#F3EFE6]">
                    {ch.title || ch.chapter || `Chapter ${idx + 1}`}
                  </span>
                  <span className="font-mono text-[10px] text-[#52504A] dark:text-[#A6A196] shrink-0">
                    {ch.date || 'Baca →'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Reader Mode */}
      {!loading && mode === 'reader' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={chapterIndex >= chapters.length - 1}
              onClick={() => {
                const next = chapters[chapterIndex + 1];
                if (next) void openChapter(next, chapterIndex + 1);
              }}
              className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              disabled={chapterIndex <= 0}
              onClick={() => {
                const prev = chapters[chapterIndex - 1];
                if (prev) void openChapter(prev, chapterIndex - 1);
              }}
              className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="max-w-3xl mx-auto border-[3px] border-[#0A0A0A] dark:border-[#EBE6DA] shadow-[6px_6px_0px_#0A0A0A] dark:shadow-[6px_6px_0px_#3D3B35] bg-[#0A0A0A]">
            {pages.map((src, i) => (
              <img
                key={`${src}-${i}`}
                src={src}
                alt={`${chapterTitle} halaman ${i + 1}`}
                referrerPolicy="no-referrer"
                loading="lazy"
                className="w-full h-auto block"
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

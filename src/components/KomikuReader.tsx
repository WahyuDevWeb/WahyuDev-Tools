import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search,
} from 'lucide-react';
import { callNexa, safeUrl, wsrvProxyUrl } from '../lib/nexaApi';

interface KomikSummary {
  title?: string;
  judul?: string;
  name?: string;
  slug?: string;
  link?: string;
  url?: string;
  href?: string;
  endpoint?: string;
  thumb?: string;
  thumbnail?: string;
  image?: string;
  cover?: string;
  poster?: string;
  type?: string;
  tipe?: string;
  rating?: string | number;
  chapter?: string | Record<string, unknown>;
  latestChapter?: string | Record<string, unknown>;
  latest_chapter?: string | Record<string, unknown>;
  lastChapter?: string | Record<string, unknown>;
  last_chapter?: string | Record<string, unknown>;
  latest?: string | Record<string, unknown>;
  chapterTitle?: string;
  update?: string;
  [key: string]: unknown;
}

interface KomikChapterItem {
  s: string;
  t: string;
  d: string;
  n: number | null;
}

interface KomikDetail {
  title: string;
  cover: string;
  syn: string;
  chs: KomikChapterItem[];
  gn: string[];
  info: Array<[string, string]>;
}

const absUrl = (s: unknown): string => {
  if (typeof s !== 'string') return '';
  const trimmed = s.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
};

const stripHtml = (s: unknown): string => {
  if (typeof s !== 'string') return '';
  return s
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const cleanTitle = (s: unknown): string =>
  String(s || '')
    .replace(/^Komik\s+/i, '')
    .trim();

const txtVal = (v: unknown): string => {
  if (v == null) return '';
  if (typeof v === 'object') {
    const o = v as Record<string, unknown>;
    return String(o.title || o.name || o.chapter || '');
  }
  return String(v);
};

const slugOf = (x: unknown): string => {
  if (!x || typeof x !== 'object') return '';
  const o = x as Record<string, unknown>;
  if (typeof o.slug === 'string' && o.slug.trim()) return o.slug.trim();
  const raw = String(o.link || o.url || o.href || o.endpoint || '')
    .split(/[?#]/)[0]
    .replace(/\/+$/, '');
  return raw.split('/').pop() || '';
};

const isComic = (x: unknown): x is KomikSummary => {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  const u = String(o.url || o.link || o.href || '');
  if (/\/(genre|genres|tag|tags|type|status|author|artist|page|category|kategori)\//i.test(u)) {
    return false;
  }
  const s = slugOf(o);
  return Boolean(s && !/^(manga|manhwa|manhua|komik|genre|home|search)$/i.test(s));
};

const covOf = (x: unknown): string => {
  if (!x || typeof x !== 'object') return '';
  const o = x as Record<string, unknown>;
  for (const k of [
    'cover',
    'image',
    'img',
    'thumbnail',
    'thumb',
    'poster',
    'imageUrl',
    'cover_url',
    'thumbnail_url',
    'image_url',
    'poster_url',
    'thumbnailUrl',
  ]) {
    const u = safeUrl(o[k]);
    if (u) return absUrl(u);
  }
  return '';
};

function findList(o: unknown): unknown[] {
  let best: unknown[] = [];
  const walk = (v: unknown) => {
    if (Array.isArray(v)) {
      if (
        v.length > best.length &&
        v.some(
          (x) =>
            x &&
            typeof x === 'object' &&
            ('slug' in x || 'title' in x || 'link' in x || 'url' in x)
        )
      ) {
        best = v;
      }
    } else if (v && typeof v === 'object') {
      Object.values(v).forEach(walk);
    }
  };
  walk(o);
  return best;
}

function extractKomikList(payload: unknown): KomikSummary[] {
  if (!payload || typeof payload !== 'object') return [];
  const j = payload as Record<string, unknown>;
  for (const k of ['results', 'data', 'result', 'comics', 'list', 'items', 'latest', 'manga']) {
    const v = j[k];
    if (Array.isArray(v)) return v.filter(isComic);
    if (v && typeof v === 'object') {
      const vo = v as Record<string, unknown>;
      for (const kk of ['results', 'list', 'items', 'comics', 'latest', 'manga']) {
        if (Array.isArray(vo[kk])) return (vo[kk] as unknown[]).filter(isComic);
      }
    }
  }
  return findList(j).filter(isComic);
}

function objOf(j: unknown): Record<string, unknown> {
  if (!j || typeof j !== 'object') return {};
  const root = j as Record<string, unknown>;
  for (const k of ['result', 'data', 'comic', 'komik', 'manga', 'detail']) {
    const v = root[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  }
  return root;
}

function bfsObj(o: unknown, keys: string[]): unknown {
  const q: unknown[] = [o];
  while (q.length) {
    const c = q.shift();
    if (!c || typeof c !== 'object' || Array.isArray(c)) continue;
    const co = c as Record<string, unknown>;
    for (const k of keys) {
      const v = co[k];
      if (v != null && v !== '' && !(Array.isArray(v) && !v.length)) return v;
    }
    Object.values(co).forEach((v) => {
      if (v && typeof v === 'object' && !Array.isArray(v)) q.push(v);
    });
  }
  return null;
}

function prim(v: unknown): string {
  return v != null && typeof v !== 'object' && typeof v !== 'boolean' && v !== '' ? String(v) : '';
}

function chNum(s: string, t: string): number {
  const src = `${s || ''} ${t || ''}`;
  const m =
    src.match(/(?:^|[-_])(?:ch|chap|chapter|eps|episode)[-_ ]*(\d+(?:[-.]\d+)?)/i) ||
    String(t || '').match(/(?:ch|chap|chapter|eps|episode)[^0-9]*(\d+(?:\.\d+)?)/i) ||
    String(s || '').match(/(\d+(?:[-.]\d+)?)(?:[^0-9]*)$/);
  if (!m) return NaN;
  const val = parseFloat(m[1].replace('-', '.'));
  return Number.isNaN(val) ? NaN : val;
}

function kSort(chs: Array<{ s: string; t: string; d: string }>): KomikChapterItem[] {
  const mapped = chs.map((c, idx) => {
    const n = chNum(c.s, c.t);
    return { ...c, n: Number.isNaN(n) ? null : n, _idx: idx };
  });
  const withNum = mapped.filter((c) => c.n !== null);
  if (withNum.length > 1) {
    mapped.sort((a, b) => {
      if (a.n !== null && b.n !== null) return a.n - b.n;
      if (a.n !== null) return -1;
      if (b.n !== null) return 1;
      return a._idx - b._idx;
    });
  }
  return mapped.map(({ s, t, d, n }) => ({ s, t, d, n }));
}

function findChs(j: unknown): unknown[] {
  let best: unknown[] = [];
  const walk = (v: unknown, k: string) => {
    if (Array.isArray(v)) {
      if (/chap|episode|^eps?$|^chs?$/i.test(k || '')) {
        const ok = v.filter((x) => x && typeof x === 'object' && slugOf(x));
        if (ok.length > best.length) best = ok;
      }
      v.forEach((x) => walk(x, k));
    } else if (v && typeof v === 'object') {
      Object.entries(v).forEach(([kk, x]) => walk(x, kk));
    }
  };
  walk(j, '');
  return best;
}

function parseDetail(j: unknown): KomikDetail | null {
  const o = objOf(j);
  const root = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const pv = (...k: string[]) => prim(bfsObj(o, k));
  const title = txtVal(bfsObj(o, ['title', 'name', 'judul']));
  const cover = covOf(o) || covOf(root);
  const sy = bfsObj(o, ['synopsis', 'sinopsis', 'description', 'desc', 'summary']);
  let raw = o.chapters || o.chapterList || o.chapter_list || o.chapter || root.chapters;
  if (!Array.isArray(raw) || !raw.some((c) => slugOf(c))) raw = findChs(j);

  const seen = new Set<string>();
  const chsRaw = (Array.isArray(raw) ? raw : [])
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c) => ({
      s: slugOf(c),
      t: txtVal(c.title || c.name || c.chapter || c.number) || slugOf(c),
      d: String(c.date || c.time || c.updated || c.release || ''),
    }))
    .filter((c) => {
      if (!c.s || seen.has(c.s)) return false;
      seen.add(c.s);
      return true;
    });

  if (!title && !chsRaw.length) return null;
  const chs = kSort(chsRaw);

  let gnRaw = bfsObj(o, ['genres', 'genre']) || [];
  if (!Array.isArray(gnRaw)) gnRaw = String(gnRaw).split(/,\s*/).filter(Boolean);
  const gn = (gnRaw as unknown[])
    .map((g) => {
      if (typeof g === 'string') return g;
      if (g && typeof g === 'object') {
        const go = g as Record<string, unknown>;
        return String(go.name || go.title || '');
      }
      return '';
    })
    .filter(Boolean);

  const info: Array<[string, string]> = (
    [
      ['Status', pv('status')],
      ['Tipe', pv('type')],
      ['Pengarang', pv('author')],
      ['Artis', pv('artist')],
      ['Rating', pv('rating')],
      ['Rilis', pv('released', 'year')],
      ['Update', pv('updated', 'updatedAt')],
    ] as Array<[string, string]>
  ).filter((x) => Boolean(x[1]));

  return {
    title,
    cover,
    syn: typeof sy === 'string' ? stripHtml(sy) : '',
    chs,
    gn,
    info,
  };
}

const isImgCandidate = (s: unknown, k: string): s is string =>
  typeof s === 'string' &&
  /^(https?:)?\/\//i.test(s) &&
  (/\.(jpe?g|png|webp|gif|avif)(\?|#|$)/i.test(s) || /image|img|page|gambar|panel/i.test(k || ''));

function findImgs(o: unknown): string[] {
  let best: string[] = [];
  const walk = (v: unknown, k: string) => {
    if (Array.isArray(v)) {
      const u = v
        .map((x) => {
          if (typeof x === 'string') return x;
          if (x && typeof x === 'object') {
            const xo = x as Record<string, unknown>;
            return xo.url || xo.src || xo.image || xo.img;
          }
          return '';
        })
        .filter((s): s is string => isImgCandidate(s, k));
      if (u.length > best.length) best = u;
      v.forEach((x) => walk(x, k));
    } else if (v && typeof v === 'object') {
      Object.entries(v).forEach(([kk, x]) => walk(x, kk));
    }
  };
  walk(o, '');
  const cleaned = best.map(absUrl).filter(Boolean);
  while (cleaned.length && /\.gif(\?|#|$)/i.test(cleaned[0])) cleaned.shift();
  return cleaned;
}

function nbSlug(s: string, d: number): string | null {
  const str = String(s || '');
  const m =
    str.match(/^(.*?[-_](?:ch|chap|chapter|eps|episode)[-_]?)(\d+(?:\.\d+)?)([^-0-9]*)$/i) ||
    str.match(/^(.*?[-_])(\d+)([^-0-9]*)$/);
  if (!m) return null;
  const isFloat = m[2].includes('.');
  const nextVal = isFloat ? Math.round((parseFloat(m[2]) + d * 0.5) * 10) / 10 : parseInt(m[2], 10) + d;
  if (nextVal < 1) return null;
  return m[1] + nextVal + m[3];
}

function nslug(x: unknown): string | null {
  if (!x) return null;
  if (typeof x === 'string') return x.replace(/\/+$/, '').split('/').pop() || null;
  return slugOf(x) || null;
}

function findNeighborSlugs(
  slug: string,
  chs: KomikChapterItem[] | null,
  j: unknown
): { nx: string | null; pv: string | null } {
  const o = objOf(j);
  const root = (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  const nv = ((o.navigation || root.navigation || {}) as Record<string, unknown>);
  let nx = nslug(o.next || o.nextChapter || nv.next);
  let pv = nslug(o.prev || o.prevChapter || o.previous || nv.prev);

  if (Array.isArray(chs) && chs.length) {
    const idx = chs.findIndex((c) => c.s === slug);
    if (idx !== -1) {
      if (!nx && idx < chs.length - 1) nx = chs[idx + 1].s;
      if (!pv && idx > 0) pv = chs[idx - 1].s;
    } else {
      const curN = chNum(slug, '');
      if (!Number.isNaN(curN)) {
        const sortedAsc = [...chs]
          .filter((c): c is KomikChapterItem & { n: number } => c.n !== null)
          .sort((a, b) => a.n - b.n);
        const pos = sortedAsc.findIndex((c) => c.n === curN);
        if (pos !== -1) {
          if (!nx && pos < sortedAsc.length - 1) nx = sortedAsc[pos + 1].s;
          if (!pv && pos > 0) pv = sortedAsc[pos - 1].s;
        } else {
          if (!nx) {
            const higher = sortedAsc.find((c) => c.n > curN);
            if (higher) nx = higher.s;
          }
          if (!pv) {
            const lower = [...sortedAsc].reverse().find((c) => c.n < curN);
            if (lower) pv = lower.s;
          }
        }
      }
    }
  }

  if (!nx) nx = nbSlug(slug, 1);
  if (!pv) pv = nbSlug(slug, -1);
  return { nx, pv };
}

function ProxyImage({
  src,
  alt,
  className,
  readerPageNum,
  loading = 'lazy',
}: {
  src: string;
  alt: string;
  className?: string;
  readerPageNum?: number;
  loading?: 'eager' | 'lazy';
}) {
  const [stage, setStage] = useState<'direct' | 'proxy' | 'failed'>('direct');
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    setStage('direct');
  }, [src]);

  if (!src) return null;

  const activeSrc =
    stage === 'proxy'
      ? `${wsrvProxyUrl(src)}${nonce ? `&r=${nonce}` : ''}`
      : `${src}${nonce ? `${src.includes('?') ? '&' : '?'}r=${nonce}` : ''}`;

  if (stage === 'failed') {
    if (readerPageNum == null) return null;
    return (
      <div className="p-6 text-center bg-[#12151B] border-b border-white/10 space-y-2">
        <p className="text-xs font-mono text-[#38BDF8]">
          Halaman {readerPageNum} gagal dimuat
        </p>
        <button
          type="button"
          onClick={() => {
            setNonce((n) => n + 1);
            setStage('direct');
          }}
          className="manga-btn-paper px-3 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Coba lagi</span>
        </button>
      </div>
    );
  }

  return (
    <img
      src={activeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      loading={loading}
      decoding="async"
      onError={() => {
        if (stage === 'direct' && !src.startsWith('https://wsrv.nl/')) {
          setStage('proxy');
        } else {
          setStage('failed');
        }
      }}
      className={className}
    />
  );
}

export function KomikuView() {
  const [tab, setTab] = useState<'home' | 'latest' | 'search'>('home');
  const [mode, setMode] = useState<'list' | 'detail' | 'reader'>('list');
  const [page, setPage] = useState<number>(1);
  const [hasNext, setHasNext] = useState<boolean>(true);
  const [list, setList] = useState<KomikSummary[]>([]);
  const [query, setQuery] = useState('');
  const [activeSearchQuery, setActiveSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState<KomikDetail | null>(null);
  const [selectedSlug, setSelectedSlug] = useState<string>('');
  const [chapters, setChapters] = useState<KomikChapterItem[]>([]);
  const [chapterCache, setChapterCache] = useState<Record<string, KomikChapterItem[]>>({});
  const [currentChapterSlug, setCurrentChapterSlug] = useState<string>('');
  const [nextSlug, setNextSlug] = useState<string | null>(null);
  const [prevSlug, setPrevSlug] = useState<string | null>(null);
  const [chapterTitle, setChapterTitle] = useState<string>('');
  const [pages, setPages] = useState<string[]>([]);

  const loadCatalog = useCallback(
    async (targetTab: 'home' | 'latest' | 'search', pg: number, searchStr = '') => {
      setLoading(true);
      setError('');
      setTab(targetTab);
      setPage(pg);
      setMode('list');
      try {
        const res =
          targetTab === 'search'
            ? await callNexa('/komiku/search', {
                q: searchStr,
                ...(pg > 1 ? { page: String(pg) } : {}),
              })
            : await callNexa(`/komiku/${targetTab}`, { page: String(pg) });

        if (res.type === 'json') {
          const j = (res.data || {}) as Record<string, unknown>;
          const dd =
            j.data && typeof j.data === 'object' && !Array.isArray(j.data)
              ? (j.data as Record<string, unknown>)
              : {};
          const pn = (j.pagination || dd.pagination || {}) as Record<string, unknown>;
          const hn =
            j.hasNext ??
            j.has_next ??
            dd.hasNext ??
            dd.has_next ??
            pn.hasNext ??
            pn.has_next;
          const items = extractKomikList(j);
          setList(items);
          setHasNext(
            targetTab === 'search' ? hn === true : hn !== false && items.length > 0
          );
          if (items.length === 0) {
            setError(
              targetTab === 'search'
                ? `Tidak ada komik untuk "${searchStr}". Coba kata kunci lain.`
                : 'Tidak ada komik ditemukan.'
            );
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat katalog komik.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadCatalog('home', 1);
  }, [loadCatalog]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (!q) {
      void loadCatalog('home', 1);
      return;
    }
    setActiveSearchQuery(q);
    void loadCatalog('search', 1, q);
  };

  const openDetail = async (slug: string) => {
    if (!slug) return;
    setLoading(true);
    setError('');
    setSelectedSlug(slug);
    setDetail(null);
    setChapters([]);
    setMode('detail');
    try {
      const res = await callNexa('/komiku/details', { slug });
      if (res.type === 'json') {
        const parsed = parseDetail(res.data);
        if (!parsed) {
          setError('Detail komik tidak ditemukan.');
          setDetail(null);
          setChapters([]);
        } else {
          setDetail(parsed);
          setChapters(parsed.chs);
          if (parsed.chs.length) {
            setChapterCache((prev) => ({ ...prev, [slug]: parsed.chs }));
          }
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail komik.');
    } finally {
      setLoading(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openChapter = async (slug: string, labelHint?: string) => {
    if (!slug) return;
    setLoading(true);
    setError('');
    setCurrentChapterSlug(slug);
    const numFromSlug = chNum(slug, labelHint || '');
    setChapterTitle(
      labelHint || (!Number.isNaN(numFromSlug) ? `Chapter ${numFromSlug}` : slug)
    );
    setMode('reader');
    setPages([]);
    setNextSlug(null);
    setPrevSlug(null);

    const comicSlug =
      selectedSlug ||
      slug.replace(/[-_](?:ch|chap|chapter|eps|episode)[-_]\d+(?:[-.]\d+)?.*$/i, '');

    try {
      const [chapRes, cachedChs] = await Promise.all([
        callNexa('/komiku/chapter', { slug }),
        (async () => {
          if (chapters.length) return chapters;
          if (comicSlug && chapterCache[comicSlug]?.length) return chapterCache[comicSlug];
          if (!comicSlug) return null;
          try {
            const detRes = await callNexa('/komiku/details', { slug: comicSlug });
            if (detRes.type === 'json') {
              const p = parseDetail(detRes.data);
              if (p?.chs.length) {
                setChapters(p.chs);
                setChapterCache((prev) => ({ ...prev, [comicSlug]: p.chs }));
                return p.chs;
              }
            }
          } catch {
            // Optional fallback only
          }
          return null;
        })(),
      ]);

      if (chapRes.type === 'json') {
        const imgs = findImgs(chapRes.data);
        setPages(imgs);
        const { nx, pv } = findNeighborSlugs(slug, cachedChs, chapRes.data);
        setNextSlug(nx);
        setPrevSlug(pv);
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

  const firstChapter = chapters.find((c) => c.n === 1) || chapters[0] || null;
  const latestChapter = (() => {
    const withNum = chapters.filter((c): c is KomikChapterItem & { n: number } => c.n !== null);
    if (withNum.length) {
      return withNum.reduce((max, cur) => (cur.n > max.n ? cur : max), withNum[0]);
    }
    return chapters[chapters.length - 1] || null;
  })();

  return (
    <div className="space-y-5">
      {/* Header, Tabs & Search */}
      <div className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {mode !== 'list' ? (
              <button
                type="button"
                onClick={() => setMode(mode === 'reader' ? 'detail' : 'list')}
                className="manga-btn-paper px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{mode === 'reader' ? 'Detail' : 'Daftar Komik'}</span>
              </button>
            ) : (
              <div className="w-11 h-11 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] flex items-center justify-center shrink-0">
                <BookMarked className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF] break-words">
                {mode === 'reader'
                  ? chapterTitle
                  : mode === 'detail'
                  ? cleanTitle(detail?.title) || 'Detail Komik'
                  : 'Komiku Reader'}
              </h3>
              <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
                Jelajahi Home, Terbaru, atau Cari komik favorit dan baca chapter langsung.
              </p>
            </div>
          </div>

          <form onSubmit={handleSearch} className="flex items-center gap-2 w-full md:w-auto">
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 text-[#52504A] dark:text-[#8B95A7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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

        {/* Navigation Tabs */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#0A0A0A]/10 dark:border-[#2E3646]/20">
          {(
            [
              ['home', 'Home'],
              ['latest', 'Terbaru'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => void loadCatalog(key, 1)}
              className={`manga-tap px-3.5 py-1.5 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer ${
                mode === 'list' && tab === key
                  ? 'bg-[#0077FF] text-white shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]'
                  : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935]'
              }`}
            >
              {label}
            </button>
          ))}
          {tab === 'search' && activeSearchQuery && mode === 'list' && (
            <span className="px-3 py-1.5 text-xs font-mono font-bold bg-[#0A0A0A] text-[#FAF8F3] border-2 border-[#0A0A0A]">
              Hasil: "{activeSearchQuery}" ({list.length})
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0077FF] dark:text-[#38BDF8] p-4 text-xs font-bold flex items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              if (mode === 'reader' && currentChapterSlug) {
                void openChapter(currentChapterSlug, chapterTitle);
              } else if (mode === 'detail' && selectedSlug) {
                void openDetail(selectedSlug);
              } else {
                void loadCatalog(tab, page, activeSearchQuery);
              }
            }}
            className="manga-btn-paper px-3 py-1.5 text-[11px] shrink-0 cursor-pointer"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {loading && (
        <div className="manga-panel p-14 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0077FF] dark:text-[#38BDF8]" />
          <p className="mt-3 font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7]">
            Memuat data komik...
          </p>
        </div>
      )}

      {/* List Mode */}
      {!loading && mode === 'list' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {list.map((item, idx) => {
              const slug = slugOf(item);
              const img = covOf(item);
              const title = cleanTitle(item.title || item.judul || item.name || `Komik ${idx + 1}`);
              const ch =
                txtVal(
                  item.latestChapter ||
                    item.latest_chapter ||
                    item.lastChapter ||
                    item.last_chapter ||
                    item.chapter ||
                    item.latest ||
                    item.chapterTitle ||
                    item.update
                ) || txtVal(item.type || item.tipe);
              return (
                <button
                  key={`${slug || idx}`}
                  type="button"
                  onClick={() => slug && void openDetail(slug)}
                  className="manga-card text-left flex flex-col overflow-hidden cursor-pointer group"
                >
                  <div className="relative aspect-[3/4] w-full bg-[#0A0A0A] overflow-hidden border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
                    {img ? (
                      <ProxyImage
                        src={img}
                        alt={title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full screentone-dark flex items-center justify-center text-white/60 font-mono text-xs">
                        <BookOpen className="w-6 h-6" />
                      </div>
                    )}
                    {item.rating != null && item.rating !== '' && (
                      <span className="absolute top-2 right-2 bg-[#0077FF] text-white px-2 py-0.5 font-mono text-[10px] font-bold border border-[#0A0A0A]">
                        ★ {String(item.rating)}
                      </span>
                    )}
                    {(item.type || item.tipe) && (
                      <span className="absolute top-2 left-2 bg-[#0A0A0A]/85 text-white px-2 py-0.5 font-mono text-[10px] font-semibold">
                        {String(item.type || item.tipe)}
                      </span>
                    )}
                  </div>
                  <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                    <h4 className="font-bold text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E6E9EF] break-words leading-snug">
                      {title}
                    </h4>
                    {ch && (
                      <p className="font-mono text-[10px] font-bold text-[#0077FF] dark:text-[#38BDF8] break-words">
                        {ch}
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {(list.length > 0 || page > 1) && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => void loadCatalog(tab, Math.max(1, page - 1), activeSearchQuery)}
                className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>Sebelumnya</span>
              </button>
              <span className="font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7]">
                Hal. {page}
              </span>
              <button
                type="button"
                disabled={!hasNext}
                onClick={() => void loadCatalog(tab, page + 1, activeSearchQuery)}
                className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Detail Mode */}
      {!loading && mode === 'detail' && detail && (
        <div className="space-y-5">
          <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#12151B] grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-4 lg:col-span-3">
              <div className="aspect-[3/4] bg-[#0A0A0A] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0077FF] overflow-hidden">
                {detail.cover ? (
                  <ProxyImage
                    src={detail.cover}
                    alt={detail.title || selectedSlug}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-white/50">
                    <BookOpen className="w-8 h-8" />
                  </div>
                )}
              </div>
            </div>
            <div className="md:col-span-8 lg:col-span-9 space-y-4">
              <div>
                <h4 className="font-display text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  {cleanTitle(detail.title)}
                </h4>
              </div>

              {chapters.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  {firstChapter && (
                    <button
                      type="button"
                      onClick={() =>
                        void openChapter(
                          firstChapter.s,
                          firstChapter.n === 1 ? 'Chapter 1' : cleanTitle(firstChapter.t)
                        )
                      }
                      className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      <span>
                        Baca Awal (
                        {firstChapter.n === 1 ? 'Ch. 1' : cleanTitle(firstChapter.t)})
                      </span>
                    </button>
                  )}
                  {latestChapter && latestChapter.s !== firstChapter?.s && (
                    <button
                      type="button"
                      onClick={() =>
                        void openChapter(
                          latestChapter.s,
                          latestChapter.n != null
                            ? `Chapter ${latestChapter.n}`
                            : cleanTitle(latestChapter.t)
                        )
                      }
                      className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>
                        Terbaru (
                        {latestChapter.n != null
                          ? `Ch. ${latestChapter.n}`
                          : cleanTitle(latestChapter.t)}
                        )
                      </span>
                    </button>
                  )}
                </div>
              )}

              {detail.gn.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {detail.gn.map((g) => (
                    <span
                      key={g}
                      className="px-2.5 py-1 text-[11px] font-bold border border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {detail.info.length > 0 && (
                <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden">
                  <table className="w-full text-xs border-collapse">
                    <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/25">
                      {detail.info.map(([k, v]) => (
                        <tr key={k} className="bg-[#FAF8F3] dark:bg-[#0B0D10]">
                          <td className="px-3 py-2 font-mono font-bold text-[#52504A] dark:text-[#8B95A7] w-32">
                            {k}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[#0A0A0A] dark:text-[#E6E9EF]">
                            {v}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {detail.syn && (
                <details open className="border-2 border-[#0A0A0A]/20 dark:border-[#2E3646] p-3 bg-[#FAF8F3] dark:bg-[#0B0D10]">
                  <summary className="font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] dark:text-[#E6E9EF] cursor-pointer">
                    Sinopsis
                  </summary>
                  <p className="mt-2 text-xs sm:text-sm text-[#35332E] dark:text-[#C2C8D4] leading-relaxed font-medium whitespace-pre-line">
                    {detail.syn}
                  </p>
                </details>
              )}
            </div>
          </div>

          <div className="manga-panel bg-[#FFFFFF] dark:bg-[#12151B] overflow-hidden">
            <div className="bg-[#0A0A0A] text-[#FAF8F3] px-5 py-3 flex items-center justify-between">
              <span className="font-mono text-xs font-bold">DAFTAR CHAPTER (1 → {chapters.length})</span>
              <span className="font-mono text-xs text-[#38BDF8] font-bold">
                {chapters.length} CH
              </span>
            </div>
            <div className="max-h-[460px] overflow-y-auto divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15">
              {chapters.map((ch, idx) => (
                <button
                  key={ch.s || idx}
                  type="button"
                  onClick={() => void openChapter(ch.s, ch.t)}
                  className="w-full px-5 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#FAF8F3] dark:hover:bg-[#1E232D] transition-colors cursor-pointer"
                >
                  <span className="text-xs sm:text-sm font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                    {ch.t}
                  </span>
                  <span className="font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7] shrink-0">
                    {ch.d || 'Baca →'}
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
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={!prevSlug}
              onClick={() => prevSlug && void openChapter(prevSlug)}
              className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>
            <span className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF] text-center break-words">
              {chapterTitle}
            </span>
            <button
              type="button"
              disabled={!nextSlug}
              onClick={() => nextSlug && void openChapter(nextSlug)}
              className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="max-w-3xl mx-auto border-[3px] border-[#0A0A0A] dark:border-[#2E3646] shadow-[6px_6px_0px_#0A0A0A] dark:shadow-[6px_6px_0px_#05070A] bg-[#0A0A0A]">
            {pages.map((src, i) => (
              <ProxyImage
                key={`${src}-${i}`}
                src={src}
                alt={`${chapterTitle} halaman ${i + 1}`}
                readerPageNum={i + 1}
                loading={i < 2 ? 'eager' : 'lazy'}
                className="w-full h-auto block"
              />
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-2">
            <button
              type="button"
              disabled={!prevSlug}
              onClick={() => prevSlug && void openChapter(prevSlug)}
              className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Sebelumnya</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('detail')}
              className="manga-btn-paper px-4 py-2 text-xs cursor-pointer"
            >
              Daftar Chapter
            </button>
            <button
              type="button"
              disabled={!nextSlug}
              onClick={() => nextSlug && void openChapter(nextSlug)}
              className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <span>Berikutnya</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

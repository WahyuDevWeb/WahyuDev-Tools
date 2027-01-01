import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Tv,
} from 'lucide-react';
import { callNexa, safeUrl, wsrvProxyUrl } from '../lib/nexaApi';

type AnimeTab = 'ongoing' | 'completed' | 'popular' | 'jadwal' | 'cari';

interface AnimeItem {
  title?: string;
  link?: string;
  url?: string;
  image?: string;
  thumbnail?: string;
  poster?: string;
  type?: string;
  rating?: string | number;
  latestEpisode?: string;
  episode?: string;
  status?: string;
}

interface AnimeEpisode {
  title?: string;
  episode?: string | number;
  episodeUrl?: string;
  url?: string;
  link?: string;
}

interface AnimeDetail {
  title?: string;
  image?: string;
  thumbnail?: string;
  poster?: string;
  url?: string;
  rating?: string | number;
  totalEpisodes?: string | number;
  sinopsis?: string;
  synopsis?: string;
  description?: string;
  info?: Record<string, unknown>;
  genres?: Array<string | { name?: string; title?: string }>;
  episodes?: AnimeEpisode[];
  episodeList?: AnimeEpisode[];
}

interface StreamServer {
  label: string;
  url: string;
}

const ANIME_TABS: Array<[AnimeTab, string]> = [
  ['ongoing', 'Ongoing'],
  ['completed', 'Tamat'],
  ['popular', 'Populer'],
  ['jadwal', 'Jadwal'],
  ['cari', 'Cari'],
];

const stripTags = (html: unknown): string => {
  if (typeof html !== 'string') return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const upath = (u: string): string => {
  try {
    return new URL(u).pathname.replace(/\/+$/, '');
  } catch {
    return String(u || '');
  }
};

const epUrlOf = (ep: AnimeEpisode): string =>
  safeUrl(ep.episodeUrl || ep.url || ep.link) || '';

const epNumOf = (ep: AnimeEpisode): number => {
  const m = String(ep.title || ep.episode || '').match(
    /(?:episode|eps?)\s*\.?\s*(\d+(?:\.\d+)?)/i
  );
  return m ? parseFloat(m[1]) : NaN;
};

const epLabelOf = (ep: AnimeEpisode): string => {
  const n = epNumOf(ep);
  if (!Number.isNaN(n)) return `Ep ${n}`;
  return String(ep.title || `Episode ${ep.episode || ''}`)
    .replace(/^nonton\s+/i, '');
};

function getEpisodesAsc(d: AnimeDetail | null): AnimeEpisode[] {
  if (!d) return [];
  const raw = Array.isArray(d.episodes)
    ? d.episodes
    : Array.isArray(d.episodeList)
    ? d.episodeList
    : [];
  const valid = raw.filter((x) => Boolean(epUrlOf(x)));
  if (valid.length && valid.every((x) => !Number.isNaN(epNumOf(x)))) {
    return [...valid].sort((a, b) => epNumOf(a) - epNumOf(b));
  }
  return [...valid].reverse();
}

function AnimeCover({ src, alt }: { src: string; alt: string }) {
  const [proxy, setProxy] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    setProxy(false);
    setHidden(false);
  }, [src]);

  if (!src || hidden) {
    return (
      <div className="w-full h-full screentone-dark flex items-center justify-center text-white/50">
        <Tv className="w-6 h-6" />
      </div>
    );
  }

  return (
    <img
      src={proxy ? wsrvProxyUrl(src) : src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => {
        if (!proxy && !src.startsWith('https://wsrv.nl/')) setProxy(true);
        else setHidden(true);
      }}
      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
    />
  );
}

export function AnimeViewer() {
  const [tab, setTab] = useState<AnimeTab>('ongoing');
  const [mode, setMode] = useState<'list' | 'detail' | 'watch'>('list');
  const [page, setPage] = useState<number>(1);
  const [query, setQuery] = useState<string>('');
  const [activeQuery, setActiveQuery] = useState<string>('');
  const [list, setList] = useState<AnimeItem[]>([]);
  const [scheduleDays, setScheduleDays] = useState<Array<[string, AnimeItem[]]>>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');

  const [detailCache, setDetailCache] = useState<Record<string, AnimeDetail>>({});
  const [detailUrl, setDetailUrl] = useState<string>('');
  const [detail, setDetail] = useState<AnimeDetail | null>(null);

  const [episodeUrl, setEpisodeUrl] = useState<string>('');
  const [episodeTitle, setEpisodeTitle] = useState<string>('Nonton Anime');
  const [servers, setServers] = useState<StreamServer[]>([]);
  const [activeServerIdx, setActiveServerIdx] = useState<number>(0);

  const loadList = useCallback(
    async (targetTab: AnimeTab, pg: number, searchStr = '') => {
      setLoading(true);
      setError('');
      setTab(targetTab);
      setPage(pg);
      setMode('list');

      if (targetTab === 'cari' && !searchStr.trim()) {
        setList([]);
        setScheduleDays([]);
        setLoading(false);
        return;
      }

      try {
        if (targetTab === 'jadwal') {
          const res = await callNexa('/animasu', { schedule: '1' });
          if (res.type === 'json') {
            const root = (res.data || {}) as Record<string, unknown>;
            const dataObj =
              root.data && typeof root.data === 'object'
                ? (root.data as Record<string, unknown>)
                : root;
            let rawSched = dataObj.schedule || root.schedule || {};
            if (Array.isArray(rawSched)) rawSched = { Jadwal: rawSched };
            const entries = Object.entries(rawSched as Record<string, unknown>)
              .filter(([, v]) => Array.isArray(v) && v.length > 0)
              .map(([k, v]) => [
                k === 'All' ? 'Semua Jadwal' : k,
                (v as AnimeItem[]).filter((x) => Boolean(safeUrl(x?.link || x?.url))),
              ] as [string, AnimeItem[]]);
            setScheduleDays(entries);
            setList([]);
            if (entries.length === 0) setError('Jadwal belum tersedia.');
          }
          return;
        }

        const params: Record<string, string> =
          targetTab === 'cari'
            ? { search: searchStr.trim() }
            : { [targetTab]: '1', page: String(pg) };

        const res = await callNexa('/animasu', params);
        if (res.type === 'json') {
          const root = (res.data || {}) as Record<string, unknown>;
          const dataObj =
            root.data && typeof root.data === 'object'
              ? (root.data as Record<string, unknown>)
              : {};
          const raw =
            (Array.isArray(dataObj.animeList) && dataObj.animeList) ||
            (Array.isArray(dataObj.results) && dataObj.results) ||
            (Array.isArray(dataObj.list) && dataObj.list) ||
            (Array.isArray(root.data) && root.data) ||
            (Array.isArray(root.results) && root.results) ||
            [];
          const valid = (raw as AnimeItem[]).filter((x) => Boolean(safeUrl(x?.link || x?.url)));
          setList(valid);
          setScheduleDays([]);
          if (valid.length === 0) {
            setError(
              targetTab === 'cari'
                ? `Tidak ada anime untuk "${searchStr}". Coba kata kunci lain.`
                : 'Tidak ada anime ditemukan.'
            );
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar anime.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadList('ongoing', 1);
  }, [loadList]);

  const fetchDetailData = useCallback(
    async (u: string): Promise<AnimeDetail | null> => {
      if (detailCache[u]) return detailCache[u];
      const res = await callNexa('/animasu', { details: u });
      if (res.type === 'json') {
        const root = (res.data || {}) as Record<string, unknown>;
        const d = (
          root.data && typeof root.data === 'object' ? root.data : root.result || root
        ) as AnimeDetail;
        setDetailCache((prev) => ({ ...prev, [u]: d }));
        return d;
      }
      return null;
    },
    [detailCache]
  );

  const openDetail = async (u: string) => {
    const valid = safeUrl(u);
    if (!valid) {
      setError('Link anime tidak valid.');
      return;
    }
    setLoading(true);
    setError('');
    setDetailUrl(valid);
    setDetail(null);
    setMode('detail');
    try {
      const d = await fetchDetailData(valid);
      setDetail(d);
      if (!d) setError('Detail anime tidak ditemukan.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat detail anime.');
    } finally {
      setLoading(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const openEpisode = async (epUrl: string, optDetailUrl?: string) => {
    const validEp = safeUrl(epUrl);
    if (!validEp) {
      setError('Link episode tidak valid.');
      return;
    }
    const refDetailUrl = optDetailUrl || detailUrl;
    setLoading(true);
    setError('');
    setEpisodeUrl(validEp);
    setMode('watch');
    setServers([]);
    setActiveServerIdx(0);

    try {
      const [streamRes, detData] = await Promise.all([
        callNexa('/animasu', { stream: validEp }),
        refDetailUrl ? fetchDetailData(refDetailUrl).catch(() => detail) : Promise.resolve(detail),
      ]);

      if (detData) setDetail(detData);

      if (streamRes.type === 'json') {
        const root = (streamRes.data || {}) as Record<string, unknown>;
        const s = (
          root.data && typeof root.data === 'object' ? root.data : root.result || root
        ) as Record<string, unknown>;
        const collected: StreamServer[] = [];
        const addServer = (fallbackLabel: string, x: unknown) => {
          const itemUrl =
            typeof x === 'string'
              ? safeUrl(x)
              : x && typeof x === 'object'
              ? safeUrl(
                  (x as Record<string, unknown>).url ||
                    (x as Record<string, unknown>).link ||
                    (x as Record<string, unknown>).src ||
                    (x as Record<string, unknown>).embed ||
                    (x as Record<string, unknown>).streamUrl
                )
              : null;
          if (!itemUrl || collected.some((z) => z.url === itemUrl)) return;
          const lbl =
            x && typeof x === 'object'
              ? String(
                  (x as Record<string, unknown>).server ||
                    (x as Record<string, unknown>).name ||
                    (x as Record<string, unknown>).label ||
                    (x as Record<string, unknown>).quality ||
                    (x as Record<string, unknown>).title ||
                    fallbackLabel
                )
              : fallbackLabel;
          collected.push({ label: lbl, url: itemUrl });
        };

        addServer('Server 1', s.streamUrl || s.stream || s.embed || s.url);
        const altList = Array.isArray(s.alternativeLinks)
          ? s.alternativeLinks
          : Array.isArray(s.servers)
          ? s.servers
          : [];
        altList.forEach((x, idx) => addServer(`Server ${collected.length + 1 || idx + 1}`, x));

        const epInfo = (s.episodeInfo || {}) as Record<string, unknown>;
        const cleanHeading = String(epInfo.heading || epInfo.title || 'Nonton Anime')
          .replace(/^Nonton\s+/i, '')
          .replace(/\s*•.*$/, '');
        setEpisodeTitle(cleanHeading);
        setServers(collected);
        if (collected.length === 0) {
          setError('Stream untuk episode ini belum tersedia.');
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat stream episode.');
    } finally {
      setLoading(false);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const episodesAsc = getEpisodesAsc(detail);
  const activePath = upath(episodeUrl);
  const currentEpIdx = episodesAsc.findIndex((ep) => upath(epUrlOf(ep)) === activePath);
  const prevEp = currentEpIdx > 0 ? episodesAsc[currentEpIdx - 1] : null;
  const nextEp =
    currentEpIdx >= 0 && currentEpIdx < episodesAsc.length - 1
      ? episodesAsc[currentEpIdx + 1]
      : null;

  const activeServer = servers[activeServerIdx] || null;
  const detailGenres = (Array.isArray(detail?.genres) ? detail.genres : [])
    .map((g) => (typeof g === 'string' ? g : g?.name || g?.title || ''))
    .filter(Boolean);
  const detailInfoRows = detail?.info && typeof detail.info === 'object'
    ? Object.entries(detail.info).filter(
        ([, v]) => v != null && typeof v !== 'object' && String(v).trim() !== ''
      )
    : [];
  const cleanDetailTitle = String(detail?.title || 'Detail Anime').replace(
    /\s+Sub(title)?\s+Indo(nesia)?\s*$/i,
    ''
  );
  const detailSynopsis = stripTags(detail?.sinopsis || detail?.synopsis || detail?.description);

  const renderCard = (item: AnimeItem, idx: number) => {
    const lk = safeUrl(item.link || item.url);
    if (!lk) return null;
    const cv = safeUrl(item.image || item.thumbnail || item.poster) || '';
    const tp = String(item.type || '').trim();
    const ep = String(item.latestEpisode || item.episode || item.status || '').trim();
    return (
      <button
        key={`${lk}-${idx}`}
        type="button"
        onClick={() => void openDetail(lk)}
        className="manga-card text-left flex flex-col overflow-hidden cursor-pointer group"
      >
        <div className="relative aspect-[3/4] w-full bg-[#0A0A0A] overflow-hidden border-b-2 border-[#0A0A0A] dark:border-[#2E3646]">
          <AnimeCover src={cv} alt={item.title || 'Anime'} />
          {tp ? (
            <span className="absolute top-2 left-2 bg-[#0A0A0A]/85 text-white px-2 py-0.5 font-mono text-[10px] font-semibold">
              {tp}
            </span>
          ) : item.rating ? (
            <span className="absolute top-2 right-2 bg-[#0077FF] text-white px-2 py-0.5 font-mono text-[10px] font-bold">
              ★ {String(item.rating)}
            </span>
          ) : null}
        </div>
        <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
          <h4 className="font-bold text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E6E9EF] break-words leading-snug">
            {item.title || 'Tanpa judul'}
          </h4>
          {ep && (
            <p className="font-mono text-[10px] font-bold text-[#0077FF] dark:text-[#38BDF8] break-words">
              {ep}
            </p>
          )}
        </div>
      </button>
    );
  };

  return (
    <div className="space-y-5">
      <div className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {mode !== 'list' ? (
              <button
                type="button"
                onClick={() => setMode(mode === 'watch' && detail ? 'detail' : 'list')}
                className="manga-btn-paper px-3 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{mode === 'watch' && detail ? 'Detail Anime' : 'Daftar Anime'}</span>
              </button>
            ) : (
              <div className="w-11 h-11 bg-[#0077FF] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] flex items-center justify-center shrink-0">
                <Tv className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF] break-words">
                {mode === 'watch'
                  ? episodeTitle
                  : mode === 'detail'
                  ? cleanDetailTitle
                  : 'Nonton Anime Sub Indo'}
              </h3>
              <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
                Ongoing, Tamat, Populer, Jadwal Rilis & multi-server streaming Animasu.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              const q = query.trim();
              setActiveQuery(q);
              void loadList('cari', 1, q);
            }}
            className="flex items-center gap-2 w-full md:w-auto"
          >
            <div className="relative flex-1 md:w-64">
              <Search className="w-4 h-4 text-[#52504A] dark:text-[#8B95A7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cari judul anime..."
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

        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#0A0A0A]/10 dark:border-[#2E3646]/20">
          {ANIME_TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => void loadList(key, 1, activeQuery)}
              className={`manga-tap px-3.5 py-1.5 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer ${
                mode === 'list' && tab === key
                  ? 'bg-[#0077FF] text-white shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]'
                  : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0077FF] dark:text-[#38BDF8] p-4 text-xs font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => {
              if (mode === 'watch' && episodeUrl) void openEpisode(episodeUrl, detailUrl);
              else if (mode === 'detail' && detailUrl) void openDetail(detailUrl);
              else void loadList(tab, page, activeQuery);
            }}
            className="manga-btn-paper px-3 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Coba Lagi</span>
          </button>
        </div>
      )}

      {loading && (
        <div className="manga-panel p-14 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0077FF] dark:text-[#38BDF8]" />
          <p className="mt-3 font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7]">
            Memuat data anime...
          </p>
        </div>
      )}

      {!loading && mode === 'list' && tab === 'cari' && !activeQuery && (
        <div className="manga-panel p-8 text-center text-xs font-mono text-[#52504A] dark:text-[#8B95A7]">
          Ketik judul anime di kolom pencarian lalu klik Cari.
        </div>
      )}

      {!loading && mode === 'list' && tab === 'jadwal' && scheduleDays.length > 0 && (
        <div className="space-y-6">
          {scheduleDays.map(([dayName, items]) => (
            <div key={dayName} className="space-y-3">
              <div className="flex items-center justify-between border-b-2 border-[#0A0A0A] dark:border-[#2E3646] pb-1.5">
                <h4 className="font-display text-lg text-[#0A0A0A] dark:text-[#E6E9EF]">
                  {dayName}
                </h4>
                <span className="font-mono text-xs font-bold text-[#0077FF] dark:text-[#38BDF8]">
                  {items.length} judul
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
                {items.map((item, idx) => renderCard(item, idx))}
              </div>
            </div>
          ))}
        </div>
      )}

      {!loading && mode === 'list' && tab !== 'jadwal' && list.length > 0 && (
        <div className="space-y-4">
          {tab === 'cari' && activeQuery && (
            <p className="font-mono text-xs text-[#52504A] dark:text-[#8B95A7]">
              {list.length} anime untuk <b>“{activeQuery}”</b>
            </p>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {list.map((item, idx) => renderCard(item, idx))}
          </div>

          {tab !== 'cari' && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => void loadList(tab, Math.max(1, page - 1))}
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
                onClick={() => void loadList(tab, page + 1)}
                className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <span>Berikutnya</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      )}

      {!loading && mode === 'detail' && detail && (
        <div className="space-y-5">
          <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#12151B] grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-4 lg:col-span-3">
              <div className="aspect-[3/4] bg-[#0A0A0A] border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[4px_4px_0px_#0077FF] overflow-hidden">
                <AnimeCover
                  src={safeUrl(detail.image || detail.thumbnail || detail.poster) || ''}
                  alt={cleanDetailTitle}
                />
              </div>
            </div>

            <div className="md:col-span-8 lg:col-span-9 space-y-4">
              <div>
                <h4 className="font-display text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                  {cleanDetailTitle}
                </h4>
                <p className="font-mono text-xs text-[#52504A] dark:text-[#8B95A7] mt-1">
                  {[detail.rating ? `★ ${detail.rating}` : '', detail.totalEpisodes ? `${detail.totalEpisodes} episode` : '']
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              {episodesAsc.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => void openEpisode(epUrlOf(episodesAsc[0]), detailUrl)}
                    className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>
                      {episodesAsc.length > 1
                        ? `Mulai ${epLabelOf(episodesAsc[0])}`
                        : 'Tonton Sekarang'}
                    </span>
                  </button>
                  {episodesAsc.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        void openEpisode(epUrlOf(episodesAsc[episodesAsc.length - 1]), detailUrl)
                      }
                      className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Terbaru · {epLabelOf(episodesAsc[episodesAsc.length - 1])}</span>
                    </button>
                  )}
                  <a
                    href={safeUrl(detail.url) || detailUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="manga-btn-paper px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Sumber</span>
                  </a>
                </div>
              )}

              {detailGenres.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {detailGenres.map((g) => (
                    <span
                      key={g}
                      className="px-2.5 py-1 text-[11px] font-bold border border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10]"
                    >
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {detailInfoRows.length > 0 && (
                <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] overflow-hidden">
                  <table className="w-full text-xs border-collapse">
                    <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/25">
                      {detailInfoRows.map(([k, v]) => (
                        <tr key={k} className="bg-[#FAF8F3] dark:bg-[#0B0D10]">
                          <td className="px-3 py-2 font-mono font-bold text-[#52504A] dark:text-[#8B95A7] w-32">
                            {k}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[#0A0A0A] dark:text-[#E6E9EF]">
                            {String(v)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {detailSynopsis && (
                <details open className="border-2 border-[#0A0A0A]/20 dark:border-[#2E3646] p-3 bg-[#FAF8F3] dark:bg-[#0B0D10]">
                  <summary className="font-mono text-xs font-bold uppercase tracking-wider text-[#0A0A0A] dark:text-[#E6E9EF] cursor-pointer">
                    Sinopsis
                  </summary>
                  <p className="mt-2 text-xs sm:text-sm text-[#35332E] dark:text-[#C2C8D4] leading-relaxed font-medium whitespace-pre-line">
                    {detailSynopsis}
                  </p>
                </details>
              )}
            </div>
          </div>

          <div className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                DAFTAR EPISODE ({episodesAsc.length})
              </span>
            </div>
            {episodesAsc.length > 0 ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-[360px] overflow-y-auto">
                {episodesAsc.map((ep, idx) => (
                  <button
                    key={`${epUrlOf(ep)}-${idx}`}
                    type="button"
                    onClick={() => void openEpisode(epUrlOf(ep), detailUrl)}
                    className="manga-btn-paper px-3 py-2 text-xs font-bold text-center break-words leading-snug cursor-pointer"
                  >
                    {epLabelOf(ep)}
                  </button>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#38BDF8] font-bold">Belum ada episode yang bisa ditonton.</p>
            )}
          </div>
        </div>
      )}

      {!loading && mode === 'watch' && (
        <div className="space-y-4">
          {activeServer ? (
            <div className="manga-panel bg-[#0A0A0A] overflow-hidden">
              <div className="aspect-video w-full bg-black">
                {/\.(mp4|webm|m3u8)(\?|$)/i.test(activeServer.url) ? (
                  <video
                    key={activeServer.url}
                    src={activeServer.url}
                    controls
                    playsInline
                    className="w-full h-full"
                  />
                ) : (
                  <iframe
                    key={activeServer.url}
                    src={activeServer.url}
                    allowFullScreen
                    allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                    className="w-full h-full border-0"
                    title={episodeTitle}
                  />
                )}
              </div>

              {servers.length > 1 && (
                <div className="p-3 bg-[#12151B] border-t border-white/15 flex flex-wrap gap-2">
                  {servers.map((srv, idx) => (
                    <button
                      key={`${srv.url}-${idx}`}
                      type="button"
                      onClick={() => setActiveServerIdx(idx)}
                      className={`px-3 py-1.5 text-xs font-bold border transition-colors cursor-pointer ${
                        idx === activeServerIdx
                          ? 'bg-[#0077FF] text-white border-[#0077FF]'
                          : 'bg-[#0B0D10] text-[#E6E9EF] border-white/20 hover:border-white/40'
                      }`}
                    >
                      {srv.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="manga-panel p-6 text-center space-y-3 bg-[#FFFFFF] dark:bg-[#12151B]">
              <p className="text-xs font-bold text-[#38BDF8]">
                Stream untuk episode ini belum tersedia di server embed.
              </p>
              <a
                href={episodeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Halaman Episode</span>
              </a>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={!prevEp}
              onClick={() => prevEp && void openEpisode(epUrlOf(prevEp), detailUrl)}
              className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{prevEp ? epLabelOf(prevEp) : 'Sebelumnya'}</span>
            </button>

            {activeServer && (
              <a
                href={activeServer.url}
                target="_blank"
                rel="noopener noreferrer"
                className="manga-btn-paper px-4 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka Tab Baru</span>
              </a>
            )}

            <button
              type="button"
              disabled={!nextEp}
              onClick={() => nextEp && void openEpisode(epUrlOf(nextEp), detailUrl)}
              className="manga-btn-crimson px-4 py-2 text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <span>{nextEp ? epLabelOf(nextEp) : 'Berikutnya'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {episodesAsc.length > 0 && (
            <div className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-3">
              <div className="font-mono text-xs font-bold text-[#0A0A0A] dark:text-[#E6E9EF]">
                EPISODE LAIN ({episodesAsc.length})
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-2 max-h-[260px] overflow-y-auto">
                {episodesAsc.map((ep, idx) => {
                  const u = epUrlOf(ep);
                  const isCurrent = upath(u) === activePath;
                  return (
                    <button
                      key={`${u}-${idx}`}
                      type="button"
                      onClick={() => void openEpisode(u, detailUrl)}
                      className={`px-3 py-2 text-xs font-bold border-2 text-center break-words leading-snug cursor-pointer ${
                        isCurrent
                          ? 'bg-[#0077FF] text-white border-[#0A0A0A]'
                          : 'manga-btn-paper'
                      }`}
                    >
                      {epLabelOf(ep)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

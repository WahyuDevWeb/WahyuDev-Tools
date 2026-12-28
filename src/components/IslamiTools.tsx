import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Clock,
  HeartHandshake,
  Loader2,
  MapPin,
  Pause,
  Play,
  RefreshCw,
  Search,
  Volume2,
} from 'lucide-react';
import { callNexa, safeUrl } from '../lib/nexaApi';

const POPULAR_SURAH = [
  { nomor: 1, nama: 'Al-Fatihah' },
  { nomor: 18, nama: 'Al-Kahfi' },
  { nomor: 36, nama: 'Yasin' },
  { nomor: 55, nama: 'Ar-Rahman' },
  { nomor: 56, nama: "Al-Waqi'ah" },
  { nomor: 67, nama: 'Al-Mulk' },
  { nomor: 112, nama: 'Al-Ikhlas' },
  { nomor: 114, nama: 'An-Nas' },
];

interface QuranAyat {
  nomorAyat?: number;
  teksArab?: string;
  teksLatin?: string;
  teksIndonesia?: string;
  audio?: Record<string, string>;
}

interface QuranData {
  nomor?: number;
  nama?: string;
  namaLatin?: string;
  arti?: string;
  jumlahAyat?: number;
  tempatTurun?: string;
  deskripsi?: string;
  audioFull?: Record<string, string>;
  ayat?: QuranAyat[];
}

export function QuranView() {
  const [surahNum, setSurahNum] = useState<number>(1);
  const [inputNum, setInputNum] = useState<string>('1');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [data, setData] = useState<QuranData | null>(null);
  const [playingAyat, setPlayingAyat] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadSurah = async (num: number) => {
    const clean = Math.max(1, Math.min(114, Math.floor(num) || 1));
    setSurahNum(clean);
    setInputNum(String(clean));
    setLoading(true);
    setError('');
    setPlayingAyat(null);
    try {
      const res = await callNexa('/api/quranaudio/', {
        surat: String(clean),
        mode: 'full',
      });
      if (res.type === 'json') {
        const root = res.data as Record<string, unknown>;
        const q = (root?.data || root) as QuranData;
        setData(q);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat surah Al-Quran.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadSurah(1);
  }, []);

  const fullAudioUrl = useMemo(() => {
    if (!data?.audioFull) return null;
    const values = Object.values(data.audioFull);
    return safeUrl(values[0]);
  }, [data]);

  const toggleAyatAudio = (ayat: QuranAyat) => {
    const idx = ayat.nomorAyat ?? 0;
    const firstUrl = ayat.audio ? safeUrl(Object.values(ayat.audio)[0]) : null;
    if (!firstUrl) return;
    if (playingAyat === idx && audioRef.current) {
      audioRef.current.pause();
      setPlayingAyat(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.src = firstUrl;
      void audioRef.current.play().catch(() => {});
      setPlayingAyat(idx);
    }
  };

  return (
    <div className="space-y-6">
      <audio ref={audioRef} onEnded={() => setPlayingAyat(null)} className="hidden" />

      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#050505] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#F0F0F0] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#1C1C1C] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#F5F5F5]">
                Al-Quran Audio (1–114)
              </h3>
              <p className="text-xs text-[#52504A] dark:text-[#A3A3A3] font-medium">
                Teks Arab, latin, terjemahan Indonesia, dan murottal lengkap.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void loadSurah(Number(inputNum));
            }}
            className="flex items-center gap-2"
          >
            <input
              type="number"
              min={1}
              max={114}
              value={inputNum}
              onChange={(e) => setInputNum(e.target.value)}
              className="manga-input w-24 px-3 py-2 text-sm font-mono font-bold text-center"
              aria-label="Nomor Surah 1 sampai 114"
            />
            <button
              type="submit"
              disabled={loading}
              className="manga-btn-ink px-4 py-2 text-xs inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
              <span>Buka</span>
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {POPULAR_SURAH.map((s) => (
            <button
              key={s.nomor}
              type="button"
              onClick={() => void loadSurah(s.nomor)}
              className={`manga-tap px-3 py-1.5 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#F0F0F0] cursor-pointer ${
                surahNum === s.nomor
                  ? 'bg-[#D61F26] text-white shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#1C1C1C]'
                  : 'bg-[#FAF8F3] dark:bg-[#000000] text-[#0A0A0A] dark:text-[#F5F5F5] hover:bg-[#ECEAE3] dark:hover:bg-[#121212]'
              }`}
            >
              {s.nomor}. {s.nama}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#F0F0F0] bg-[#FAF8F3] dark:bg-[#000000] text-[#D61F26] dark:text-[#FF6B6B] p-4 text-xs font-bold shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#1C1C1C]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="manga-panel p-12 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#D61F26] dark:text-[#FF6B6B]" />
          <p className="mt-3 font-mono text-xs font-bold text-[#52504A] dark:text-[#A3A3A3]">Memuat surah...</p>
        </div>
      ) : data ? (
        <div className="space-y-5">
          <div className="manga-panel-ink p-6 sm:p-7">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-semibold text-[#ECEAE3] tabular-nums">
                  <span className="text-[#FF6B6B]">Surah {data.nomor}</span>
                  {data.tempatTurun && (
                    <>
                      <span aria-hidden="true" className="text-white/40">·</span>
                      <span>{data.tempatTurun}</span>
                    </>
                  )}
                  {data.jumlahAyat && (
                    <>
                      <span aria-hidden="true" className="text-white/40">·</span>
                      <span>{data.jumlahAyat} ayat</span>
                    </>
                  )}
                </div>
                <h4 className="font-display text-2xl sm:text-3xl text-[#FAF8F3]">
                  {data.namaLatin}
                </h4>
                <p className="text-xs sm:text-sm text-[#D6D3C9] font-medium">
                  {data.arti}
                </p>
              </div>
              {data.nama && (
                <div className="font-arabic text-4xl sm:text-5xl text-[#FAF8F3] leading-none">
                  {data.nama}
                </div>
              )}
            </div>

            {fullAudioUrl && (
              <div className="mt-5 pt-4 border-t border-white/15 space-y-2">
                <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#ECEAE3]">
                  <Volume2 className="w-3.5 h-3.5 text-[#FF6B6B]" />
                  <span>MUROTTAL FULL SURAH</span>
                </div>
                <audio controls src={fullAudioUrl} className="w-full h-10" preload="none" />
              </div>
            )}
          </div>

          <div className="space-y-3">
            {(data.ayat || []).map((ayat) => {
              const no = ayat.nomorAyat ?? 0;
              const hasAudio = Boolean(ayat.audio && Object.values(ayat.audio)[0]);
              const isPlaying = playingAyat === no;
              return (
                <div
                  key={no}
                  className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#050505] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#ECEAE3] pb-2">
                    <span className="font-mono text-xs font-semibold text-[#D61F26] dark:text-[#FF6B6B] tabular-nums">
                      Ayat {no}
                    </span>
                    {hasAudio && (
                      <button
                        type="button"
                        onClick={() => toggleAyatAudio(ayat)}
                        className={`manga-tap inline-flex items-center gap-1.5 px-2.5 py-1 border-2 border-[#0A0A0A] dark:border-[#F0F0F0] text-[11px] font-bold cursor-pointer ${
                          isPlaying
                            ? 'bg-[#D61F26] text-white'
                            : 'bg-[#FAF8F3] dark:bg-[#000000] text-[#0A0A0A] dark:text-[#F5F5F5] hover:bg-[#ECEAE3] dark:hover:bg-[#121212]'
                        }`}
                      >
                        {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
                      </button>
                    )}
                  </div>
                  {ayat.teksArab && (
                    <p className="font-arabic text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#F5F5F5] text-right leading-[2.2]">
                      {ayat.teksArab}
                    </p>
                  )}
                  {ayat.teksLatin && (
                    <p className="text-xs sm:text-sm italic text-[#52504A] dark:text-[#A3A3A3] font-medium">
                      {ayat.teksLatin}
                    </p>
                  )}
                  {ayat.teksIndonesia && (
                    <p className="text-xs sm:text-sm text-[#0A0A0A] dark:text-[#F5F5F5] leading-relaxed font-semibold">
                      {ayat.teksIndonesia}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}

interface SholatRow {
  tanggal?: number | string;
  tanggal_lengkap?: string;
  hari?: string;
  imsak?: string;
  subuh?: string;
  terbit?: string;
  dhuha?: string;
  dzuhur?: string;
  ashar?: string;
  maghrib?: string;
  isya?: string;
}

const SHOLAT_PREF_KEY = 'wd_sholat_loc_v1';

export function SholatView() {
  const [provList, setProvList] = useState<string[]>([]);
  const [kotaList, setKotaList] = useState<string[]>([]);
  const [provinsi, setProvinsi] = useState<string>('DKI Jakarta');
  const [kabkota, setKabkota] = useState<string>('Kota Jakarta');
  const [jadwal, setJadwal] = useState<SholatRow[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');

  const now = new Date();
  const bulan = now.getMonth() + 1;
  const tahun = now.getFullYear();
  const todayNum = now.getDate();

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SHOLAT_PREF_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { provinsi?: string; kabkota?: string };
        if (parsed.provinsi) setProvinsi(parsed.provinsi);
        if (parsed.kabkota) setKabkota(parsed.kabkota);
      }
    } catch {
      // Ignore storage error
    }

    (async () => {
      try {
        const res = await callNexa('/jadwalsholat/provinsi', {});
        if (res.type === 'json') {
          const root = res.data as Record<string, unknown>;
          const list = Array.isArray(root?.data)
            ? root.data
            : Array.isArray(root)
            ? root
            : [];
          const clean = list.map((x) => (typeof x === 'string' ? x : String((x as Record<string, unknown>)?.nama || x))).filter(Boolean);
          setProvList(clean);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar provinsi.');
      }
    })();
  }, []);

  useEffect(() => {
    if (!provinsi) return;
    (async () => {
      try {
        const res = await callNexa('/jadwalsholat/kabkota', { provinsi });
        if (res.type === 'json') {
          const root = res.data as Record<string, unknown>;
          const list = Array.isArray(root?.data)
            ? root.data
            : Array.isArray(root)
            ? root
            : [];
          const clean = list.map((x) => (typeof x === 'string' ? x : String((x as Record<string, unknown>)?.nama || x))).filter(Boolean);
          setKotaList(clean);
          if (clean.length > 0 && !clean.includes(kabkota)) {
            setKabkota(clean[0]);
          }
        }
      } catch {
        setKotaList([]);
      }
    })();
  }, [provinsi]);

  const loadJadwal = async () => {
    if (!provinsi || !kabkota) return;
    setLoading(true);
    setError('');
    try {
      const res = await callNexa('/jadwalsholat/jadwal', {
        provinsi,
        kabkota,
        bulan: String(bulan),
        tahun: String(tahun),
      });
      if (res.type === 'json') {
        const root = res.data as Record<string, unknown>;
        const d = (root?.data || root) as Record<string, unknown>;
        const rows = Array.isArray(d?.jadwal)
          ? (d.jadwal as SholatRow[])
          : Array.isArray(root?.data)
          ? (root.data as SholatRow[])
          : [];
        setJadwal(rows);
        try {
          window.localStorage.setItem(SHOLAT_PREF_KEY, JSON.stringify({ provinsi, kabkota }));
        } catch {
          // Ignore storage error
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat jadwal sholat.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (provinsi && kabkota) {
      void loadJadwal();
    }
  }, [kabkota]);

  return (
    <div className="space-y-5">
      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#050505] space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#F0F0F0] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#1C1C1C] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#F5F5F5]">
              Jadwal Sholat Bulanan
            </h3>
            <p className="text-xs text-[#52504A] dark:text-[#A3A3A3] font-medium flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              <span>{kabkota}, {provinsi} · {bulan}/{tahun}</span>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={provinsi}
            onChange={(e) => setProvinsi(e.target.value)}
            className="manga-input px-3 py-2.5 text-xs font-bold"
          >
            {(provList.length ? provList : [provinsi]).map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>

          <select
            value={kabkota}
            onChange={(e) => setKabkota(e.target.value)}
            className="manga-input px-3 py-2.5 text-xs font-bold"
          >
            {(kotaList.length ? kotaList : [kabkota]).map((k) => (
              <option key={k} value={k}>{k}</option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void loadJadwal()}
            disabled={loading}
            className="manga-btn-ink px-4 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
            <span>Perbarui Jadwal</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#F0F0F0] bg-[#FAF8F3] dark:bg-[#000000] text-[#D61F26] dark:text-[#FF6B6B] p-4 text-xs font-bold">
          {error}
        </div>
      )}

      {jadwal.length > 0 && (
        <div className="manga-panel overflow-x-auto bg-[#FFFFFF] dark:bg-[#050505]">
          <table className="w-full text-xs text-left border-collapse min-w-[640px]">
            <thead>
              <tr className="bg-[#0A0A0A] text-[#FAF8F3] font-mono text-[11px]">
                <th className="px-3 py-2.5 border-r border-white/15">TGL</th>
                <th className="px-3 py-2.5 border-r border-white/15">IMSAK</th>
                <th className="px-3 py-2.5 border-r border-white/15">SUBUH</th>
                <th className="px-3 py-2.5 border-r border-white/15">DZUHUR</th>
                <th className="px-3 py-2.5 border-r border-white/15">ASHAR</th>
                <th className="px-3 py-2.5 border-r border-white/15">MAGHRIB</th>
                <th className="px-3 py-2.5">ISYA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#F0F0F0]/15 font-mono tabular-nums">
              {jadwal.map((row, idx) => {
                const day = Number(row.tanggal) || idx + 1;
                const isToday = day === todayNum;
                return (
                  <tr
                    key={`${row.tanggal_lengkap || idx}`}
                    className={
                      isToday
                        ? 'bg-[#D61F26] text-white font-bold'
                        : idx % 2 === 0
                        ? 'bg-[#FFFFFF] dark:bg-[#050505] text-[#0A0A0A] dark:text-[#F5F5F5]'
                        : 'bg-[#FAF8F3] dark:bg-[#000000] text-[#0A0A0A] dark:text-[#F5F5F5]'
                    }
                  >
                    <td className="px-3 py-2 font-bold border-r border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15 whitespace-nowrap">
                      {row.tanggal_lengkap || `${day}/${bulan}`} {isToday ? '★' : ''}
                    </td>
                    <td className="px-3 py-2 border-r border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15">{row.imsak || '-'}</td>
                    <td className="px-3 py-2 border-r border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15">{row.subuh || '-'}</td>
                    <td className="px-3 py-2 border-r border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15">{row.dzuhur || '-'}</td>
                    <td className="px-3 py-2 border-r border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15">{row.ashar || '-'}</td>
                    <td className="px-3 py-2 border-r border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15">{row.maghrib || '-'}</td>
                    <td className="px-3 py-2">{row.isya || '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface DoaItem {
  id?: number | string;
  title?: string;
  judul?: string;
  arabic?: string;
  arab?: string;
  latin?: string;
  translation?: string;
  arti?: string;
  terjemahan?: string;
  fawaid?: string;
  faedah?: string;
  source?: string;
  sumber?: string;
}

export function DoaView() {
  const [items, setItems] = useState<DoaItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    (async () => {
      try {
        const res = await callNexa('/api/doa', {});
        if (res.type === 'json') {
          const root = res.data as Record<string, unknown>;
          const list = Array.isArray(root?.data)
            ? root.data
            : Array.isArray(root)
            ? root
            : [];
          setItems(list as DoaItem[]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat kumpulan doa.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter((d) => {
      const hay = `${d.title || d.judul || ''} ${d.translation || d.arti || d.terjemahan || ''} ${d.latin || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  return (
    <div className="space-y-5">
      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#050505] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#F0F0F0] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#1C1C1C] flex items-center justify-center shrink-0">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#F5F5F5]">
              Kumpulan Doa Harian
            </h3>
            <p className="text-xs text-[#52504A] dark:text-[#A3A3A3] font-medium">
              {items.length || 50} doa pilihan lengkap Arab, latin, arti, dan faedah.
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#52504A] dark:text-[#A3A3A3] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari doa (tidur, makan, dll)..."
            className="manga-input w-full pl-9 pr-3 py-2 text-xs font-medium"
          />
        </div>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#F0F0F0] bg-[#FAF8F3] dark:bg-[#000000] text-[#D61F26] dark:text-[#FF6B6B] p-4 text-xs font-bold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="manga-panel p-12 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#D61F26] dark:text-[#FF6B6B]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((doa, idx) => (
            <article key={doa.id ?? idx} className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#050505] space-y-3">
              <div className="flex items-start justify-between gap-3 border-b-2 border-[#0A0A0A]/10 dark:border-[#F0F0F0]/15 pb-2.5">
                <h4 className="font-display text-base sm:text-lg text-[#0A0A0A] dark:text-[#F5F5F5]">
                  {doa.title || doa.judul || `Doa #${idx + 1}`}
                </h4>
                <span className="font-mono text-xs font-semibold text-[#52504A] dark:text-[#A3A3A3] tabular-nums shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
              </div>
              {(doa.arabic || doa.arab) && (
                <p className="font-arabic text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#F5F5F5] text-right leading-[2.2]">
                  {doa.arabic || doa.arab}
                </p>
              )}
              {doa.latin && (
                <p className="text-xs italic text-[#52504A] dark:text-[#A3A3A3] font-medium">{doa.latin}</p>
              )}
              {(doa.translation || doa.arti || doa.terjemahan) && (
                <p className="text-xs sm:text-sm text-[#0A0A0A] dark:text-[#F5F5F5] font-semibold leading-relaxed">
                  “{doa.translation || doa.arti || doa.terjemahan}”
                </p>
              )}
              {(doa.fawaid || doa.faedah || doa.source || doa.sumber) && (
                <div className="bg-[#FAF8F3] dark:bg-[#000000] border border-[#0A0A0A]/20 dark:border-[#F0F0F0]/20 px-3 py-2 text-[11px] text-[#35332E] dark:text-[#D9D9D9] font-medium">
                  {doa.fawaid || doa.faedah}
                  {(doa.source || doa.sumber) && (
                    <span className="block mt-1 font-mono text-[10px] text-[#52504A] dark:text-[#A3A3A3] font-bold">
                      Sumber: {doa.source || doa.sumber}
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

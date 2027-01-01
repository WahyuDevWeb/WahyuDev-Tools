import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Clock,
  Copy,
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

interface QariOption {
  id: string;
  name: string;
  url: string;
}

interface QuranAyat {
  nomorAyat?: number;
  teksArab?: string;
  teksLatin?: string;
  teksIndonesia?: string;
  audio?: Record<string, string>;
  tafsir?: string;
}

interface QuranData {
  nomor?: number;
  nama?: string;
  namaLatin?: string;
  arti?: string;
  jumlahAyat?: number;
  tempatTurun?: string;
  deskripsi?: string;
  audioFull?:
    | Array<{ qari_id?: string; qari?: string; url?: string }>
    | Record<string, string>;
  ayat?: QuranAyat[];
}

function stripTags(html?: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function parseQariOptions(audioFull: QuranData['audioFull']): QariOption[] {
  if (!audioFull) return [];
  if (Array.isArray(audioFull)) {
    return audioFull
      .map((item, idx) => ({
        id: String(item.qari_id || idx + 1),
        name: String(item.qari || `Qari ${idx + 1}`),
        url: safeUrl(item.url) || '',
      }))
      .filter((x) => x.url);
  }
  return Object.entries(audioFull)
    .map(([key, val]) => ({
      id: key,
      name: `Qari ${key}`,
      url: safeUrl(val) || '',
    }))
    .filter((x) => x.url);
}

export function QuranView() {
  const [surahNum, setSurahNum] = useState<number>(1);
  const [inputNum, setInputNum] = useState<string>('1');
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [data, setData] = useState<QuranData | null>(null);
  const [selectedQariId, setSelectedQariId] = useState<string>('');
  const [playingAyat, setPlayingAyat] = useState<number | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const loadSurah = async (num: number) => {
    const clean = Math.max(1, Math.min(114, Math.floor(num) || 1));
    setSurahNum(clean);
    setInputNum(String(clean));
    setLoading(true);
    setError('');
    setPlayingAyat(null);
    if (audioRef.current) {
      audioRef.current.pause();
    }
    try {
      const res = await callNexa('/api/quranaudio/', {
        surah: String(clean),
        surat: String(clean),
        mode: 'full',
      });
      if (res.type === 'json') {
        const root = res.data as Record<string, unknown>;
        const q = (root?.data || root) as QuranData;
        setData(q);
        const qaris = parseQariOptions(q.audioFull);
        setSelectedQariId(qaris[0]?.id || '');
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

  const qariOptions = useMemo(() => parseQariOptions(data?.audioFull), [data]);

  const activeFullAudio = useMemo(() => {
    const match = qariOptions.find((q) => q.id === selectedQariId);
    return match?.url || qariOptions[0]?.url || null;
  }, [qariOptions, selectedQariId]);

  const getAyatAudioUrl = (ayat: QuranAyat): string | null => {
    if (!ayat.audio) return null;
    if (selectedQariId && ayat.audio[selectedQariId]) {
      return safeUrl(ayat.audio[selectedQariId]);
    }
    return safeUrl(Object.values(ayat.audio)[0]);
  };

  const toggleAyatAudio = (ayat: QuranAyat) => {
    const idx = ayat.nomorAyat ?? 0;
    const url = getAyatAudioUrl(ayat);
    if (!url) return;
    if (playingAyat === idx && audioRef.current) {
      audioRef.current.pause();
      setPlayingAyat(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.src = url;
      void audioRef.current.play().catch(() => {});
      setPlayingAyat(idx);
    }
  };

  useEffect(() => {
    if (audioRef.current && playingAyat !== null) {
      audioRef.current.pause();
      setPlayingAyat(null);
    }
  }, [selectedQariId]);

  const surahDesc = useMemo(() => stripTags(data?.deskripsi), [data?.deskripsi]);

  return (
    <div className="space-y-6">
      <audio ref={audioRef} onEnded={() => setPlayingAyat(null)} className="hidden" />

      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#12151B] space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] flex items-center justify-center shrink-0">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
                Al-Quran Audio (1–114)
              </h3>
              <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
                Teks Arab, latin, terjemahan Indonesia, tafsir, dan pilihan Qari murottal.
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
              className={`manga-tap px-3 py-1.5 text-xs font-bold border-2 border-[#0A0A0A] dark:border-[#2E3646] cursor-pointer ${
                surahNum === s.nomor
                  ? 'bg-[#0077FF] text-white shadow-[2px_2px_0px_#0A0A0A] dark:shadow-[2px_2px_0px_#05070A]'
                  : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935]'
              }`}
            >
              {s.nomor}. {s.nama}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0077FF] dark:text-[#38BDF8] p-4 text-xs font-bold shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A]">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="manga-panel p-12 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0077FF] dark:text-[#38BDF8]" />
          <p className="mt-3 font-mono text-xs font-bold text-[#52504A] dark:text-[#8B95A7]">Memuat surah...</p>
        </div>
      ) : data ? (
        <div className="space-y-5">
          <div className="manga-panel-ink p-6 sm:p-7 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs font-semibold text-[#ECEAE3] tabular-nums">
                  <span className="text-[#38BDF8]">Surah {data.nomor}</span>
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

            {qariOptions.length > 0 && (
              <div className="pt-4 border-t border-white/15 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold text-[#ECEAE3]">
                    <Volume2 className="w-3.5 h-3.5 text-[#38BDF8]" />
                    <span>MUROTTAL FULL SURAH & QARI AYAT</span>
                  </div>
                  <select
                    value={selectedQariId}
                    onChange={(e) => setSelectedQariId(e.target.value)}
                    className="bg-[#12151B] text-[#FAF8F3] border border-white/25 px-3 py-1.5 text-xs font-bold"
                  >
                    {qariOptions.map((q) => (
                      <option key={q.id} value={q.id}>
                        {q.name}
                      </option>
                    ))}
                  </select>
                </div>
                {activeFullAudio && (
                  <audio key={activeFullAudio} controls src={activeFullAudio} className="w-full h-10" preload="none" />
                )}
              </div>
            )}

            {surahDesc && (
              <details className="pt-3 border-t border-white/15">
                <summary className="font-mono text-xs font-bold text-[#ECEAE3] cursor-pointer">
                  Tentang Surah {data.namaLatin}
                </summary>
                <p className="mt-2 text-xs text-[#D6D3C9] leading-relaxed whitespace-pre-line">
                  {surahDesc}
                </p>
              </details>
            )}
          </div>

          <div className="space-y-3">
            {(data.ayat || []).map((ayat) => {
              const no = ayat.nomorAyat ?? 0;
              const audioUrl = getAyatAudioUrl(ayat);
              const isPlaying = playingAyat === no;
              const tafsirClean = stripTags(ayat.tafsir);
              return (
                <div
                  key={no}
                  className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-[#ECEAE3] dark:border-[#2E3646]/40 pb-2">
                    <span className="font-mono text-xs font-semibold text-[#0077FF] dark:text-[#38BDF8] tabular-nums">
                      Ayat {no}
                    </span>
                    {audioUrl && (
                      <button
                        type="button"
                        onClick={() => toggleAyatAudio(ayat)}
                        className={`manga-tap inline-flex items-center gap-1.5 px-2.5 py-1 border-2 border-[#0A0A0A] dark:border-[#2E3646] text-[11px] font-bold cursor-pointer ${
                          isPlaying
                            ? 'bg-[#0077FF] text-white'
                            : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF] hover:bg-[#ECEAE3] dark:hover:bg-[#232935]'
                        }`}
                      >
                        {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                        <span>{isPlaying ? 'Jeda' : 'Putar'}</span>
                      </button>
                    )}
                  </div>
                  {ayat.teksArab && (
                    <p className="font-arabic text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#E6E9EF] text-right leading-[2.2]">
                      {ayat.teksArab}
                    </p>
                  )}
                  {ayat.teksLatin && (
                    <p className="text-xs sm:text-sm italic text-[#52504A] dark:text-[#8B95A7] font-medium">
                      {ayat.teksLatin}
                    </p>
                  )}
                  {ayat.teksIndonesia && (
                    <p className="text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E6E9EF] leading-relaxed font-semibold">
                      {ayat.teksIndonesia}
                    </p>
                  )}
                  {tafsirClean && (
                    <details className="bg-[#FAF8F3] dark:bg-[#0B0D10] border border-[#0A0A0A]/20 dark:border-[#2E3646] p-3">
                      <summary className="font-mono text-[11px] font-bold uppercase tracking-wider text-[#52504A] dark:text-[#8B95A7] cursor-pointer">
                        Lihat Tafsir Ayat {no}
                      </summary>
                      <p className="mt-2 text-xs text-[#35332E] dark:text-[#C2C8D4] leading-relaxed whitespace-pre-line">
                        {tafsirClean}
                      </p>
                    </details>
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
const WAKTU_KEYS: Array<[keyof SholatRow, string]> = [
  ['imsak', 'Imsak'],
  ['subuh', 'Subuh'],
  ['terbit', 'Terbit'],
  ['dhuha', 'Dhuha'],
  ['dzuhur', 'Dzuhur'],
  ['ashar', 'Ashar'],
  ['maghrib', 'Maghrib'],
  ['isya', 'Isya'],
];
const WAJIB_KEYS: Array<keyof SholatRow> = ['subuh', 'dzuhur', 'ashar', 'maghrib', 'isya'];
const BULAN_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

const pad2 = (n: number) => String(n).padStart(2, '0');
const toMinutes = (s?: string): number | null => {
  const m = String(s || '').match(/(\d{1,2})[:.](\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const formatYmd = (d: Date) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

function extractStringList(payload: unknown): string[] {
  const root = payload as Record<string, unknown>;
  const list = Array.isArray(root?.data)
    ? root.data
    : Array.isArray(root?.result)
    ? root.result
    : Array.isArray(root)
    ? root
    : [];
  return list
    .map((x) => (typeof x === 'string' ? x : String((x as Record<string, unknown>)?.nama || x)))
    .filter(Boolean);
}

export function SholatView() {
  const initNow = new Date();
  const [provList, setProvList] = useState<string[]>([]);
  const [kotaList, setKotaList] = useState<string[]>([]);
  const [provinsi, setProvinsi] = useState<string>('');
  const [kabkota, setKabkota] = useState<string>('');
  const [bulan, setBulan] = useState<number>(initNow.getMonth() + 1);
  const [tahun, setTahun] = useState<string>(String(initNow.getFullYear()));
  const [jadwal, setJadwal] = useState<SholatRow[]>([]);
  const [metaLoc, setMetaLoc] = useState<{ prov: string; kab: string; bl: number; th: number }>({
    prov: '',
    kab: '',
    bl: initNow.getMonth() + 1,
    th: initNow.getFullYear(),
  });
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>('');
  const [copiedToday, setCopiedToday] = useState(false);
  const [tickNow, setTickNow] = useState<Date>(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setTickNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  const fetchKabKota = useCallback(async (prov: string, preferredKota?: string) => {
    if (!prov) {
      setKotaList([]);
      setKabkota('');
      return '';
    }
    try {
      const res = await callNexa('/jadwalsholat/kabkota', { provinsi: prov });
      if (res.type === 'json') {
        const clean = extractStringList(res.data);
        setKotaList(clean);
        if (preferredKota && clean.includes(preferredKota)) {
          setKabkota(preferredKota);
          return preferredKota;
        }
        if (clean.length > 0) {
          setKabkota(clean[0]);
          return clean[0];
        }
      }
    } catch {
      setKotaList([]);
    }
    return '';
  }, []);

  const fetchJadwal = useCallback(
    async (prov: string, kab: string, bl: number, thInput: string) => {
      const th = parseInt(thInput, 10);
      if (!prov) {
        setError('Pilih provinsi terlebih dahulu.');
        return;
      }
      if (!kab) {
        setError('Pilih kabupaten / kota terlebih dahulu.');
        return;
      }
      if (!(th >= 2000 && th <= 2100)) {
        setError('Tahun harus di antara 2000–2100.');
        return;
      }

      setLoading(true);
      setError('');
      try {
        const res = await callNexa('/jadwalsholat/jadwal', {
          provinsi: prov,
          kabkota: kab,
          bulan: String(bl),
          tahun: String(th),
        });
        if (res.type === 'json') {
          const root = res.data as Record<string, unknown>;
          const d =
            root?.data && !Array.isArray(root.data)
              ? (root.data as Record<string, unknown>)
              : root;
          const rows = Array.isArray(d?.jadwal)
            ? (d.jadwal as SholatRow[])
            : Array.isArray(root?.data)
            ? (root.data as SholatRow[])
            : [];
          setJadwal(rows);
          setMetaLoc({
            prov: String(d?.provinsi || prov),
            kab: String(d?.kabkota || kab),
            bl: Number(d?.bulan || bl),
            th: Number(d?.tahun || th),
          });
          try {
            window.localStorage.setItem(SHOLAT_PREF_KEY, JSON.stringify({ provinsi: prov, kabkota: kab }));
          } catch {
            // ignore
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat jadwal sholat.');
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    let savedProv = 'DKI Jakarta';
    let savedKota = 'Kota Jakarta';
    try {
      const saved = window.localStorage.getItem(SHOLAT_PREF_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { provinsi?: string; kabkota?: string };
        if (parsed.provinsi) savedProv = parsed.provinsi;
        if (parsed.kabkota) savedKota = parsed.kabkota;
      }
    } catch {
      // ignore
    }

    (async () => {
      try {
        const res = await callNexa('/jadwalsholat/provinsi', {});
        if (res.type === 'json') {
          const list = extractStringList(res.data);
          setProvList(list);
          const chosenProv = list.includes(savedProv) ? savedProv : list[0] || savedProv;
          setProvinsi(chosenProv);
          const chosenKota = await fetchKabKota(chosenProv, savedKota);
          if (chosenProv && chosenKota) {
            const now = new Date();
            void fetchJadwal(chosenProv, chosenKota, now.getMonth() + 1, String(now.getFullYear()));
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Gagal memuat daftar provinsi.');
      }
    })();
  }, [fetchKabKota, fetchJadwal]);

  const rowKeyOf = useCallback(
    (r: SholatRow) =>
      r.tanggal_lengkap || `${metaLoc.th}-${pad2(metaLoc.bl)}-${pad2(Number(r.tanggal || 1))}`,
    [metaLoc.bl, metaLoc.th]
  );

  const todayKey = formatYmd(tickNow);
  const tomorrowKey = formatYmd(new Date(tickNow.getTime() + 864e5));
  const isCurrentMonthYear =
    metaLoc.bl === tickNow.getMonth() + 1 && metaLoc.th === tickNow.getFullYear();

  const todayRow = useMemo(() => {
    if (!isCurrentMonthYear) return null;
    return jadwal.find((r) => rowKeyOf(r) === todayKey) || null;
  }, [isCurrentMonthYear, jadwal, rowKeyOf, todayKey]);

  const tomorrowRow = useMemo(() => {
    return jadwal.find((r) => rowKeyOf(r) === tomorrowKey) || null;
  }, [jadwal, rowKeyOf, tomorrowKey]);

  const countdown = useMemo(() => {
    if (!todayRow) return null;
    const curMin =
      tickNow.getHours() * 60 + tickNow.getMinutes() + tickNow.getSeconds() / 60;
    let nextKey: keyof SholatRow | null = null;
    let nextAt: number | null = null;

    for (const w of WAJIB_KEYS) {
      const m = toMinutes(todayRow[w] as string);
      if (m != null && m > curMin) {
        nextKey = w;
        nextAt = m;
        break;
      }
    }
    const isTomorrow = !nextKey;
    if (!nextKey) {
      nextKey = 'subuh';
      const tmSubuh = toMinutes(((tomorrowRow || todayRow).subuh as string) || '');
      nextAt = tmSubuh != null ? tmSubuh + 1440 : null;
    }

    let curWaktu: keyof SholatRow | null = null;
    for (const [w] of WAKTU_KEYS) {
      const m = toMinutes(todayRow[w] as string);
      if (m != null && m <= curMin) curWaktu = w;
    }

    const nextLabel = WAKTU_KEYS.find(([k]) => k === nextKey)?.[1] || String(nextKey);
    const curLabel = curWaktu
      ? WAKTU_KEYS.find(([k]) => k === curWaktu)?.[1] || String(curWaktu)
      : 'Malam';

    const leftSec = nextAt != null ? Math.max(0, Math.round((nextAt - curMin) * 60)) : null;
    const timerText =
      leftSec != null
        ? `${pad2(Math.floor(leftSec / 3600))}:${pad2(Math.floor((leftSec % 3600) / 60))}:${pad2(
            leftSec % 60
          )}`
        : '--:--:--';

    const targetTime = isTomorrow
      ? (tomorrowRow || todayRow).subuh
      : todayRow[nextKey];

    return {
      nextKey,
      isTomorrow,
      nextLabel,
      curLabel,
      curMin,
      curWaktu,
      timerText,
      targetTime,
    };
  }, [todayRow, tomorrowRow, tickNow]);

  const handleCopyToday = async () => {
    if (!todayRow) return;
    const text =
      `Jadwal sholat ${metaLoc.kab} — ${todayRow.hari || ''}, ${todayRow.tanggal || ''} ${
        BULAN_NAMES[metaLoc.bl - 1]
      } ${metaLoc.th}\n` +
      WAKTU_KEYS.map(([k, l]) => `${l}: ${todayRow[k] || '-'}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedToday(true);
      setTimeout(() => setCopiedToday(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-5">
      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#12151B] space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] flex items-center justify-center shrink-0">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
              Jadwal Sholat Indonesia
            </h3>
            <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium flex items-center gap-1">
              <MapPin className="w-3 h-3" />
              <span>
                {metaLoc.kab || kabkota || 'Pilih Wilayah'}
                {metaLoc.prov || provinsi ? `, ${metaLoc.prov || provinsi}` : ''} ·{' '}
                {BULAN_NAMES[(metaLoc.bl || bulan) - 1]} {metaLoc.th || tahun}
              </span>
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void fetchJadwal(provinsi, kabkota, bulan, tahun);
          }}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3"
        >
          <select
            value={provinsi}
            onChange={(e) => {
              const nextProv = e.target.value;
              setProvinsi(nextProv);
              void fetchKabKota(nextProv);
            }}
            className="manga-input px-3 py-2.5 text-xs font-bold lg:col-span-2"
          >
            <option value="">{provList.length ? 'Pilih provinsi' : 'Memuat provinsi...'}</option>
            {provList.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={kabkota}
            disabled={!provinsi || kotaList.length === 0}
            onChange={(e) => setKabkota(e.target.value)}
            className="manga-input px-3 py-2.5 text-xs font-bold lg:col-span-1"
          >
            <option value="">
              {!provinsi
                ? 'Pilih provinsi dulu'
                : kotaList.length === 0
                ? 'Memuat...'
                : 'Pilih kabupaten / kota'}
            </option>
            {kotaList.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-2">
            <select
              value={bulan}
              onChange={(e) => setBulan(Number(e.target.value))}
              className="manga-input px-2.5 py-2.5 text-xs font-bold"
              aria-label="Bulan"
            >
              {BULAN_NAMES.map((b, i) => (
                <option key={b} value={i + 1}>
                  {b}
                </option>
              ))}
            </select>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={tahun}
              onChange={(e) => setTahun(e.target.value)}
              className="manga-input px-2.5 py-2.5 text-xs font-mono font-bold text-center"
              aria-label="Tahun"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="manga-btn-ink px-4 py-2.5 text-xs inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calendar className="w-4 h-4" />}
            <span>Tampilkan</span>
          </button>
        </form>
      </div>

      {error && (
        <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0077FF] dark:text-[#38BDF8] p-4 text-xs font-bold flex items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void fetchJadwal(provinsi, kabkota, bulan, tahun)}
            className="manga-btn-paper px-3 py-1.5 text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Coba lagi</span>
          </button>
        </div>
      )}

      {/* Today's Countdown Panel */}
      {todayRow && countdown && (
        <div className="manga-panel-ink p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#38BDF8]">
                <MapPin className="w-3.5 h-3.5" />
                <span>
                  {metaLoc.kab}, {metaLoc.prov}
                </span>
              </div>
              <p className="text-sm font-bold text-[#FAF8F3] mt-0.5">
                {todayRow.hari || 'Hari Ini'}, {todayRow.tanggal} {BULAN_NAMES[metaLoc.bl - 1]}{' '}
                {metaLoc.th}
              </p>
            </div>
            <div className="sm:text-right border-2 border-white/20 bg-white/5 px-4 py-2.5">
              <span className="block font-mono text-[10px] uppercase tracking-wider text-[#D6D3C9]">
                Menuju {countdown.nextLabel}
                {countdown.isTomorrow ? ' (besok)' : ''}
              </span>
              <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#FAF8F3] tabular-nums">
                {countdown.timerText}
              </span>
              <span className="block font-mono text-[11px] text-[#34D399]">
                {String(countdown.targetTime || '-')} · Sekarang: {countdown.curLabel}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
            {WAKTU_KEYS.map(([key, label]) => {
              const m = toMinutes(todayRow[key] as string);
              const isNext = key === countdown.nextKey && !countdown.isTomorrow;
              const isPast = m != null && m <= countdown.curMin && key !== countdown.curWaktu;
              return (
                <div
                  key={String(key)}
                  className={`border-2 p-2.5 text-center transition-colors ${
                    isNext
                      ? 'border-[#38BDF8] bg-[#0077FF] text-white'
                      : isPast
                      ? 'border-white/10 bg-white/5 text-white/50'
                      : 'border-white/20 bg-white/10 text-[#FAF8F3]'
                  }`}
                >
                  <span className="block font-mono text-[10px] font-bold uppercase opacity-80">
                    {label}
                  </span>
                  <b className="font-mono text-sm font-extrabold tabular-nums">
                    {String(todayRow[key] || '-')}
                  </b>
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleCopyToday()}
              className="manga-btn-paper px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              {copiedToday ? <Check className="w-3.5 h-3.5 text-[#0F7B53]" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedToday ? 'Jadwal Disalin' : 'Salin Jadwal Hari Ini'}</span>
            </button>
            <span className="font-mono text-[10px] text-[#D6D3C9]">
              Hitung mundur mengikuti jam perangkat Anda.
            </span>
          </div>
        </div>
      )}

      {/* Monthly Table */}
      {jadwal.length > 0 && (
        <div className="manga-panel overflow-x-auto bg-[#FFFFFF] dark:bg-[#12151B]">
          <table className="w-full text-xs text-left border-collapse min-w-[740px]">
            <thead>
              <tr className="bg-[#0A0A0A] text-[#FAF8F3] font-mono text-[11px]">
                <th className="px-3 py-2.5 border-r border-white/15">TANGGAL</th>
                {WAKTU_KEYS.map(([key, label]) => (
                  <th key={String(key)} className="px-3 py-2.5 border-r border-white/15 last:border-r-0 uppercase">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#0A0A0A]/15 dark:divide-[#2E3646]/15 font-mono tabular-nums">
              {jadwal.map((row, idx) => {
                const key = rowKeyOf(row);
                const isToday = key === todayKey;
                const isFriday = /jum/i.test(row.hari || '');
                return (
                  <tr
                    key={`${key}-${idx}`}
                    className={
                      isToday
                        ? 'bg-[#0077FF] text-white font-bold'
                        : isFriday
                        ? 'bg-[#0F7B53]/10 dark:bg-[#0F7B53]/20 text-[#0A0A0A] dark:text-[#E6E9EF]'
                        : idx % 2 === 0
                        ? 'bg-[#FFFFFF] dark:bg-[#12151B] text-[#0A0A0A] dark:text-[#E6E9EF]'
                        : 'bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0A0A0A] dark:text-[#E6E9EF]'
                    }
                  >
                    <td className="px-3 py-2 font-bold border-r border-[#0A0A0A]/10 dark:border-[#2E3646]/15 whitespace-nowrap">
                      {row.tanggal || idx + 1} {(BULAN_NAMES[metaLoc.bl - 1] || '').slice(0, 3)}{' '}
                      {row.hari ? `(${row.hari})` : ''} {isToday ? '★' : ''}
                    </td>
                    {WAKTU_KEYS.map(([wk]) => (
                      <td
                        key={String(wk)}
                        className="px-3 py-2 border-r border-[#0A0A0A]/10 dark:border-[#2E3646]/15 last:border-r-0"
                      >
                        {String(row[wk] || '-')}
                      </td>
                    ))}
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
      const hay = `${d.title || d.judul || ''} ${d.translation || d.arti || d.terjemahan || ''} ${
        d.latin || ''
      }`.toLowerCase();
      return hay.includes(q);
    });
  }, [items, query]);

  return (
    <div className="space-y-5">
      <div className="manga-panel p-5 sm:p-6 bg-[#FFFFFF] dark:bg-[#12151B] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 bg-[#0F7B53] text-white border-2 border-[#0A0A0A] dark:border-[#2E3646] shadow-[3px_3px_0px_#0A0A0A] dark:shadow-[3px_3px_0px_#05070A] flex items-center justify-center shrink-0">
            <HeartHandshake className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-display text-lg sm:text-xl text-[#0A0A0A] dark:text-[#E6E9EF]">
              Kumpulan Doa Harian
            </h3>
            <p className="text-xs text-[#52504A] dark:text-[#8B95A7] font-medium">
              {items.length || 50} doa pilihan lengkap Arab, latin, arti, dan faedah.
            </p>
          </div>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-[#52504A] dark:text-[#8B95A7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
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
        <div className="border-2 border-[#0A0A0A] dark:border-[#2E3646] bg-[#FAF8F3] dark:bg-[#0B0D10] text-[#0077FF] dark:text-[#38BDF8] p-4 text-xs font-bold">
          {error}
        </div>
      )}

      {loading ? (
        <div className="manga-panel p-12 text-center screentone-light">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-[#0077FF] dark:text-[#38BDF8]" />
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((doa, idx) => (
            <article key={doa.id ?? idx} className="manga-panel p-5 bg-[#FFFFFF] dark:bg-[#12151B] space-y-3">
              <div className="flex items-start justify-between gap-3 border-b-2 border-[#0A0A0A]/10 dark:border-[#2E3646]/15 pb-2.5">
                <h4 className="font-display text-base sm:text-lg text-[#0A0A0A] dark:text-[#E6E9EF]">
                  {doa.title || doa.judul || `Doa #${idx + 1}`}
                </h4>
                <span className="font-mono text-xs font-semibold text-[#52504A] dark:text-[#8B95A7] tabular-nums shrink-0">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
              </div>
              {(doa.arabic || doa.arab) && (
                <p className="font-arabic text-2xl sm:text-3xl text-[#0A0A0A] dark:text-[#E6E9EF] text-right leading-[2.2]">
                  {doa.arabic || doa.arab}
                </p>
              )}
              {doa.latin && (
                <p className="text-xs italic text-[#52504A] dark:text-[#8B95A7] font-medium">{doa.latin}</p>
              )}
              {(doa.translation || doa.arti || doa.terjemahan) && (
                <p className="text-xs sm:text-sm text-[#0A0A0A] dark:text-[#E6E9EF] font-semibold leading-relaxed">
                  “{doa.translation || doa.arti || doa.terjemahan}”
                </p>
              )}
              {(doa.fawaid || doa.faedah || doa.source || doa.sumber) && (
                <div className="bg-[#FAF8F3] dark:bg-[#0B0D10] border border-[#0A0A0A]/20 dark:border-[#2E3646]/20 px-3 py-2 text-[11px] text-[#35332E] dark:text-[#C2C8D4] font-medium">
                  {doa.fawaid || doa.faedah}
                  {(doa.source || doa.sumber) && (
                    <span className="block mt-1 font-mono text-[10px] text-[#52504A] dark:text-[#8B95A7] font-bold">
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

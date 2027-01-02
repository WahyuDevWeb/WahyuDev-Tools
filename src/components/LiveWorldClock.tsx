import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

interface GeoLocalTimeCache {
  city: string;
  timeZone: string;
  offsetMs: number;
  savedAt: number;
}

const GEO_CACHE_KEY = 'wd_geo_localtime_v2';
const GEO_CACHE_TTL_MS = 20 * 60 * 1000;

function readGeoCache(): GeoLocalTimeCache | null {
  try {
    const raw = window.sessionStorage.getItem(GEO_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GeoLocalTimeCache>;
    if (!parsed || typeof parsed.savedAt !== 'number') return null;
    if (Date.now() - parsed.savedAt > GEO_CACHE_TTL_MS) return null;
    return {
      city: typeof parsed.city === 'string' ? parsed.city : '',
      timeZone: typeof parsed.timeZone === 'string' ? parsed.timeZone : '',
      offsetMs: typeof parsed.offsetMs === 'number' && Number.isFinite(parsed.offsetMs) ? parsed.offsetMs : 0,
      savedAt: parsed.savedAt,
    };
  } catch {
    return null;
  }
}

function writeGeoCache(entry: GeoLocalTimeCache): void {
  try {
    window.sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(entry));
  } catch {
    // Ignore storage errors
  }
}

function detectDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

function getZoneAbbrFromOffset(offsetMinutes: number, timeZone: string): string {
  if (timeZone === 'Asia/Jakarta' || timeZone === 'Asia/Pontianak') return 'WIB';
  if (timeZone === 'Asia/Makassar' || timeZone === 'Asia/Ujung_Pandang') return 'WITA';
  if (timeZone === 'Asia/Jayapura') return 'WIT';

  const idLocale =
    typeof navigator !== 'undefined' &&
    String(navigator.language || '').toLowerCase().startsWith('id');
  if (offsetMinutes === 420 && (idLocale || timeZone.startsWith('Asia/'))) return 'WIB';
  if (offsetMinutes === 480 && (idLocale || timeZone === 'Asia/Makassar')) return 'WITA';
  if (offsetMinutes === 540 && (idLocale || timeZone === 'Asia/Jayapura')) return 'WIT';

  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = Math.floor(abs / 60);
  const mm = abs % 60;
  return mm > 0 ? `UTC${sign}${hh}:${String(mm).padStart(2, '0')}` : `UTC${sign}${hh}`;
}

function getZoneAbbr(date: Date, timeZone: string): string {
  if (timeZone) {
    if (timeZone === 'Asia/Jakarta' || timeZone === 'Asia/Pontianak') return 'WIB';
    if (timeZone === 'Asia/Makassar' || timeZone === 'Asia/Ujung_Pandang') return 'WITA';
    if (timeZone === 'Asia/Jayapura') return 'WIT';
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone,
        timeZoneName: 'shortOffset',
      }).formatToParts(date);
      const raw = parts.find((p) => p.type === 'timeZoneName')?.value || '';
      const m = raw.match(/GMT([+-])(\d{1,2})(?::(\d{2}))?/i);
      if (m) {
        const sign = m[1] === '-' ? -1 : 1;
        const offsetMin = sign * (Number(m[2]) * 60 + Number(m[3] || 0));
        return getZoneAbbrFromOffset(offsetMin, timeZone);
      }
    } catch {
      // Fallback to device offset below
    }
  }
  return getZoneAbbrFromOffset(-date.getTimezoneOffset(), timeZone);
}

function getTimeParts(
  date: Date,
  timeZone: string
): { h: string; m: string; s: string; dateLabel: string } {
  if (timeZone) {
    try {
      const timeParts = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
      }).formatToParts(date);
      const hRaw = timeParts.find((p) => p.type === 'hour')?.value || '00';
      const h = hRaw === '24' ? '00' : hRaw;
      const m = timeParts.find((p) => p.type === 'minute')?.value || '00';
      const s = timeParts.find((p) => p.type === 'second')?.value || '00';

      const dateLabel = new Intl.DateTimeFormat('id-ID', {
        timeZone,
        weekday: 'short',
        day: '2-digit',
        month: 'short',
      })
        .format(date)
        .replace('.', '');
      return { h, m, s, dateLabel };
    } catch {
      // Fallback to device clock below
    }
  }
  const dateLabel = new Intl.DateTimeFormat('id-ID', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  })
    .format(date)
    .replace('.', '');
  return {
    h: String(date.getHours()).padStart(2, '0'),
    m: String(date.getMinutes()).padStart(2, '0'),
    s: String(date.getSeconds()).padStart(2, '0'),
    dateLabel,
  };
}

interface LiveWorldClockProps {
  variant?: 'inline' | 'bar';
}

export function LiveWorldClock({ variant = 'inline' }: LiveWorldClockProps) {
  const [geo, setGeo] = useState<GeoLocalTimeCache | null>(() => readGeoCache());
  const [deviceZone, setDeviceZone] = useState<string>(() => detectDeviceTimeZone());
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    let active = true;
    const cached = readGeoCache();
    if (!cached) {
      fetch('/api/status/localtime', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (!active || !data || !data.ok) return;
          const serverNow = Number(data.serverNowMs);
          const offsetMs = Number.isFinite(serverNow) ? serverNow - Date.now() : 0;
          const next: GeoLocalTimeCache = {
            city: typeof data.city === 'string' ? data.city.trim() : '',
            timeZone: typeof data.timeZone === 'string' ? data.timeZone.trim() : '',
            // Ignore tiny jitter (<3s); keep real correction if device clock drifts
            offsetMs: Math.abs(offsetMs) >= 3000 ? offsetMs : 0,
            savedAt: Date.now(),
          };
          writeGeoCache(next);
          setGeo(next);
        })
        .catch(() => {});
    }

    const syncZone = () => {
      const next = detectDeviceTimeZone();
      setDeviceZone((prev) => (prev === next ? prev : next));
    };

    let timer: number;
    const tick = () => {
      const current = new Date();
      setNow(current);
      if (current.getSeconds() === 0) {
        syncZone();
      }
      const delay = 1000 - current.getMilliseconds() + 8;
      timer = window.setTimeout(tick, delay);
    };
    tick();

    window.addEventListener('focus', syncZone);
    document.addEventListener('visibilitychange', syncZone);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('focus', syncZone);
      document.removeEventListener('visibilitychange', syncZone);
    };
  }, []);

  // Prefer server edge-detected city & timezone (exact user city on Vercel); fall back accurately to device timezone without mislabeling everyone as "Jakarta"
  const activeTimeZone = geo?.timeZone || deviceZone || '';
  const syncedDate = geo?.offsetMs ? new Date(now.getTime() + geo.offsetMs) : now;
  const localParts = getTimeParts(syncedDate, activeTimeZone);
  const localAbbr = getZoneAbbr(syncedDate, activeTimeZone);
  const locationLabel = geo?.city || 'Waktu Lokal';
  const colonVisible = syncedDate.getSeconds() % 2 === 0;

  return (
    <div
      aria-label={`Waktu lokal ${locationLabel} ${localAbbr}: ${localParts.h}:${localParts.m}:${localParts.s}`}
      className={
        variant === 'bar'
          ? 'w-full min-h-8 py-1 px-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 bg-[#0C0F14] font-mono text-[11px] select-none'
          : 'inline-flex items-center gap-2.5 px-2.5 py-0.5 border border-[#2B3444] bg-[#131720]/90 font-mono text-[11px] select-none'
      }
    >
      <span className="inline-flex flex-wrap items-center gap-1.5 min-w-0 text-[#8993A6]">
        <Globe className="w-3 h-3 text-[#00D4FF] shrink-0" />
        <span className="font-semibold text-[#BFC6D4] break-words">{locationLabel}</span>
        <span aria-hidden="true" className="text-[#4B5568]">
          ·
        </span>
        <span className="font-bold text-[#E4E8F0] tracking-wide shrink-0">{localAbbr}</span>
        {localParts.dateLabel && (
          <>
            <span
              aria-hidden="true"
              className={
                variant === 'bar'
                  ? 'hidden min-[380px]:inline text-[#4B5568]'
                  : 'hidden lg:inline text-[#4B5568]'
              }
            >
              ·
            </span>
            <span
              className={
                variant === 'bar'
                  ? 'hidden min-[380px]:inline text-[#8993A6] break-words'
                  : 'hidden lg:inline text-[#8993A6]'
              }
            >
              {localParts.dateLabel}
            </span>
          </>
        )}
      </span>

      <span className="inline-flex items-baseline tabular-nums font-bold tracking-[0.06em] shrink-0">
        <span className="text-[#E4E8F0] text-[12px] sm:text-[13px]">{localParts.h}</span>
        <span
          className={`px-[1px] transition-opacity duration-300 text-[#00D4FF] ${
            colonVisible ? 'opacity-100' : 'opacity-30'
          }`}
        >
          :
        </span>
        <span className="text-[#E4E8F0] text-[12px] sm:text-[13px]">{localParts.m}</span>
        <span className="ml-1 text-[10px] font-bold text-[#00D4FF]">{localParts.s}</span>
      </span>
    </div>
  );
}

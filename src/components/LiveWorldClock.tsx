import { useEffect, useMemo, useRef, useState } from 'react';
import { Globe } from 'lucide-react';

interface WorldZone {
  id: string;
  label: string;
  city: string;
  timeZone: string;
}

const WORLD_ZONES: WorldZone[] = [
  { id: 'wib', label: 'WIB', city: 'Jakarta', timeZone: 'Asia/Jakarta' },
  { id: 'wita', label: 'WITA', city: 'Makassar', timeZone: 'Asia/Makassar' },
  { id: 'wit', label: 'WIT', city: 'Jayapura', timeZone: 'Asia/Jayapura' },
  { id: 'sg', label: 'SGT', city: 'Singapura', timeZone: 'Asia/Singapore' },
  { id: 'jp', label: 'JST', city: 'Tokyo', timeZone: 'Asia/Tokyo' },
  { id: 'uk', label: 'GMT', city: 'London', timeZone: 'Europe/London' },
  { id: 'us', label: 'EST', city: 'New York', timeZone: 'America/New_York' },
];

function getZoneAbbr(date: Date, timeZone: string): string {
  if (timeZone === 'Asia/Jakarta' || timeZone === 'Asia/Pontianak') return 'WIB';
  if (timeZone === 'Asia/Makassar' || timeZone === 'Asia/Ujung_Pandang') return 'WITA';
  if (timeZone === 'Asia/Jayapura') return 'WIT';
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      timeZoneName: 'short',
    }).formatToParts(date);
    const abbr = parts.find((p) => p.type === 'timeZoneName')?.value;
    if (abbr) return abbr.replace(/^GMT([+-])/, 'UTC$1');
  } catch {
    // Fallback below
  }
  return 'LOC';
}

function getCityFromZone(timeZone: string): string {
  const clean = timeZone.split('/').pop() || '';
  if (!clean) return 'Lokal';
  return clean.replace(/_/g, ' ');
}

function getTimeParts(date: Date, timeZone: string): { h: string; m: string; s: string; dateLabel: string } {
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
    return {
      h: String(date.getHours()).padStart(2, '0'),
      m: String(date.getMinutes()).padStart(2, '0'),
      s: String(date.getSeconds()).padStart(2, '0'),
      dateLabel: '',
    };
  }
}

interface LiveWorldClockProps {
  variant?: 'inline' | 'bar';
}

export function LiveWorldClock({ variant = 'inline' }: LiveWorldClockProps) {
  const [now, setNow] = useState<Date>(() => new Date());
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const detectedZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
    } catch {
      return 'Asia/Jakarta';
    }
  }, []);

  useEffect(() => {
    let timer: number;
    const tick = () => {
      const current = new Date();
      setNow(current);
      const delay = 1000 - current.getMilliseconds() + 8;
      timer = window.setTimeout(tick, delay);
    };
    tick();
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const localParts = getTimeParts(now, detectedZone);
  const localAbbr = getZoneAbbr(now, detectedZone);
  const localCity = getCityFromZone(detectedZone);
  const colonVisible = now.getSeconds() % 2 === 0;

  return (
    <div
      ref={containerRef}
      className={variant === 'bar' ? 'relative w-full' : 'relative inline-flex items-center'}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Jam lokal ${localCity} ${localAbbr}. Klik untuk lihat jam dunia.`}
        className={
          variant === 'bar'
            ? 'w-full h-8 px-3 flex items-center justify-between gap-3 bg-[#0C0F14] hover:bg-[#131720] transition-colors cursor-pointer font-mono text-[11px]'
            : 'inline-flex items-center gap-2.5 px-2.5 py-0.5 border border-[#2B3444] bg-[#131720]/90 hover:border-[#E5484D]/70 transition-colors cursor-pointer font-mono text-[11px]'
        }
      >
        <span className="inline-flex items-center gap-1.5 min-w-0 text-[#8993A6]">
          <Globe className="w-3 h-3 text-[#E5484D] shrink-0" />
          <span className="truncate font-semibold text-[#BFC6D4]">{localCity}</span>
          <span aria-hidden="true" className="text-[#4B5568]">·</span>
          <span className="font-bold text-[#E4E8F0] tracking-wide shrink-0">{localAbbr}</span>
          {localParts.dateLabel && (
            <>
              <span aria-hidden="true" className={variant === 'bar' ? 'hidden min-[380px]:inline text-[#4B5568]' : 'hidden lg:inline text-[#4B5568]'}>
                ·
              </span>
              <span className={variant === 'bar' ? 'hidden min-[380px]:inline text-[#8993A6] truncate' : 'hidden lg:inline text-[#8993A6]'}>
                {localParts.dateLabel}
              </span>
            </>
          )}
        </span>

        <span className="inline-flex items-baseline tabular-nums font-bold tracking-[0.06em] shrink-0">
          <span className="text-[#E4E8F0] text-[12px] sm:text-[13px]">{localParts.h}</span>
          <span
            className={`px-[1px] transition-opacity duration-200 text-[#E5484D] ${
              colonVisible ? 'opacity-100' : 'opacity-30'
            }`}
          >
            :
          </span>
          <span className="text-[#E4E8F0] text-[12px] sm:text-[13px]">{localParts.m}</span>
          <span className="ml-1 text-[10px] font-bold text-[#E5484D]">{localParts.s}</span>
        </span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Jam Dunia"
          className={`absolute top-full mt-1.5 z-50 w-[264px] bg-[#131720] border-2 border-[#2B3444] shadow-[4px_4px_0px_#05070A] ${
            variant === 'bar' ? 'right-3' : 'left-1/2 -translate-x-1/2'
          }`}
        >
          <div className="px-3.5 py-2 border-b border-[#2B3444] bg-[#0C0F14] flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] font-bold tracking-wider uppercase text-[#BFC6D4]">
              Jam Dunia Otomatis
            </span>
            <span className="font-mono text-[10px] font-bold text-[#34D399]">
              {localAbbr}
            </span>
          </div>
          <div className="divide-y divide-[#2B3444]/60">
            {WORLD_ZONES.map((z) => {
              const p = getTimeParts(now, z.timeZone);
              const isLocal = z.timeZone === detectedZone;
              return (
                <div
                  key={z.id}
                  className={`px-3.5 py-2 flex items-center justify-between gap-2 font-mono ${
                    isLocal ? 'bg-[#191F2A]' : ''
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[11px] font-bold ${isLocal ? 'text-[#34D399]' : 'text-[#E4E8F0]'}`}>
                        {z.city}
                      </span>
                      <span className="text-[9px] font-bold text-[#8993A6] tracking-wider">
                        {z.label}
                      </span>
                    </div>
                    <span className="block text-[9px] text-[#8993A6]">{p.dateLabel}</span>
                  </div>
                  <span className="text-[12px] font-bold tabular-nums text-[#E4E8F0] tracking-wider shrink-0">
                    {p.h}:{p.m}
                    <span className="text-[10px] text-[#E5484D] ml-0.5">{p.s}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Globe } from 'lucide-react';

function detectDeviceTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jakarta';
  } catch {
    return 'Asia/Jakarta';
  }
}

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

function getTimeParts(
  date: Date,
  timeZone: string
): { h: string; m: string; s: string; dateLabel: string } {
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
  const [detectedZone, setDetectedZone] = useState<string>(() => detectDeviceTimeZone());

  useEffect(() => {
    const syncZone = () => {
      const next = detectDeviceTimeZone();
      setDetectedZone((prev) => (prev === next ? prev : next));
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
      window.clearTimeout(timer);
      window.removeEventListener('focus', syncZone);
      document.removeEventListener('visibilitychange', syncZone);
    };
  }, []);

  const localParts = getTimeParts(now, detectedZone);
  const localAbbr = getZoneAbbr(now, detectedZone);
  const localCity = getCityFromZone(detectedZone);
  const colonVisible = now.getSeconds() % 2 === 0;

  return (
    <div
      aria-label={`Waktu lokal ${localCity} ${localAbbr}: ${localParts.h}:${localParts.m}:${localParts.s}`}
      className={
        variant === 'bar'
          ? 'w-full min-h-8 py-1 px-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 bg-[#0C0F14] font-mono text-[11px] select-none'
          : 'inline-flex items-center gap-2.5 px-2.5 py-0.5 border border-[#2B3444] bg-[#131720]/90 font-mono text-[11px] select-none'
      }
    >
      <span className="inline-flex flex-wrap items-center gap-1.5 min-w-0 text-[#8993A6]">
        <Globe className="w-3 h-3 text-[#00D4FF] shrink-0" />
        <span className="font-semibold text-[#BFC6D4] break-words">{localCity}</span>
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

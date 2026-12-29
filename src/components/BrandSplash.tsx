import { useEffect, useRef, useState } from 'react';
import { TOOL_CATEGORIES, TOOLS } from '../data/toolsCatalog';

interface BrandSplashProps {
  ready: boolean;
  onFinished: () => void;
}

const TOTAL_DURATION_MS = 10000;
const EXIT_DURATION_MS = 750;
const ENTER_HOLD_MS = TOTAL_DURATION_MS - EXIT_DURATION_MS;
const BAR_COMPLETE_AT_MS = ENTER_HOLD_MS - 220;

const STAGE_LABELS = [
  'Menyiapkan ruang baca & tema',
  `Memuat ${TOOLS.length} tools & ${TOOL_CATEGORIES.length} chapter`,
  'Menyinkronkan sesi & koneksi',
  'Siap digunakan',
] as const;

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function BrandSplash({ ready, onFinished }: BrandSplashProps) {
  const readyRef = useRef<boolean>(ready);
  const exitStartedRef = useRef<boolean>(false);

  // Direct DOM refs so 120Hz frames never trigger React re-renders
  const barFillRef = useRef<HTMLDivElement | null>(null);
  const barTickRef = useRef<HTMLDivElement | null>(null);
  const pctTextRef = useRef<HTMLSpanElement | null>(null);
  const watermarkRef = useRef<HTMLDivElement | null>(null);
  const slashRef = useRef<HTMLDivElement | null>(null);
  const secondarySlashRef = useRef<HTMLDivElement | null>(null);
  const chapterLineRef = useRef<HTMLDivElement | null>(null);

  const lastIntPctRef = useRef<number>(-1);
  const lastStageRef = useRef<number>(0);

  const [stageIndex, setStageIndex] = useState<number>(0);
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  // Hard-lock viewport & document scroll while splash overlay is mounted
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const html = document.documentElement;
    const body = document.body;

    const prev = {
      htmlOverflow: html.style.overflow,
      htmlHeight: html.style.height,
      htmlOverscroll: html.style.overscrollBehavior,
      bodyOverflow: body.style.overflow,
      bodyHeight: body.style.height,
      bodyPosition: body.style.position,
      bodyTop: body.style.top,
      bodyLeft: body.style.left,
      bodyRight: body.style.right,
      bodyWidth: body.style.width,
      bodyTouchAction: body.style.touchAction,
      bodyOverscroll: body.style.overscrollBehavior,
    };

    window.scrollTo(0, 0);
    html.style.overflow = 'hidden';
    html.style.height = '100%';
    html.style.overscrollBehavior = 'none';

    body.style.overflow = 'hidden';
    body.style.height = '100%';
    body.style.position = 'fixed';
    body.style.top = '0';
    body.style.left = '0';
    body.style.right = '0';
    body.style.width = '100%';
    body.style.touchAction = 'none';
    body.style.overscrollBehavior = 'none';

    const preventScroll = (e: Event) => {
      e.preventDefault();
    };

    window.addEventListener('touchmove', preventScroll, { passive: false });
    window.addEventListener('wheel', preventScroll, { passive: false });

    return () => {
      window.removeEventListener('touchmove', preventScroll);
      window.removeEventListener('wheel', preventScroll);

      html.style.overflow = prev.htmlOverflow;
      html.style.height = prev.htmlHeight;
      html.style.overscrollBehavior = prev.htmlOverscroll;

      body.style.overflow = prev.bodyOverflow;
      body.style.height = prev.bodyHeight;
      body.style.position = prev.bodyPosition;
      body.style.top = prev.bodyTop;
      body.style.left = prev.bodyLeft;
      body.style.right = prev.bodyRight;
      body.style.width = prev.bodyWidth;
      body.style.touchAction = prev.bodyTouchAction;
      body.style.overscrollBehavior = prev.bodyOverscroll;
    };
  }, []);

  // Ultra-smooth 10-second 120fps GPU-composited timeline (zero per-frame React setState)
  useEffect(() => {
    let rafId = 0;
    let finishTimer = 0;
    let startTime: number | null = null;
    let readyElapsed: number | null = readyRef.current ? 0 : null;

    const applyVisuals = (pct: number, rawRatio: number) => {
      const clamped = Math.max(0, Math.min(1, pct / 100));
      const easedDrift = easeOutCubic(Math.min(1, rawRatio));

      if (barFillRef.current) {
        barFillRef.current.style.transform = `scale3d(${Math.max(0.001, clamped)}, 1, 1)`;
      }
      if (barTickRef.current) {
        barTickRef.current.style.transform = `translate3d(${(clamped - 1) * 100}%, 0, 0)`;
      }
      if (watermarkRef.current) {
        const shiftX = -4 - easedDrift * 9;
        watermarkRef.current.style.transform = `translate3d(${shiftX}%, -50%, 0)`;
      }
      if (slashRef.current) {
        const y = -6 + easedDrift * 10;
        slashRef.current.style.transform = `translate3d(0, ${y}%, 0) rotate(-14deg)`;
      }
      if (secondarySlashRef.current) {
        const x = 6 - easedDrift * 10;
        secondarySlashRef.current.style.transform = `translate3d(${x}%, 0, 0) rotate(-14deg)`;
      }
      if (chapterLineRef.current) {
        chapterLineRef.current.style.transform = `scale3d(1, ${0.12 + clamped * 0.88}, 1)`;
      }

      const intPct = Math.min(100, Math.round(pct));
      if (intPct !== lastIntPctRef.current) {
        lastIntPctRef.current = intPct;
        if (pctTextRef.current) {
          pctTextRef.current.textContent = String(intPct).padStart(2, '0');
        }
      }

      const nextStage = intPct >= 96 ? 3 : intPct >= 60 ? 2 : intPct >= 26 ? 1 : 0;
      if (nextStage !== lastStageRef.current) {
        lastStageRef.current = nextStage;
        setStageIndex(nextStage);
      }
    };

    applyVisuals(0, 0);

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }

      const elapsed = Math.max(0, now - startTime);
      const rawRatio = Math.min(1, elapsed / ENTER_HOLD_MS);

      if (readyRef.current && readyElapsed === null) {
        readyElapsed = elapsed;
      }

      if (!exitStartedRef.current) {
        let nextPct: number;

        if (readyRef.current) {
          const finishTarget = Math.max(BAR_COMPLETE_AT_MS, (readyElapsed ?? 0) + 420);
          const linear = Math.min(1, elapsed / finishTarget);
          nextPct = Math.min(100, easeInOutQuart(linear) * 100);
        } else {
          const linear = Math.min(1, elapsed / BAR_COMPLETE_AT_MS);
          nextPct = Math.min(95, easeInOutQuart(linear) * 95);
        }

        applyVisuals(nextPct, rawRatio);

        if (readyRef.current && elapsed >= ENTER_HOLD_MS && nextPct >= 99.6) {
          applyVisuals(100, 1);
          exitStartedRef.current = true;
          setPhase('exit');
          finishTimer = window.setTimeout(() => {
            onFinished();
          }, EXIT_DURATION_MS);
          return;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
      if (finishTimer) window.clearTimeout(finishTimer);
    };
  }, [onFinished]);

  const exiting = phase === 'exit';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat WahyuDev Tools"
      data-gh-splash="true"
      className="fixed inset-0 w-full h-[100dvh] z-[120] overflow-hidden overscroll-none touch-none select-none"
    >
      {/* Upper Full-Bleed Paper Curtain */}
      <div
        className={`gh-splash-curtain-top absolute inset-x-0 top-0 h-[50.5%] bg-[#FAF8F3] dark:bg-[#0B0D10] screentone-light ${
          exiting ? 'gh-splash-curtain-top-exit' : ''
        }`}
      >
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[#0A0A0A]/15 dark:bg-[#2E3646]/60" />
      </div>

      {/* Lower Full-Bleed Paper Curtain */}
      <div
        className={`gh-splash-curtain-bottom absolute inset-x-0 bottom-0 h-[50.5%] bg-[#FAF8F3] dark:bg-[#0B0D10] screentone-light ${
          exiting ? 'gh-splash-curtain-bottom-exit' : ''
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-[2px] bg-[#D61F26]/70 dark:bg-[#E5484D]/70" />
      </div>

      {/* Full-Bleed Kinetic Editorial Backdrop (No Centered Box) */}
      <div
        className={`absolute inset-0 pointer-events-none overflow-hidden transition-opacity duration-500 ${
          exiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        {/* Monumental Parallax Watermark */}
        <div
          ref={watermarkRef}
          aria-hidden="true"
          className="absolute top-1/2 left-0 font-display text-[clamp(8rem,26vw,22rem)] leading-none tracking-tighter text-[#0A0A0A]/[0.045] dark:text-[#E6E9EF]/[0.045] whitespace-nowrap will-change-transform"
        >
          WAHYUDEV
        </div>

        {/* Sweeping Diagonal Crimson Editorial Slash */}
        <div
          ref={slashRef}
          aria-hidden="true"
          className="absolute -top-[14%] -right-[18%] w-[64vw] max-w-[680px] h-[15vh] min-h-[76px] max-h-[140px] bg-[#D61F26] dark:bg-[#E5484D] opacity-90 will-change-transform"
        />

        {/* Hairline Companion Ink Rule */}
        <div
          ref={secondarySlashRef}
          aria-hidden="true"
          className="absolute -bottom-[10%] -left-[12%] w-[52vw] max-w-[560px] h-[2px] bg-[#0A0A0A] dark:bg-[#2E3646] will-change-transform"
        />

        {/* Subtle Vertical Chapter Progress Hairline on Right Edge */}
        <div className="hidden sm:block absolute right-8 top-24 bottom-24 w-[2px] bg-[#0A0A0A]/12 dark:bg-[#2E3646]/45">
          <div
            ref={chapterLineRef}
            className="w-full h-full bg-[#D61F26] dark:bg-[#E5484D] origin-top will-change-transform"
          />
        </div>

        {/* Minimal Print Crop Marks at Viewport Extremes */}
        <div className="absolute top-4 left-4 w-5 h-5 border-t-2 border-l-2 border-[#0A0A0A]/70 dark:border-[#8B95A7]/50" />
        <div className="absolute top-4 right-4 w-5 h-5 border-t-2 border-r-2 border-[#0A0A0A]/70 dark:border-[#8B95A7]/50" />
        <div className="absolute bottom-4 left-4 w-5 h-5 border-b-2 border-l-2 border-[#0A0A0A]/70 dark:border-[#8B95A7]/50" />
        <div className="absolute bottom-4 right-4 w-5 h-5 border-b-2 border-r-2 border-[#0A0A0A]/70 dark:border-[#8B95A7]/50" />
      </div>

      {/* Unboxed Full-Bleed Poster Layout */}
      <div
        className={`relative z-10 w-full h-full flex flex-col justify-between px-7 py-8 sm:px-14 sm:py-11 max-w-6xl mx-auto ${
          exiting ? 'gh-splash-content-exit' : ''
        }`}
      >
        {/* Top Quiet Editorial Margin */}
        <div className="flex items-center justify-between gap-4 font-mono text-[11px] sm:text-xs font-semibold text-[#52504A] dark:text-[#8B95A7] gh-splash-fade-up">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="text-[#0A0A0A] dark:text-[#E6E9EF] font-bold">Edisi Web</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">Wahyu Ramadhan</span>
          </div>
          <div className="flex items-center gap-2 shrink-0 tabular-nums">
            <span>{TOOLS.length} Tools</span>
            <span aria-hidden="true">·</span>
            <span>{TOOL_CATEGORIES.length} Chapter</span>
          </div>
        </div>

        {/* Centerpiece Naked Typographic Lockup */}
        <div className="my-auto py-8 max-w-3xl">
          {/* Sculptural Ink Monogram Directly on Paper (No Box) */}
          <div className="flex items-end gap-4 mb-6 sm:mb-8">
            <svg
              viewBox="0 0 112 76"
              className="w-[74px] h-[50px] sm:w-[96px] sm:h-[66px] overflow-visible shrink-0"
              aria-hidden="true"
            >
              <path
                d="M10 10 L27 64 L56 20 L85 64 L102 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="12"
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-monogram-draw"
              />
              <rect
                x="92"
                y="54"
                width="16"
                height="16"
                fill="currentColor"
                className="text-[#D61F26] dark:text-[#E5484D] gh-splash-seal-pop"
              />
            </svg>
          </div>

          {/* Stacked Monumental Display Wordmark */}
          <div className="space-y-0.5 sm:space-y-1">
            <div className="overflow-hidden">
              <h1 className="font-display text-[clamp(2.55rem,11.2vw,6.2rem)] leading-[0.94] tracking-[-0.03em] text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-wordmark-line-1">
                WAHYUDEV
              </h1>
            </div>
            <div className="overflow-hidden">
              <div className="font-display text-[clamp(2.55rem,11.2vw,6.2rem)] leading-[0.94] tracking-[-0.03em] text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-wordmark-line-2">
                TOOLS<span className="text-[#D61F26] dark:text-[#E5484D]">.</span>
              </div>
            </div>
          </div>

          {/* Razor-Thin Editorial Divider Rule */}
          <div className="w-full max-w-md h-[3px] bg-[#0A0A0A] dark:bg-[#2E3646] mt-6 mb-5 gh-splash-rule-expand" />

          {/* Calm Single-Paragraph Subtitle */}
          <p className="font-mono text-xs sm:text-sm leading-relaxed text-[#52504A] dark:text-[#8B95A7] max-w-md gh-splash-fade-up">
            Ruang kerja web praktis, cepat, dan siap pakai langsung dari browser dalam tampilan manga.
          </p>
        </div>

        {/* Bottom Precision Full-Width Progress Readout */}
        <div className="space-y-3 gh-splash-fade-up-late">
          <div className="flex items-end justify-between gap-4">
            <div className="space-y-0.5 min-w-0">
              <div className="font-mono text-[11px] sm:text-xs font-semibold text-[#52504A] dark:text-[#8B95A7] transition-opacity duration-300 truncate">
                {STAGE_LABELS[stageIndex]}
              </div>
              <div className="font-mono text-[10px] text-[#52504A]/80 dark:text-[#8B95A7]/80">
                © WahyuDev Tools
              </div>
            </div>

            <div className="flex items-baseline gap-0.5 font-display leading-none tabular-nums shrink-0">
              <span
                ref={pctTextRef}
                className="text-[clamp(2.25rem,8vw,3.5rem)] tracking-tight text-[#0A0A0A] dark:text-[#E6E9EF]"
              >
                00
              </span>
              <span className="font-mono text-xs sm:text-sm font-bold text-[#D61F26] dark:text-[#E5484D]">
                %
              </span>
            </div>
          </div>

          {/* Razor-Sharp 120fps GPU Progress Track */}
          <div className="relative w-full h-[4px] bg-[#0A0A0A]/14 dark:bg-[#2E3646]/70 overflow-hidden">
            <div
              ref={barFillRef}
              className="absolute inset-0 bg-[#D61F26] dark:bg-[#E5484D] origin-left will-change-transform"
              style={{ transform: 'scale3d(0.001, 1, 1)' }}
            />
            <div
              ref={barTickRef}
              className="absolute inset-0 pointer-events-none will-change-transform"
              style={{ transform: 'translate3d(-100%, 0, 0)' }}
            >
              <div className="ml-auto w-10 h-full bg-gradient-to-r from-transparent to-white/85 dark:to-[#E6E9EF]/80" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

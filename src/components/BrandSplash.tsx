import { useEffect, useRef, useState } from 'react';
import { TOOLS } from '../data/toolsCatalog';

interface BrandSplashProps {
  ready: boolean;
  onFinished: () => void;
}

const TOTAL_DURATION_MS = 3200;
const EXIT_DURATION_MS = 650;
const ENTER_HOLD_MS = TOTAL_DURATION_MS - EXIT_DURATION_MS;
const BAR_COMPLETE_AT_MS = ENTER_HOLD_MS - 180;

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function BrandSplash({ ready, onFinished }: BrandSplashProps) {
  const readyRef = useRef<boolean>(ready);
  const exitStartedRef = useRef<boolean>(false);

  const [progress, setProgress] = useState<number>(0);
  const [phase, setPhase] = useState<'enter' | 'exit'>('enter');

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  // Hard-lock viewport & document scroll while splash overlay is mounted so nothing behind leaks or shifts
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

  // Continuous 5-second animation timeline (works reliably even when system reduced-motion is enabled)
  useEffect(() => {
    let rafId = 0;
    let finishTimer = 0;
    let startTime: number | null = null;
    let readyElapsed: number | null = readyRef.current ? 0 : null;

    const tick = (now: number) => {
      if (startTime === null) {
        startTime = now;
      }

      const elapsed = Math.max(0, now - startTime);

      if (readyRef.current && readyElapsed === null) {
        readyElapsed = elapsed;
      }

      if (!exitStartedRef.current) {
        let nextPct: number;

        if (readyRef.current) {
          const finishTarget = Math.max(BAR_COMPLETE_AT_MS, (readyElapsed ?? 0) + 360);
          const linear = Math.min(1, elapsed / finishTarget);
          nextPct = Math.min(100, easeInOutCubic(linear) * 100);
        } else {
          const linear = Math.min(1, elapsed / BAR_COMPLETE_AT_MS);
          nextPct = Math.min(94, easeInOutCubic(linear) * 94);
        }

        setProgress(nextPct);

        if (readyRef.current && elapsed >= ENTER_HOLD_MS && nextPct >= 99.6) {
          setProgress(100);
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
  const pct = Math.min(100, Math.round(progress));

  const statusText = exiting || pct >= 100
    ? 'Selamat datang'
    : pct < 32
      ? 'Menyiapkan ruang kerja'
      : pct < 68
        ? `Memuat ${TOOLS.length} tools web`
        : 'Menyiapkan layanan WahyuDev Tools';

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat WahyuDev Tools"
      data-gh-splash="true"
      className="fixed inset-0 w-full h-full z-[120] overflow-hidden overscroll-none touch-none select-none"
    >
      {/* Upper Manga Washi Paper Curtain */}
      <div
        className={`gh-splash-curtain-top absolute inset-x-0 top-0 h-1/2 bg-[#FAF8F3] dark:bg-[#000000] screentone-light ${
          exiting ? 'gh-splash-curtain-top-exit' : ''
        }`}
      >
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-[#0A0A0A]" />
      </div>

      {/* Lower Manga Washi Paper Curtain */}
      <div
        className={`gh-splash-curtain-bottom absolute inset-x-0 bottom-0 h-1/2 bg-[#FAF8F3] dark:bg-[#000000] screentone-light ${
          exiting ? 'gh-splash-curtain-bottom-exit' : ''
        }`}
      >
        <div className="absolute inset-x-0 top-0 h-[3px] bg-[#D61F26]" />
      </div>

      {/* Radial Manga Speedlines & Tankōbon Print Registration Frame */}
      <div
        className={`absolute inset-0 pointer-events-none overflow-hidden transition-opacity duration-300 ${
          exiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <div className="absolute inset-[-40%] manga-speedlines opacity-80" />
        <div className="absolute inset-4 sm:inset-7 border-[3px] border-[#0A0A0A]/15 dark:border-[#F0F0F0]/15" />
        <div className="absolute inset-4 sm:inset-7">
          <div className="absolute -top-[3px] -left-[3px] w-7 h-7 border-t-[3px] border-l-[3px] border-[#0A0A0A] dark:border-[#F0F0F0]" />
          <div className="absolute -top-[3px] -right-[3px] w-7 h-7 border-t-[3px] border-r-[3px] border-[#0A0A0A] dark:border-[#F0F0F0]" />
          <div className="absolute -bottom-[3px] -left-[3px] w-7 h-7 border-b-[3px] border-l-[3px] border-[#0A0A0A] dark:border-[#F0F0F0]" />
          <div className="absolute -bottom-[3px] -right-[3px] w-7 h-7 border-b-[3px] border-r-[3px] border-[#0A0A0A] dark:border-[#F0F0F0]" />
        </div>
      </div>

      {/* Centerpiece Manga Identity Lockup */}
      <div className="relative z-10 h-full w-full flex flex-col items-center justify-center px-5 text-center">
        <div
          className={`relative flex flex-col items-center justify-center w-full max-w-md bg-[#FFFFFF] dark:bg-[#050505] border-[3px] border-[#0A0A0A] dark:border-[#F0F0F0] shadow-[8px_8px_0px_#D61F26] px-6 py-8 sm:px-9 sm:py-10 ${
            exiting ? 'gh-splash-content-exit' : ''
          }`}
        >
          {/* Manga Hanko Seal & Ink Monogram Crest */}
          <div className="relative w-[76px] h-[76px] sm:w-[88px] sm:h-[88px] mb-5 flex items-center justify-center bg-[#0A0A0A] border-[3px] border-[#0A0A0A] dark:border-[#F0F0F0] shadow-[5px_5px_0px_#D61F26]">
            <svg
              viewBox="0 0 100 100"
              className="w-full h-full"
              aria-hidden="true"
            >
              <rect
                x="10"
                y="10"
                width="80"
                height="80"
                fill="none"
                stroke="#FAF8F3"
                strokeWidth="2.5"
                strokeOpacity="0.3"
                className="gh-splash-stroke-draw"
              />
              <path
                d="M24 31 L34 69 L50 40 L66 69 L76 31"
                fill="none"
                stroke="#FAF8F3"
                strokeWidth="7.5"
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="gh-splash-monogram-draw"
              />
              <rect
                x="72"
                y="72"
                width="12"
                height="12"
                fill="#D61F26"
                className="gh-splash-seal-pop"
              />
            </svg>
          </div>

          {/* Bold Ink Display Wordmark */}
          <div className="overflow-hidden max-w-full">
            <h1 className="font-display text-[clamp(1.35rem,5.4vw,2.35rem)] leading-[1.1] tracking-tight text-[#0A0A0A] dark:text-[#F5F5F5] whitespace-nowrap gh-splash-wordmark-rise">
              WAHYUDEV TOOLS
            </h1>
          </div>

          {/* Ink Divider Rule */}
          <div className="relative mt-3.5 mb-3 w-40 sm:w-52 flex items-center justify-center">
            <div className="w-full h-[3px] bg-[#0A0A0A] dark:bg-[#F0F0F0] gh-splash-rule-expand origin-center" />
            <span className="absolute w-2.5 h-2.5 bg-[#D61F26] border-2 border-[#0A0A0A] dark:border-[#F0F0F0] rotate-45 gh-splash-seal-pop" />
          </div>

          {/* Single-line Editorial Subtitle */}
          <p className="font-mono text-[11px] sm:text-xs font-semibold text-[#52504A] dark:text-[#A3A3A3] whitespace-nowrap gh-splash-fade-up">
            Tools Web Siap Pakai <span className="mx-1 text-[#D61F26] dark:text-[#FF6B6B]">·</span> Wahyu Ramadhan
          </p>

          {/* Crisp Manga Ink Progress Bar */}
          <div className="mt-6 w-full max-w-[260px] flex flex-col items-center gap-2 gh-splash-fade-up-late">
            <div className="relative w-full h-3 bg-[#ECEAE3] dark:bg-[#0B0B0B] border-2 border-[#0A0A0A] dark:border-[#F0F0F0] overflow-hidden">
              <div
                className="absolute inset-0 origin-left bg-[#D61F26] will-change-transform"
                style={{ transform: `scaleX(${Math.max(0.02, progress / 100)})` }}
              />
            </div>

            <div className="flex items-center justify-center gap-2 font-mono text-[11px] font-semibold text-[#52504A] dark:text-[#A3A3A3] whitespace-nowrap tabular-nums">
              <span>{statusText}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#0A0A0A] dark:text-[#F5F5F5] font-bold">{pct}%</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quiet Footer Copyright Mark */}
      <div
        className={`absolute inset-x-0 bottom-6 sm:bottom-8 flex justify-center pointer-events-none transition-opacity duration-300 ${
          exiting ? 'opacity-0' : 'opacity-100'
        }`}
      >
        <span className="font-mono text-[11px] font-semibold text-[#52504A] dark:text-[#A3A3A3]">
          © WahyuDev Tools
        </span>
      </div>
    </div>
  );
}

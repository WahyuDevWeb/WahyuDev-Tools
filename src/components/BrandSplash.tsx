import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS } from '../data/toolsCatalog';
import { createSplashSoundscape, type SplashSoundController } from '../lib/splashAudio';

interface BrandSplashProps {
  ready: boolean;
  onFinished: () => void;
}

const TOTAL_DURATION_MS = 15000;
const EXIT_DURATION_MS = 820;
const ENTER_HOLD_MS = TOTAL_DURATION_MS - EXIT_DURATION_MS;
const PROGRESS_COMPLETE_AT_MS = ENTER_HOLD_MS - 260;

const STAGE_LABELS = [
  'Menyiapkan ruang kerja',
  `Memuat ${TOOLS.length} tools web`,
  'Menyinkronkan sesi',
  'Selamat datang',
] as const;

interface InkMote {
  angle: number;
  radius: number;
  speed: number;
  drift: number;
  size: number;
  alpha: number;
  phase: number;
  crimson: boolean;
}

function easeInOutQuart(t: number): number {
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

function createMotes(count: number): InkMote[] {
  const motes: InkMote[] = [];
  for (let i = 0; i < count; i++) {
    const seed = (i * 9301 + 49297) % 233280;
    const r = seed / 233280;
    const seed2 = ((i + 17) * 7919 + 104729) % 233280;
    const r2 = seed2 / 233280;
    motes.push({
      angle: r * Math.PI * 2,
      radius: 0.14 + r2 * 0.44,
      speed: (r > 0.5 ? 1 : -1) * (0.045 + r2 * 0.085),
      drift: 0.008 + r * 0.014,
      size: 1.0 + r2 * 1.9,
      alpha: 0.14 + r * 0.34,
      phase: r2 * Math.PI * 2,
      crimson: i % 5 === 0,
    });
  }
  return motes;
}

export function BrandSplash({ ready, onFinished }: BrandSplashProps) {
  const readyRef = useRef<boolean>(ready);
  const exitStartedRef = useRef<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const emblemRef = useRef<HTMLDivElement | null>(null);
  const pctRef = useRef<HTMLSpanElement | null>(null);
  const hairlineFillRef = useRef<HTMLDivElement | null>(null);
  const lastIntPctRef = useRef<number>(-1);
  const lastStageRef = useRef<number>(0);

  const [stageIndex, setStageIndex] = useState<number>(0);
  const [exiting, setExiting] = useState<boolean>(false);
  const [soundMuted, setSoundMuted] = useState<boolean>(false);
  const soundRef = useRef<SplashSoundController | null>(null);
  const elapsedSecRef = useRef<number>(0);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  // Synchronized 15-second studio soundscape (auto-unlocks on tap if browser blocks autoplay)
  useEffect(() => {
    const sound = createSplashSoundscape(TOTAL_DURATION_MS / 1000);
    soundRef.current = sound;
    sound.start();

    const unlock = () => {
      if (soundRef.current && !soundRef.current.isMuted()) {
        soundRef.current.resumeAt(elapsedSecRef.current);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('touchstart', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('touchstart', unlock);
      window.removeEventListener('keydown', unlock);
      sound.stop(450);
      soundRef.current = null;
    };
  }, []);

  const handleToggleMute = () => {
    const next = !soundMuted;
    setSoundMuted(next);
    if (soundRef.current) {
      soundRef.current.setMuted(next);
      if (!next) {
        soundRef.current.resumeAt(elapsedSecRef.current);
      }
    }
  };

  // Hard-lock scroll while opening sequence is visible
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

    const prevent = (e: Event) => e.preventDefault();
    window.addEventListener('touchmove', prevent, { passive: false });
    window.addEventListener('wheel', prevent, { passive: false });

    return () => {
      window.removeEventListener('touchmove', prevent);
      window.removeEventListener('wheel', prevent);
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

  // Seamless 10-second 120fps Canvas + DOM-ref timeline (zero per-frame React setState)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motes = createMotes(30);
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    let rafId = 0;
    let finishTimer = 0;
    let startTime: number | null = null;
    let readyElapsed: number | null = readyRef.current ? 0 : null;

    const renderScene = (elapsedSec: number, pct: number, completionPulse: number) => {
      const dark = document.documentElement.classList.contains('dark');
      const progress = Math.max(0, Math.min(1, pct / 100));

      ctx.clearRect(0, 0, width, height);

      // Pure seamless full-bleed backdrop
      ctx.fillStyle = dark ? '#0B0D10' : '#FAF8F3';
      ctx.fillRect(0, 0, width, height);

      let cx = width * 0.5;
      let cy = height * 0.38;
      const emblemEl = emblemRef.current;
      if (emblemEl) {
        const rect = emblemEl.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          cx = rect.left + rect.width * 0.5;
          cy = rect.top + rect.height * 0.5;
        }
      }
      const baseUnit = Math.min(width, height);
      const mainR = Math.max(70, Math.min(126, baseUnit * 0.195));

      // 1. Soft breathing lunar-crimson eclipse wash behind the emblem
      const breath = 0.5 + 0.5 * Math.sin(elapsedSec * 1.15);
      const haloRadius = mainR * (2.3 + progress * 0.95 + breath * 0.12);
      const halo = ctx.createRadialGradient(cx, cy, mainR * 0.1, cx, cy, haloRadius);
      if (dark) {
        halo.addColorStop(0, `rgba(229, 72, 77, ${0.14 + progress * 0.08 + breath * 0.03})`);
        halo.addColorStop(0.45, `rgba(229, 72, 77, ${0.045 + progress * 0.03})`);
        halo.addColorStop(1, 'rgba(11, 13, 16, 0)');
      } else {
        halo.addColorStop(0, `rgba(214, 31, 38, ${0.1 + progress * 0.055 + breath * 0.025})`);
        halo.addColorStop(0.5, `rgba(214, 31, 38, ${0.03 + progress * 0.02})`);
        halo.addColorStop(1, 'rgba(250, 248, 243, 0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // 2. Subtle counter-rotating atmospheric hairline rings
      const outerR = mainR * 1.42;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-elapsedSec * 0.14);
      ctx.beginPath();
      ctx.setLineDash([4, 18]);
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(230, 233, 239, 0.12)' : 'rgba(10, 10, 10, 0.10)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Fine inner ghost circle
      ctx.beginPath();
      ctx.arc(cx, cy, mainR, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(230, 233, 239, 0.11)' : 'rgba(10, 10, 10, 0.09)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 3. Delicate counter-rotating partial satin arc for depth
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsedSec * 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, mainR * 1.16, 0, Math.PI * 0.55);
      ctx.strokeStyle = dark ? 'rgba(230, 233, 239, 0.18)' : 'rgba(10, 10, 10, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, mainR * 1.16, Math.PI, Math.PI * 1.32);
      ctx.stroke();
      ctx.restore();

      // 4. Primary precision crimson progress arc (0° -> 360°)
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + progress * Math.PI * 2;
      if (progress > 0.002) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, mainR, startAngle, endAngle);
        ctx.strokeStyle = dark ? '#E5484D' : '#D61F26';
        ctx.lineWidth = 2.4;
        ctx.lineCap = 'round';
        ctx.shadowColor = dark ? 'rgba(229, 72, 77, 0.65)' : 'rgba(214, 31, 38, 0.4)';
        ctx.shadowBlur = dark ? 14 : 8;
        ctx.stroke();
        ctx.restore();

        // Crisp comet head dot gliding smoothly along the arc tip
        const tipX = cx + Math.cos(endAngle) * mainR;
        const tipY = cy + Math.sin(endAngle) * mainR;
        ctx.save();
        ctx.beginPath();
        ctx.arc(tipX, tipY, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = dark ? '#FAF8F3' : '#D61F26';
        ctx.shadowColor = dark ? 'rgba(229, 72, 77, 0.9)' : 'rgba(214, 31, 38, 0.6)';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.restore();
      }

      // 5. Poetic ink ripple when nearing 100% completion
      if (completionPulse > 0) {
        const rippleR = mainR + completionPulse * (baseUnit * 0.42);
        ctx.beginPath();
        ctx.arc(cx, cy, rippleR, 0, Math.PI * 2);
        ctx.strokeStyle = dark
          ? `rgba(229, 72, 77, ${(1 - completionPulse) * 0.42})`
          : `rgba(214, 31, 38, ${(1 - completionPulse) * 0.34})`;
        ctx.lineWidth = 1.6 * (1 - completionPulse * 0.5);
        ctx.stroke();
      }

      // 6. Quiet floating sumi-e dust embers orbiting gently in open space
      const maxDim = Math.max(width, height);
      const fadeIn = Math.min(1, elapsedSec / 1.4);
      for (let i = 0; i < motes.length; i++) {
        const m = motes[i];
        const a = m.angle + elapsedSec * m.speed;
        const rad =
          m.radius * maxDim * (0.85 + progress * 0.14) +
          Math.sin(elapsedSec * 0.8 + m.phase) * maxDim * m.drift;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad * 0.86;
        if (x < -10 || x > width + 10 || y < -10 || y > height + 10) continue;

        const twinkle = 0.55 + 0.45 * Math.sin(elapsedSec * 1.4 + m.phase);
        const aVal = m.alpha * twinkle * fadeIn;

        ctx.beginPath();
        ctx.arc(x, y, m.size, 0, Math.PI * 2);
        if (m.crimson) {
          ctx.fillStyle = dark
            ? `rgba(229, 72, 77, ${aVal * 1.1})`
            : `rgba(214, 31, 38, ${aVal * 0.9})`;
        } else {
          ctx.fillStyle = dark
            ? `rgba(230, 233, 239, ${aVal * 0.72})`
            : `rgba(10, 10, 10, ${aVal * 0.42})`;
        }
        ctx.fill();
      }
    };

    const updateDomReadout = (pct: number) => {
      const clamped = Math.max(0, Math.min(1, pct / 100));
      if (hairlineFillRef.current) {
        hairlineFillRef.current.style.transform = `scale3d(${Math.max(0.002, clamped)}, 1, 1)`;
      }
      const intPct = Math.min(100, Math.round(pct));
      if (intPct !== lastIntPctRef.current) {
        lastIntPctRef.current = intPct;
        if (pctRef.current) {
          pctRef.current.textContent = String(intPct).padStart(2, '0');
        }
      }
      const nextStage = intPct >= 97 ? 3 : intPct >= 62 ? 2 : intPct >= 26 ? 1 : 0;
      if (nextStage !== lastStageRef.current) {
        lastStageRef.current = nextStage;
        setStageIndex(nextStage);
      }
    };

    const tick = (now: number) => {
      if (startTime === null) startTime = now;
      const elapsed = Math.max(0, now - startTime);
      const elapsedSec = elapsed / 1000;
      elapsedSecRef.current = elapsedSec;

      if (readyRef.current && readyElapsed === null) {
        readyElapsed = elapsed;
      }

      let nextPct: number;
      if (readyRef.current) {
        const finishTarget = Math.max(PROGRESS_COMPLETE_AT_MS, (readyElapsed ?? 0) + 420);
        const linear = Math.min(1, elapsed / finishTarget);
        nextPct = Math.min(100, easeInOutQuart(linear) * 100);
      } else {
        const linear = Math.min(1, elapsed / PROGRESS_COMPLETE_AT_MS);
        nextPct = Math.min(95, easeInOutQuart(linear) * 95);
      }

      const completionPulse =
        nextPct >= 96 ? Math.min(1, Math.max(0, (elapsed - PROGRESS_COMPLETE_AT_MS + 350) / 1100)) : 0;

      renderScene(elapsedSec, nextPct, completionPulse);
      updateDomReadout(nextPct);

      if (!exitStartedRef.current && readyRef.current && elapsed >= ENTER_HOLD_MS && nextPct >= 99.6) {
        updateDomReadout(100);
        exitStartedRef.current = true;
        setExiting(true);
        soundRef.current?.stop(EXIT_DURATION_MS);
        finishTimer = window.setTimeout(() => {
          onFinished();
        }, EXIT_DURATION_MS);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      window.cancelAnimationFrame(rafId);
      if (finishTimer) window.clearTimeout(finishTimer);
    };
  }, [onFinished]);

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Memuat WahyuDev Tools"
      data-gh-splash="true"
      className={`fixed inset-0 w-full h-[100dvh] z-[120] overflow-hidden overscroll-none touch-none select-none ${
        exiting ? 'gh-splash-exit-shell' : 'gh-splash-enter-shell'
      }`}
    >
      {/* Seamless 120fps Canvas Background — Zero Borders, Zero Seams, Zero Brackets */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full block pointer-events-none"
      />

      {/* Open, Calm, Centered Luxury Typography Layout */}
      <div className="relative z-10 w-full h-full flex flex-col items-center justify-between px-8 py-12 sm:py-16">
        {/* Top quiet bar with discrete sound toggle */}
        <div className="w-full flex items-center justify-end">
          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={soundMuted ? 'Aktifkan suara pembuka' : 'Bisukan suara pembuka'}
            title={soundMuted ? 'Aktifkan suara' : 'Bisukan suara'}
            className="p-2 text-[#8B95A7] hover:text-[#E6E9EF] transition-colors cursor-pointer"
          >
            {soundMuted ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* Center Hero Lockup — Floating Serene Inside the Orbital Ring */}
        <div className="flex flex-col items-center text-center">
          {/* Sculptural W Monogram Centered Inside the Canvas Orbital Arc */}
          <div
            ref={emblemRef}
            className="flex items-center justify-center mb-20 sm:mb-24 gh-splash-emblem-float"
          >
            <svg
              viewBox="0 0 112 76"
              className="w-[64px] h-[44px] sm:w-[78px] sm:h-[54px] overflow-visible"
              aria-hidden="true"
            >
              <path
                d="M10 10 L27 64 L56 20 L85 64 L102 10"
                fill="none"
                stroke="currentColor"
                strokeWidth="10.5"
                strokeLinecap="square"
                strokeLinejoin="miter"
                className="text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-monogram-draw"
              />
              <rect
                x="92"
                y="54"
                width="14"
                height="14"
                fill="currentColor"
                className="text-[#D61F26] dark:text-[#E5484D] gh-splash-seal-pop"
              />
            </svg>
          </div>

          {/* Cinematic Wide-Tracked Display Title */}
          <div className="space-y-1">
            <h1 className="font-display text-[clamp(1.75rem,8.2vw,3.6rem)] leading-[1.08] text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-title-line-1">
              WAHYUDEV
            </h1>
            <div className="font-display text-[clamp(1.75rem,8.2vw,3.6rem)] leading-[1.08] text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-title-line-2">
              TOOLS<span className="text-[#D61F26] dark:text-[#E5484D]">.</span>
            </div>
          </div>

          {/* Unboxed Quiet Editorial Credits */}
          <p className="mt-5 font-mono text-[11px] sm:text-xs tracking-[0.06em] text-[#52504A] dark:text-[#8B95A7] gh-splash-sub-reveal">
            Wahyu Ramadhan
            <span aria-hidden="true" className="mx-2 opacity-50">·</span>
            {TOOLS.length} Tools
            <span aria-hidden="true" className="mx-2 opacity-50">·</span>
            {TOOL_CATEGORIES.length} Chapter
          </p>
        </div>

        {/* Bottom Serene Minimal Progress Readout (Centered, Generous Margin) */}
        <div className="flex flex-col items-center gap-3 w-full max-w-[240px] gh-splash-footer-reveal">
          <div
            key={stageIndex}
            className="font-mono text-[11px] tracking-[0.04em] text-[#52504A] dark:text-[#8B95A7] gh-splash-stage-in"
          >
            {STAGE_LABELS[stageIndex]}
          </div>

          <div className="relative w-44 sm:w-52 h-[2px] bg-[#0A0A0A]/14 dark:bg-[#E6E9EF]/16 overflow-hidden">
            <div
              ref={hairlineFillRef}
              className="absolute inset-0 bg-[#D61F26] dark:bg-[#E5484D] origin-left will-change-transform"
              style={{ transform: 'scale3d(0.002, 1, 1)' }}
            />
          </div>

          <div className="flex items-baseline gap-0.5 font-mono text-xs font-bold tabular-nums text-[#0A0A0A] dark:text-[#E6E9EF]">
            <span ref={pctRef}>00</span>
            <span className="text-[#D61F26] dark:text-[#E5484D]">%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

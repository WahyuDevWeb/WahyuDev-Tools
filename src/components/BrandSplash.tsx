import { useEffect, useRef, useState } from 'react';
import { TOOL_CATEGORIES, TOOLS } from '../data/toolsCatalog';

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

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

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
      width = window.innerWidth || document.documentElement.clientWidth || 360;
      height = window.innerHeight || document.documentElement.clientHeight || 640;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('orientationchange', resize, { passive: true });

    let rafId = 0;
    let finishTimer = 0;
    let startTime: number | null = null;
    let readyElapsed: number | null = readyRef.current ? 0 : null;

    const renderScene = (elapsedSec: number, pct: number, completionPulse: number) => {
      const dark = document.documentElement.classList.contains('dark');
      const progress = Math.max(0, Math.min(1, pct / 100));

      ctx.clearRect(0, 0, width, height);

      // Pure seamless full-bleed backdrop
      ctx.fillStyle = dark ? '#070B14' : '#FAF8F3';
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

      // 1. Soft breathing electric-azure cyber-manga aura behind the emblem
      const breath = 0.5 + 0.5 * Math.sin(elapsedSec * 1.15);
      const haloRadius = mainR * (2.35 + progress * 0.95 + breath * 0.12);
      const halo = ctx.createRadialGradient(cx, cy, mainR * 0.1, cx, cy, haloRadius);
      if (dark) {
        halo.addColorStop(0, `rgba(0, 180, 255, ${0.18 + progress * 0.08 + breath * 0.03})`);
        halo.addColorStop(0.45, `rgba(0, 119, 255, ${0.065 + progress * 0.035})`);
        halo.addColorStop(1, 'rgba(7, 11, 20, 0)');
      } else {
        halo.addColorStop(0, `rgba(0, 119, 255, ${0.12 + progress * 0.06 + breath * 0.025})`);
        halo.addColorStop(0.5, `rgba(0, 168, 255, ${0.04 + progress * 0.02})`);
        halo.addColorStop(1, 'rgba(250, 248, 243, 0)');
      }
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, haloRadius, 0, Math.PI * 2);
      ctx.fill();

      // 1b. Subtle rotating Manga Shonen radial speed-lines (120fps)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsedSec * 0.04);
      const rayCount = 36;
      for (let i = 0; i < rayCount; i++) {
        const ang = (i / rayCount) * Math.PI * 2;
        const rInner = mainR * (1.52 + (i % 3) * 0.12);
        const rOuter = Math.max(width, height) * 0.85;
        ctx.beginPath();
        ctx.moveTo(Math.cos(ang) * rInner, Math.sin(ang) * rInner);
        ctx.lineTo(Math.cos(ang) * rOuter, Math.sin(ang) * rOuter);
        ctx.strokeStyle = dark
          ? i % 4 === 0
            ? 'rgba(0, 212, 255, 0.075)'
            : 'rgba(214, 232, 255, 0.03)'
          : 'rgba(0, 102, 204, 0.045)';
        ctx.lineWidth = i % 4 === 0 ? 1.15 : 0.7;
        ctx.stroke();
      }
      ctx.restore();

      // 2. Subtle counter-rotating atmospheric hairline rings
      const outerR = mainR * 1.42;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-elapsedSec * 0.14);
      ctx.beginPath();
      ctx.setLineDash([4, 18]);
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(125, 211, 252, 0.18)' : 'rgba(10, 10, 10, 0.12)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Fine inner ghost circle
      ctx.beginPath();
      ctx.arc(cx, cy, mainR, 0, Math.PI * 2);
      ctx.strokeStyle = dark ? 'rgba(125, 211, 252, 0.14)' : 'rgba(10, 10, 10, 0.09)';
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // 3. Delicate counter-rotating partial satin arc for depth
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsedSec * 0.34);
      ctx.beginPath();
      ctx.arc(0, 0, mainR * 1.16, 0, Math.PI * 0.55);
      ctx.strokeStyle = dark ? 'rgba(56, 189, 248, 0.24)' : 'rgba(0, 119, 255, 0.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, mainR * 1.16, Math.PI, Math.PI * 1.32);
      ctx.stroke();
      ctx.restore();

      // 4. Primary precision electric azure progress arc (0° -> 360°)
      const startAngle = -Math.PI / 2;
      const endAngle = startAngle + progress * Math.PI * 2;
      if (progress > 0.002) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, mainR, startAngle, endAngle);
        ctx.strokeStyle = dark ? '#00D4FF' : '#0077FF';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.shadowColor = dark ? 'rgba(0, 212, 255, 0.72)' : 'rgba(0, 119, 255, 0.42)';
        ctx.shadowBlur = dark ? 16 : 8;
        ctx.stroke();
        ctx.restore();

        // Crisp comet head dot gliding smoothly along the arc tip
        const tipX = cx + Math.cos(endAngle) * mainR;
        const tipY = cy + Math.sin(endAngle) * mainR;
        ctx.save();
        ctx.beginPath();
        ctx.arc(tipX, tipY, 3.8, 0, Math.PI * 2);
        ctx.fillStyle = dark ? '#F0FBFF' : '#0077FF';
        ctx.shadowColor = dark ? 'rgba(0, 212, 255, 0.95)' : 'rgba(0, 119, 255, 0.65)';
        ctx.shadowBlur = 14;
        ctx.fill();
        ctx.restore();
      }

      // 5. Poetic ink ripple when nearing 100% completion
      if (completionPulse > 0) {
        const rippleR = mainR + completionPulse * (baseUnit * 0.42);
        ctx.beginPath();
        ctx.arc(cx, cy, rippleR, 0, Math.PI * 2);
        ctx.strokeStyle = dark
          ? `rgba(0, 212, 255, ${(1 - completionPulse) * 0.46})`
          : `rgba(0, 119, 255, ${(1 - completionPulse) * 0.36})`;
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
            ? `rgba(0, 212, 255, ${aVal * 1.2})`
            : `rgba(0, 119, 255, ${aVal * 0.95})`;
        } else {
          ctx.fillStyle = dark
            ? `rgba(214, 236, 255, ${aVal * 0.72})`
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
        finishTimer = window.setTimeout(() => {
          onFinished();
        }, EXIT_DURATION_MS);
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    renderScene(0, 0, 0);
    updateDomReadout(0);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('orientationchange', resize);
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
      className={`fixed inset-0 w-full h-[100dvh] z-[120] overflow-hidden overscroll-none touch-none select-none bg-[#FAF8F3] dark:bg-[#070B14] ${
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
        {/* Top quiet spacer */}
        <div className="h-4" aria-hidden="true" />

        {/* Center Hero Lockup — Floating Serene Inside the Orbital Ring */}
        <div className="flex flex-col items-center text-center">
          {/* Electric Cyan-Azure Cyber-Manga Kinetic W Crest Centered Inside the Orbital Arc */}
          <div
            ref={emblemRef}
            className="flex items-center justify-center mb-20 sm:mb-24 gh-splash-emblem-float"
          >
            <svg
              viewBox="0 0 160 100"
              className="w-[104px] h-[64px] sm:w-[128px] sm:h-[78px] overflow-visible drop-shadow-[0_0_22px_rgba(0,212,255,0.48)]"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="splashCyanMain" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#94FAFF" />
                  <stop offset="48%" stopColor="#00D4FF" />
                  <stop offset="100%" stopColor="#0077FF" />
                </linearGradient>
                <linearGradient id="splashCyanCore" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#0066FF" />
                  <stop offset="50%" stopColor="#38BDF8" />
                  <stop offset="100%" stopColor="#E0FCFF" />
                </linearGradient>
              </defs>

              {/* Kinetic Horizontal Speed-Lines */}
              <g stroke="#00D4FF" strokeLinecap="round" className="gh-splash-seal-pop">
                <line x1="2" y1="22" x2="34" y2="22" strokeWidth="2.2" opacity="0.85" />
                <line x1="12" y1="42" x2="36" y2="42" strokeWidth="1.6" opacity="0.55" />
                <line x1="6" y1="62" x2="40" y2="62" strokeWidth="2.4" opacity="0.8" />
                <line x1="126" y1="22" x2="158" y2="22" strokeWidth="2.2" opacity="0.85" />
                <line x1="124" y1="42" x2="148" y2="42" strokeWidth="1.6" opacity="0.55" />
                <line x1="120" y1="62" x2="154" y2="62" strokeWidth="2.4" opacity="0.8" />
              </g>

              {/* Outer Kinetic Blue W Ribbon */}
              <polyline
                points="28,22 58,80 82,30 104,80 132,22"
                fill="none"
                stroke="url(#splashCyanMain)"
                strokeWidth="12"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="gh-splash-monogram-draw"
              />
              {/* Negative-Space Channel */}
              <polyline
                points="28,22 58,80 82,30 104,80 132,22"
                fill="none"
                stroke="#070B14"
                strokeWidth="6"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="gh-splash-monogram-draw"
              />
              {/* Luminous Filament Core */}
              <polyline
                points="28,22 58,80 82,30 104,80 132,22"
                fill="none"
                stroke="url(#splashCyanCore)"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="gh-splash-monogram-draw"
              />
            </svg>
          </div>

          {/* Cinematic Wide-Tracked Display Title */}
          <div className="space-y-1">
            <h1 className="font-display text-[clamp(1.75rem,8.2vw,3.6rem)] leading-[1.08] text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-title-line-1">
              WAHYUDEV
            </h1>
            <div className="font-display text-[clamp(1.75rem,8.2vw,3.6rem)] leading-[1.08] text-[#0A0A0A] dark:text-[#E6E9EF] gh-splash-title-line-2">
              TOOLS<span className="text-[#0077FF] dark:text-[#00D4FF]">.</span>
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
              className="absolute inset-0 bg-[#0077FF] dark:bg-[#00D4FF] origin-left will-change-transform"
              style={{ transform: 'scale3d(0.002, 1, 1)' }}
            />
          </div>

          <div className="flex items-baseline gap-0.5 font-mono text-xs font-bold tabular-nums text-[#0A0A0A] dark:text-[#E6E9EF]">
            <span ref={pctRef}>00</span>
            <span className="text-[#0077FF] dark:text-[#00D4FF]">%</span>
          </div>
        </div>
      </div>
    </div>
  );
}

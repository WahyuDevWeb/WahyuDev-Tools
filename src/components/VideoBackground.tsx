import { memo, useEffect, useRef } from 'react';

/**
 * Authentic Japanese Manga screentone (ami-ten) & subtle diagonal ink accent background.
 * Automatically adapts between Washi Paper (Light) and Sumi Ink (Dark) via MutationObserver.
 * Optimized for 120fps scrolling: renders once per resize or theme toggle.
 */
function VideoBackgroundImpl() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const lines = Array.from({ length: 14 }, (_, i) => ({
      x: ((i * 97) % 1000) / 1000,
      y: ((i * 173) % 1000) / 1000,
      len: 85 + (i % 4) * 38,
      thick: 0.55 + (i % 3) * 0.28,
      alpha: 0.032 + (i % 4) * 0.014,
    }));

    const renderStatic = () => {
      const isDark = document.documentElement.classList.contains('dark');
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = isDark ? '#000000' : '#FAF8F3';
      ctx.fillRect(0, 0, w, h);

      const dotRgb = isDark ? '245, 245, 245' : '10, 10, 10';
      const dotScale = isDark ? 0.65 : 1;

      // Screentone dot grid rendered once per resize/theme switch
      const spacing = 22;
      for (let gx = 10; gx < w; gx += spacing) {
        for (let gy = 10; gy < h; gy += spacing) {
          const edge = Math.min(gx / w, (w - gx) / w, gy / h, (h - gy) / h);
          const tone = Math.max(0.18, 1 - edge * 2.2);
          ctx.beginPath();
          ctx.arc(gx, gy, 0.8 + tone * 0.85, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${dotRgb}, ${((0.04 + tone * 0.065) * dotScale).toFixed(3)})`;
          ctx.fill();
        }
      }

      // Subtle diagonal Japanese manga speedline accents
      for (const l of lines) {
        const px = l.x * w;
        const py = l.y * h;
        ctx.strokeStyle = `rgba(${dotRgb}, ${(l.alpha * (isDark ? 1.15 : 1)).toFixed(3)})`;
        ctx.lineWidth = l.thick;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px + l.len, py - l.len * 0.54);
        ctx.stroke();
      }

      // Print registration corner crop marks
      ctx.strokeStyle = isDark ? 'rgba(235, 230, 218, 0.16)' : 'rgba(10, 10, 10, 0.14)';
      ctx.lineWidth = 1;
      const pad = 16;
      const tick = 18;
      ctx.beginPath();
      ctx.moveTo(pad, pad + tick);
      ctx.lineTo(pad, pad);
      ctx.lineTo(pad + tick, pad);
      ctx.moveTo(w - pad - tick, pad);
      ctx.lineTo(w - pad, pad);
      ctx.lineTo(w - pad, pad + tick);
      ctx.moveTo(pad, h - pad - tick);
      ctx.lineTo(pad, h - pad);
      ctx.lineTo(pad + tick, h - pad);
      ctx.moveTo(w - pad - tick, h - pad);
      ctx.lineTo(w - pad, h - pad);
      ctx.lineTo(w - pad, h - pad - tick);
      ctx.stroke();
    };

    renderStatic();

    let resizeRaf = 0;
    const onResize = () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(renderStatic);
    };
    window.addEventListener('resize', onResize, { passive: true });

    const observer = new MutationObserver(() => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      resizeRaf = requestAnimationFrame(renderStatic);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class'],
    });

    return () => {
      if (resizeRaf) cancelAnimationFrame(resizeRaf);
      window.removeEventListener('resize', onResize);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 -z-10 overflow-hidden pointer-events-none bg-[#FAF8F3] dark:bg-[#000000]"
      style={{ contain: 'strict', transform: 'translate3d(0,0,0)' }}
    >
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}

export const VideoBackground = memo(VideoBackgroundImpl);

/**
 * 120fps momentum wheel scrolling for desktop fine-pointer devices.
 * Yields immediately to nested scrollable containers (modals, chat drawers, tables),
 * respects `prefers-reduced-motion: reduce`, and syncs cleanly with native scrollbar
 * drags or programmatic `scrollTo` calls.
 */
export function initSmoothWheelScroll(): () => void {
  if (typeof window === 'undefined') return () => {};

  const finePointer = window.matchMedia?.('(pointer: fine)').matches ?? false;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (!finePointer || reducedMotion) {
    return () => {};
  }

  let currentY = window.scrollY;
  let targetY = window.scrollY;
  let rafId = 0;
  let lastTime = 0;
  let isProgrammaticStep = false;

  const getMaxScroll = (): number =>
    Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  const canScrollInner = (target: EventTarget | null, deltaY: number): boolean => {
    let el = target instanceof HTMLElement ? target : null;
    while (el && el !== document.body && el !== document.documentElement) {
      const style = window.getComputedStyle(el);
      const oy = style.overflowY;
      if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && el.scrollHeight > el.clientHeight + 2) {
        if (deltaY > 0 && el.scrollTop + el.clientHeight < el.scrollHeight - 1) return true;
        if (deltaY < 0 && el.scrollTop > 1) return true;
      }
      if (el.getAttribute('role') === 'dialog' && oy !== 'visible' && el.scrollHeight > el.clientHeight) {
        return true;
      }
      el = el.parentElement;
    }
    return false;
  };

  const stopRaf = () => {
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    lastTime = 0;
  };

  const tick = (now: number) => {
    if (!lastTime) lastTime = now;
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;

    const maxScroll = getMaxScroll();
    targetY = Math.max(0, Math.min(maxScroll, targetY));

    // Exponential damping calibrated for 60Hz–144Hz/120fps monitors
    const alpha = 1 - Math.exp(-dt * 15);
    currentY += (targetY - currentY) * alpha;

    const remaining = Math.abs(targetY - currentY);
    isProgrammaticStep = true;
    if (remaining < 0.45) {
      currentY = targetY;
      window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });
      isProgrammaticStep = false;
      stopRaf();
      return;
    }

    window.scrollTo({ top: currentY, behavior: 'instant' as ScrollBehavior });
    isProgrammaticStep = false;
    rafId = window.requestAnimationFrame(tick);
  };

  const onWheel = (e: WheelEvent) => {
    if (e.ctrlKey || e.metaKey || e.defaultPrevented) return;
    if (canScrollInner(e.target, e.deltaY)) return;

    e.preventDefault();

    let delta = e.deltaY;
    if (e.deltaMode === 1) delta *= 36;
    else if (e.deltaMode === 2) delta *= window.innerHeight * 0.85;

    if (!rafId) {
      currentY = window.scrollY;
      targetY = window.scrollY;
    }

    const maxScroll = getMaxScroll();
    targetY = Math.max(0, Math.min(maxScroll, targetY + delta));

    if (!rafId) {
      lastTime = 0;
      rafId = window.requestAnimationFrame(tick);
    }
  };

  const onNativeScroll = () => {
    if (isProgrammaticStep) return;
    if (!rafId || Math.abs(window.scrollY - currentY) > 6) {
      stopRaf();
      currentY = window.scrollY;
      targetY = window.scrollY;
    }
  };

  window.addEventListener('wheel', onWheel, { passive: false });
  window.addEventListener('scroll', onNativeScroll, { passive: true });

  return () => {
    stopRaf();
    window.removeEventListener('wheel', onWheel);
    window.removeEventListener('scroll', onNativeScroll);
  };
}

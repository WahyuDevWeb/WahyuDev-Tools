import { createRoot } from 'react-dom/client';
import { MotionConfig } from 'framer-motion';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import './index.css';

const SW_RELOAD_GUARD_KEY = 'wd_sw_reload_ts';

function canAutoReloadNow(): boolean {
  try {
    const last = Number(window.sessionStorage.getItem(SW_RELOAD_GUARD_KEY) || '0');
    if (Date.now() - last < 15_000) return false;
    window.sessionStorage.setItem(SW_RELOAD_GUARD_KEY, String(Date.now()));
    return true;
  } catch {
    return false;
  }
}

async function clearStaleCachesAndReload() {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((reg) => reg.unregister().catch(() => false)));
    }
    if ('caches' in window) {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
    }
  } catch {
    // Ignore cleanup errors and proceed to reload
  }
  window.location.reload();
}

function renderBootFallback(message: string) {
  const rootEl = document.getElementById('root');
  if (!rootEl) return;
  const wrap = document.createElement('div');
  wrap.className = 'min-h-screen bg-[#FAF8F3] dark:bg-[#111110] text-[#0A0A0A] dark:text-[#F3EFE6] flex items-center justify-center p-6';

  const card = document.createElement('div');
  card.className = 'manga-panel bg-white dark:bg-[#1A1A18] max-w-md w-full p-6 text-center space-y-4 border-2 border-[#0A0A0A] dark:border-[#EBE6DA]';

  const title = document.createElement('h1');
  title.className = 'font-display text-2xl text-[#0A0A0A] dark:text-[#F3EFE6]';
  title.textContent = 'Terjadi Kendala Saat Memuat';

  const desc = document.createElement('p');
  desc.className = 'text-xs font-mono text-[#52504A] dark:text-[#A6A196] break-words';
  desc.textContent = message || 'Cache browser mungkin versi lama. Tekan tombol di bawah untuk memuat ulang.';

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'manga-btn-crimson px-5 py-2.5 text-sm cursor-pointer';
  btn.textContent = 'Bersihkan Cache & Muat Ulang';
  btn.addEventListener('click', () => {
    void clearStaleCachesAndReload();
  });

  card.append(title, desc, btn);
  wrap.append(card);
  rootEl.replaceChildren(wrap);
}

if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    event.preventDefault();
    if (canAutoReloadNow()) {
      void clearStaleCachesAndReload();
    }
  });
}

if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

  // Guard reload so a newer Service Worker activates cleanly at most once per deploy
  // without causing double-reload races on mobile Chrome/WebAPK.
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadControllerAtBoot || !canAutoReloadNow()) return;
    window.location.reload();
  });

  registerSW({
    immediate: true,
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => {
        if (!navigator.onLine) return;
        void registration.update().catch(() => {});
      };
      checkUpdate();
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkUpdate();
        }
      });
      window.addEventListener('online', checkUpdate);
      window.setInterval(checkUpdate, 10 * 60 * 1000);
    },
    onRegisterError(err) {
      console.warn('[PWA] Service worker registration skipped:', err);
    },
  });
}

try {
  const rootElement = document.getElementById('root');
  if (!rootElement) {
    throw new Error('Elemen #root tidak ditemukan di halaman.');
  }
  createRoot(rootElement).render(
    <ErrorBoundary>
      <MotionConfig
        reducedMotion="user"
        transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.72 }}
      >
        <App />
      </MotionConfig>
    </ErrorBoundary>
  );
} catch (err) {
  const message = err instanceof Error ? err.message : String(err || 'Gagal memuat aplikasi.');
  console.error('Boot error:', err);
  renderBootFallback(message);
}

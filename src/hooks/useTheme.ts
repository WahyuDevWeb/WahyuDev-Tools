import { useEffect } from 'react';

export type MangaTheme = 'dark';

function applyPermanentDarkTheme(): void {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.add('dark');
  document.documentElement.style.colorScheme = 'dark';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', '#0B0D10');
  }
  const appleMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleMeta) {
    appleMeta.setAttribute('content', 'black-translucent');
  }
}

export function setMangaTheme(_next?: MangaTheme): void {
  applyPermanentDarkTheme();
}

export function useTheme() {
  useEffect(() => {
    applyPermanentDarkTheme();
  }, []);

  return {
    theme: 'dark' as MangaTheme,
    isDark: true,
    setTheme: setMangaTheme,
    toggleTheme: () => applyPermanentDarkTheme(),
  };
}

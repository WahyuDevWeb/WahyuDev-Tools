import { useCallback, useEffect, useState } from 'react';

export type MangaTheme = 'light' | 'dark';

const THEME_STORAGE_KEY = 'wd_theme';
const THEME_EVENT_NAME = 'wd-theme-change';

function readInitialTheme(): MangaTheme {
  if (typeof window === 'undefined') return 'light';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
  } catch {
    // Ignore storage access errors
  }
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function applyThemeToDom(theme: MangaTheme): void {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', isDark ? '#111110' : '#FAF8F3');
  }
  const appleMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]');
  if (appleMeta) {
    appleMeta.setAttribute('content', isDark ? 'black-translucent' : 'default');
  }
}

export function setMangaTheme(next: MangaTheme): void {
  applyThemeToDom(next);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Ignore storage access errors
  }
  window.dispatchEvent(new CustomEvent<MangaTheme>(THEME_EVENT_NAME, { detail: next }));
}

export function useTheme() {
  const [theme, setThemeState] = useState<MangaTheme>(() => readInitialTheme());

  useEffect(() => {
    const sync = () => {
      const current = readInitialTheme();
      setThemeState(current);
      applyThemeToDom(current);
    };
    const onCustom = (ev: Event) => {
      const detail = (ev as CustomEvent<MangaTheme>).detail;
      if (detail === 'dark' || detail === 'light') {
        setThemeState(detail);
      } else {
        sync();
      }
    };
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === THEME_STORAGE_KEY) sync();
    };
    applyThemeToDom(readInitialTheme());
    window.addEventListener(THEME_EVENT_NAME, onCustom);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(THEME_EVENT_NAME, onCustom);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const setTheme = useCallback((next: MangaTheme) => {
    setThemeState(next);
    setMangaTheme(next);
  }, []);

  const toggleTheme = useCallback(() => {
    const next: MangaTheme = readInitialTheme() === 'dark' ? 'light' : 'dark';
    setThemeState(next);
    setMangaTheme(next);
  }, []);

  return {
    theme,
    isDark: theme === 'dark',
    setTheme,
    toggleTheme,
  };
}

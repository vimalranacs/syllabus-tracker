import { useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

// Versioned key: the new calm light theme is the default for everyone once;
// a theme chosen via the toggle from then on is remembered under this key.
const STORAGE_KEY = 'ro_theme_v2';
const LEGACY_STORAGE_KEY = 'ro_theme';
const listeners = new Set<() => void>();

let current: Theme = 'light';

function preferredTheme(): Theme {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    // First visit under the new calm theme: light is the default for everyone,
    // regardless of the old saved choice or the OS colour scheme.
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
  return 'light';
}

function apply(theme: Theme): void {
  const root = document.documentElement;
  root.classList.toggle('dark', theme === 'dark');
  root.style.colorScheme = theme;
}

function emit(): void {
  listeners.forEach(listener => listener());
}

/** Call once before the app renders to avoid a flash of the wrong theme. */
export function initTheme(): void {
  current = preferredTheme();
  apply(current);
}

export function getTheme(): Theme {
  return current;
}

export function setTheme(theme: Theme): void {
  current = theme;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* storage unavailable */
  }
  apply(theme);
  emit();
}

export function toggleTheme(): void {
  setTheme(current === 'dark' ? 'light' : 'dark');
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme, getTheme);
  return { theme, setTheme, toggleTheme };
}

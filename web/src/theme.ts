import { useSyncExternalStore } from 'react';

/** Pilihan tema per perangkat. Default gelap; "system" mengikuti pengaturan HP/OS. */
export type ThemePref = 'dark' | 'light' | 'system';

const KEY = 'tf_theme';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const listeners = new Set<() => void>();

function read(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'light' || v === 'system' ? v : 'dark';
  } catch {
    return 'dark';
  }
}

let pref: ThemePref = read();

/** Pasang tema ke <html> dan warna bilah browser/status bar. Logika yang sama ada di index.html. */
function apply() {
  const dark = pref === 'system' ? media.matches : pref === 'dark';
  const el = document.documentElement;
  el.dataset.theme = dark ? 'dark' : 'light';
  el.style.colorScheme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#05060f' : '#eef0fa');
}

media.addEventListener('change', () => {
  if (pref === 'system') apply();
});

export function setThemePref(p: ThemePref) {
  pref = p;
  try {
    localStorage.setItem(KEY, p);
  } catch {
    /* mode privat: tetap berlaku untuk sesi ini */
  }
  apply();
  listeners.forEach((l) => l());
}

export function useThemePref(): ThemePref {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pref
  );
}

export const THEME_LABEL: Record<ThemePref, string> = { dark: 'Gelap', light: 'Terang', system: 'Ikuti sistem' };

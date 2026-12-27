'use client';

import { useCallback, useSyncExternalStore } from 'react';

const KEY = 'admin.theme';
const EVENT = 'admin-theme-change';

function read() {
  try {
    return localStorage.getItem(KEY) || 'dark';
  } catch {
    return 'dark';
  }
}

export function resolveTheme(pref) {
  if (pref === 'system') {
    return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  }
  return pref;
}

export function applyTheme(pref = read()) {
  document.documentElement.setAttribute('data-admin-theme', resolveTheme(pref));
}

function subscribe(cb) {
  window.addEventListener(EVENT, cb);
  window.addEventListener('storage', cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener('storage', cb);
  };
}

/** Admin theme preference: 'dark' | 'light' | 'system' */
export function useAdminTheme() {
  const theme = useSyncExternalStore(subscribe, read, () => 'dark');
  const setTheme = useCallback((next) => {
    try {
      localStorage.setItem(KEY, next);
    } catch {}
    applyTheme(next);
    window.dispatchEvent(new Event(EVENT));
  }, []);
  return [theme, setTheme];
}

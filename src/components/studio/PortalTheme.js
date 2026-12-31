'use client';

import { useEffect } from 'react';
import { ToastProvider } from '@/components/admin/ToastContext';

/** The admin look, following the device's light or dark setting. Removed again when leaving. */
export default function PortalTheme({ fontClass, children }) {
  useEffect(() => {
    const root = document.documentElement;
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => root.setAttribute('data-admin-theme', dark.matches ? 'dark' : 'light');
    root.classList.add(fontClass);
    apply();
    dark.addEventListener('change', apply);
    return () => {
      dark.removeEventListener('change', apply);
      root.classList.remove(fontClass);
      root.removeAttribute('data-admin-theme');
    };
  }, [fontClass]);
  return <ToastProvider>{children}</ToastProvider>;
}

'use client';

import { useEffect } from 'react';

export default function AppViewTracker({ slug, source = 'store_detail' }) {
  useEffect(() => {
    if (!slug) return;
    const qs = source ? `?source=${encodeURIComponent(source)}` : '';
    const url = `/api/apps/${encodeURIComponent(slug)}/view${qs}`;
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(url);
    } else {
      fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
    }
  }, [slug, source]);

  return null;
}

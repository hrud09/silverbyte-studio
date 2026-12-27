'use client';

import { useEffect } from 'react';

export default function AppViewTracker({ slug }) {
  useEffect(() => {
    if (!slug) return;
    const url = `/api/apps/${encodeURIComponent(slug)}/view`;
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      navigator.sendBeacon(url);
    } else {
      fetch(url, { method: 'POST', keepalive: true }).catch(() => {});
    }
  }, [slug]);

  return null;
}

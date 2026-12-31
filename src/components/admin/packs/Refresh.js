'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Reload while the Mac works on a decision. Slows down, then stops, so an open tab does not keep the database awake. */
export default function Refresh() {
  const router = useRouter();
  useEffect(() => {
    let timer;
    let tries = 0;
    const next = () => {
      tries += 1;
      if (tries > 30) return;
      timer = setTimeout(() => {
        if (!document.hidden) router.refresh();
        next();
      }, tries < 12 ? 5000 : 30000);
    };
    next();
    return () => clearTimeout(timer);
  }, [router]);
  return null;
}

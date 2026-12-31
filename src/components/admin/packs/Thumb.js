'use client';

import { useState } from 'react';
import styles from './packs.module.css';

/** A private image that may not have reached storage yet. */
export default function Thumb({ src, alt = '' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) return <span className={styles.thumbEmpty}>{failed ? 'Could not load' : 'Not online yet'}</span>;
  // eslint-disable-next-line @next/next/no-img-element -- private link that expires, so it must not be cached or optimized
  return <img src={src} alt={alt} loading="lazy" onError={() => setFailed(true)} />;
}

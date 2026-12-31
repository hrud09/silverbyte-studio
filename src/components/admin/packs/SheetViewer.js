'use client';

import { useState } from 'react';
import styles from './packs.module.css';

const tag = (rev) => `r${String(rev).padStart(2, '0')}`;

function Art({ revision, count, sheetId, className }) {
  const [failed, setFailed] = useState(false);
  if (!revision.url || failed) {
    return (
      <div className={className}>
        <p>{failed ? 'This preview could not be loaded. Refresh the page to try again.' : `The preview of ${tag(revision.rev)} is not online yet.`}</p>
      </div>
    );
  }
  return (
    // Focusable so the keyboard can scroll it at actual size.
    <div className={className} tabIndex={0} role="group" aria-label={`${sheetId} ${tag(revision.rev)}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- private link that expires, so it must not be cached or optimized */}
      <img src={revision.url} alt={`${sheetId} ${tag(revision.rev)}, ${revision.have} of ${count} files`} onError={() => setFailed(true)} />
    </div>
  );
}

/** Previews made by Tools/pack.py already show the art on dark and light, so there is no background switch. */
export default function SheetViewer({ sheetId, count, revisions }) {
  const [rev, setRev] = useState(revisions[0].rev);
  const [compare, setCompare] = useState(false);
  const [full, setFull] = useState(false);
  const now = revisions.find((r) => r.rev === rev) || revisions[0];
  const other = revisions.find((r) => r.rev < now.rev) || revisions.find((r) => r.rev !== now.rev);
  const shown = compare && other ? [now, other] : [now];

  return (
    <section className={styles.panel} aria-label="Artwork">
      <div className={styles.viewerTools}>
        <div className={styles.group} role="group" aria-label="Version">
          {revisions.map((r) => (
            <button key={r.rev} type="button" className={styles.chip} aria-pressed={r.rev === now.rev} onClick={() => setRev(r.rev)}>
              {tag(r.rev)} <b>{r.have} of {count}</b>
            </button>
          ))}
        </div>
        <div className={styles.group}>
          {other && (
            <button type="button" className={styles.chip} aria-pressed={compare} onClick={() => setCompare(!compare)}>
              Compare with {tag(other.rev)}
            </button>
          )}
          <button type="button" className={styles.chip} aria-pressed={full} onClick={() => setFull(!full)}>
            Actual size
          </button>
        </div>
      </div>
      <div className={`${styles.stage} ${shown.length > 1 ? styles.two : ''}`}>
        {shown.map((r) => (
          <Art key={r.url || r.rev} revision={r} count={count} sheetId={sheetId} className={`${styles.frame} ${full ? styles.full : ''}`} />
        ))}
      </div>
    </section>
  );
}

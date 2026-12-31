'use client';

import { useState } from 'react';
import SheetRow from './SheetRow';
import styles from './packs.module.css';

/** Every sheet in a pack, with search and the five "who acts next" groups. */
export default function SheetBrowser({ sheets, groups, initialGroup = '' }) {
  const [term, setTerm] = useState('');
  const [group, setGroup] = useState(initialGroup);
  const q = term.trim().toLowerCase();
  const shown = sheets.filter(
    (s) => (!group || s.group === group) && `${s.sheetId} ${s.title} ${s.detail}`.toLowerCase().includes(q)
  );
  const chip = (key, label, n) => (
    <button key={key} type="button" className={styles.chip} aria-pressed={group === key} onClick={() => setGroup(key)}>
      {label} <b>{n}</b>
    </button>
  );

  return (
    <>
      <div className={styles.tools}>
        <input
          type="search"
          className={`input ${styles.search}`}
          placeholder="Search by sheet or name"
          aria-label="Search sheets"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
        <div className={styles.chips} role="group" aria-label="Filter sheets">
          {chip('', 'All', sheets.length)}
          {Object.entries(groups).map(([key, { label }]) => chip(key, label, sheets.filter((s) => s.group === key).length))}
        </div>
      </div>
      <section className={styles.panel} aria-label="Sheets">
        <h2 aria-live="polite">
          {shown.length} {shown.length === 1 ? 'sheet' : 'sheets'}
        </h2>
        {shown.map((s) => (
          <SheetRow key={s.sheetId} sheet={s} sub={`${s.count} ${s.count === 1 ? 'sprite' : 'sprites'}`} />
        ))}
        {!shown.length && <p className={styles.empty}>No sheets match. Try another search or filter.</p>}
      </section>
    </>
  );
}

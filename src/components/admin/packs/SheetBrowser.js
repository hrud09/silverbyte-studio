'use client';

import { useState } from 'react';
import AssignForm from './AssignForm';
import SheetRow from './SheetRow';
import styles from './packs.module.css';

/** Every sheet in a pack, with search and the five "who acts next" groups. */
export default function SheetBrowser({ sheets, groups, initialGroup = '', artists = [], today }) {
  const [term, setTerm] = useState('');
  const [group, setGroup] = useState(initialGroup);
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState([]);
  const q = term.trim().toLowerCase();
  const shown = sheets.filter(
    (s) => (!picking || s.assignable) && (!group || s.group === group) && `${s.sheetId} ${s.title} ${s.detail}`.toLowerCase().includes(q)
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
        <button type="button" className="btn btn-secondary btn-sm" aria-pressed={picking} onClick={() => { setPicking(!picking); setPicked([]); }}>
          {picking ? 'Stop selecting' : 'Assign several'}
        </button>
      </div>
      {picking && (
        <section className={`${styles.panel} ${styles.pad}`}>
          <h2>{picked.length ? `Assign ${picked.length} ${picked.length === 1 ? 'sheet' : 'sheets'}` : 'Choose sheets below'}</h2>
          {picked.length ? (
            <AssignForm packId={sheets[0].packId} sheetIds={picked} artists={artists} today={today} onDone={() => { setPicking(false); setPicked([]); }} />
          ) : (
            <p className={styles.note}>Only unassigned sheets with a ready brief are listed.</p>
          )}
        </section>
      )}
      <section className={styles.panel} aria-label="Sheets">
        <h2 aria-live="polite">
          {shown.length} {shown.length === 1 ? 'sheet' : 'sheets'}
        </h2>
        {shown.map((s) => {
          const row = <SheetRow key={s.sheetId} sheet={s} sub={`${s.count} ${s.count === 1 ? 'sprite' : 'sprites'}`} />;
          if (!picking) return row;
          return (
            <div key={s.sheetId} className={styles.pick}>
              <input
                type="checkbox"
                aria-label={`Select ${s.sheetId}`}
                checked={picked.includes(s.sheetId)}
                onChange={(e) => setPicked(e.target.checked ? [...picked, s.sheetId] : picked.filter((id) => id !== s.sheetId))}
              />
              {row}
            </div>
          );
        })}
        {!shown.length && <p className={styles.empty}>No sheets match. Try another search or filter.</p>}
      </section>
    </>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAction } from './useAction';
import styles from './packs.module.css';

// Labels match Pack_Brief.md in the pack template.
const QUESTIONS = [
  ['Buyer and problem solved', 'Who is it for, and what does it save them?'],
  ['Game genres and screens covered', ''],
  ['What makes it different (at least two)', ''],
  ['Sprite count by type', '40 icons, 12 buttons, 6 panels'],
  ['Price and evidence', ''],
  ['Not included', ''],
];

export default function NewPackForm({ packs }) {
  const [run, busy] = useAction();
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [edition, setEdition] = useState('Free');
  const [source, setSource] = useState('');
  const [sheets, setSheets] = useState(false);
  const [brief, setBrief] = useState({});
  const from = packs.find((p) => p.id === source);

  async function submit(e) {
    e.preventDefault();
    const made = await run('newPack', { title, source, sheets, brief: { ...brief, Edition: edition } }, 'Sent to your Mac');
    if (made) router.push(`/admin/packs/${made.id}`);
  }
  return (
    <form className={styles.stack} onSubmit={submit}>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Pack</h2>
        <div className={styles.pair}>
          <label className={styles.field}>Name<input className="input" required maxLength={100} placeholder="Harbor Town GUI Free" value={title} onChange={(e) => setTitle(e.target.value)} /><small>At least two words. The folder uses the same name.</small></label>
          <label className={styles.field}>Edition
            <select className="select" value={edition} onChange={(e) => setEdition(e.target.value)}><option>Free</option><option>Paid</option><option>Expansion</option></select>
          </label>
        </div>
        <label className={styles.field}>Start from
          <select className="select" value={source} onChange={(e) => { setSource(e.target.value); setSheets(false); }}>
            <option value="">A blank pack</option>
            {packs.map((p) => <option key={p.id} value={p.id}>{p.title}{p.hasStyle ? '' : ' (no prompt style to copy)'}</option>)}
          </select>
        </label>
        {from && (
          <>
            {from.hasStyle && <p className={styles.note}>The prompt style is copied. The new pack still needs its own style test approval.</p>}
            <label className={styles.check}>
              <input type="checkbox" checked={sheets} disabled={!from.planned} onChange={(e) => setSheets(e.target.checked)} />
              <span>{from.planned ? `Also copy its ${from.planned} planned sheets, without art or references` : 'This pack has no sheet plan to copy'}</span>
            </label>
          </>
        )}
      </section>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Brief</h2>
        <p className={styles.note}>Fill in what you know. You can finish it before approving.</p>
        {QUESTIONS.map(([label, hint]) => (
          <label key={label} className={styles.field}>{label}<textarea className="textarea" rows={2} maxLength={2000} placeholder={hint} value={brief[label] || ''} onChange={(e) => setBrief({ ...brief, [label]: e.target.value })} /></label>
        ))}
      </section>
      <div><button type="submit" className="btn btn-primary" disabled={busy}>Create pack</button></div>
    </form>
  );
}

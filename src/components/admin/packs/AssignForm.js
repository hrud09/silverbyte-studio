'use client';

import { useState } from 'react';
import Link from 'next/link';
import { money } from '@/lib/taskRules';
import { useAction } from './useAction';
import styles from './packs.module.css';

const STATE = { AVAILABLE: '', BUSY: ', busy', AWAY: ', away' };

/** Offer one or more sheets to a freelancer. */
export default function AssignForm({ packId, sheetIds, artists, today, prompt, onDone }) {
  const [run, busy] = useAction();
  const [artistId, setArtistId] = useState('');
  const [fee, setFee] = useState('');
  const [due, setDue] = useState('');
  const [brief, setBrief] = useState(prompt || '');
  const n = sheetIds.length;

  if (!artists.length) {
    return (
      <p className={styles.note}>
        No approved freelancers yet. <Link href="/admin/packs/artists" className={styles.link}>Invite one</Link>
      </p>
    );
  }
  async function submit(e) {
    e.preventDefault();
    const who = artists.find((a) => a.id === artistId)?.name;
    const ok = await run('assign', { packId, sheetIds, artistId, fee: Number(fee), due, prompt: brief === prompt ? '' : brief }, `Offered to ${who}`);
    if (ok) onDone?.();
  }
  return (
    <form className={styles.form} onSubmit={submit}>
      <label className={styles.field}>
        Freelancer
        <select
          className="select"
          required
          value={artistId}
          onChange={(e) => {
            const picked = artists.find((a) => a.id === e.target.value);
            setArtistId(e.target.value);
            if (picked?.defaultFee && !fee) setFee(String(picked.defaultFee));
          }}
        >
          <option value="">Choose</option>
          {artists.map((a) => (
            <option key={a.id} value={a.id}>{`${a.name} (${a.open} open${STATE[a.availability]})`}</option>
          ))}
        </select>
      </label>
      <div className={styles.pair}>
        <label className={styles.field}>
          {n > 1 ? 'Fee per sheet (BDT)' : 'Fee (BDT)'}
          <input className="input" type="number" inputMode="numeric" min="0" max="1000000" step="1" required value={fee} onChange={(e) => setFee(e.target.value)} />
        </label>
        <label className={styles.field}>
          Deadline (optional)
          <input className="input" type="date" min={today} value={due} onChange={(e) => setDue(e.target.value)} />
        </label>
      </div>
      {prompt && (
        <details>
          <summary className={styles.link}>Read or edit the brief</summary>
          <textarea className={`textarea ${styles.brief}`} aria-label="Brief" value={brief} onChange={(e) => setBrief(e.target.value)} />
        </details>
      )}
      {n > 1 && fee && <p className={styles.note}>{n} sheets, {money(n * Number(fee))} in total</p>}
      <button type="submit" className="btn btn-primary" disabled={busy}>{n > 1 ? `Offer ${n} sheets` : 'Offer this sheet'}</button>
    </form>
  );
}

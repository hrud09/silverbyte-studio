'use client';

import { useState } from 'react';
import { money } from '@/lib/taskRules';
import { useAction } from './useAction';
import styles from './packs.module.css';

/** Record a payment the owner already made elsewhere. This does not move money. */
export default function PayForm({ artist, tasks, today }) {
  const [run, busy] = useAction();
  const [off, setOff] = useState([]);
  const [method, setMethod] = useState(artist.payoutMethod);
  const [reference, setReference] = useState('');
  const [paidOn, setPaidOn] = useState(today);
  const chosen = tasks.filter((t) => !off.includes(t.id));
  const total = chosen.reduce((sum, t) => sum + t.fee, 0);
  return (
    <section className={`${styles.panel} ${styles.pad}`}>
      <h2>{artist.name}: {money(tasks.reduce((s, t) => s + t.fee, 0))} to pay</h2>
      <p className={styles.note}>{artist.payoutMethod ? `Prefers ${artist.payoutMethod}${artist.payoutName ? `, account name ${artist.payoutName}` : ''}` : 'No payment method added yet'}</p>
      <form
        className={styles.form}
        onSubmit={(e) => {
          e.preventDefault();
          run('pay', { artistId: artist.id, taskIds: chosen.map((t) => t.id), method, reference, paidOn }, `${money(total)} recorded`);
        }}
      >
        {tasks.map((t) => (
          <label key={t.id} className={styles.check}>
            <input type="checkbox" checked={!off.includes(t.id)} onChange={(e) => setOff(e.target.checked ? off.filter((id) => id !== t.id) : [...off, t.id])} />
            <span>{t.sheetId} {t.title}, {t.pack}: {money(t.fee)}</span>
          </label>
        ))}
        <div className={styles.pair}>
          <label className={styles.field}>Paid by<input className="input" required maxLength={60} placeholder="bKash, bank" value={method} onChange={(e) => setMethod(e.target.value)} /></label>
          <label className={styles.field}>Paid on<input className="input" type="date" required max={today} value={paidOn} onChange={(e) => setPaidOn(e.target.value)} /></label>
        </div>
        <label className={styles.field}>Transaction reference (optional)<input className="input" maxLength={120} value={reference} onChange={(e) => setReference(e.target.value)} /></label>
        <p className={styles.note}>Pay outside this site first. This only records it and tells {artist.name}.</p>
        <div><button type="submit" className="btn btn-primary" disabled={busy || !chosen.length}>Record {money(total)}</button></div>
      </form>
    </section>
  );
}

export function ResolveProblem({ paymentId }) {
  const [run, busy] = useAction();
  return <button type="button" className={styles.link} disabled={busy} onClick={() => run('resolveProblem', { paymentId }, 'Marked as solved')}>Mark as solved</button>;
}

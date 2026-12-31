'use client';

import { DECISION, macNote } from './decisions';
import Refresh from './Refresh';
import { useAction } from './useAction';
import styles from './packs.module.css';

/** Requests about the whole pack, and about sheets that are not on the Mac yet. */
export default function PackDecisions({ decisions, macOnline }) {
  const [run, busy] = useAction();
  if (!decisions.length) return null;
  return (
    <div className={styles.stack} aria-live="polite">
      {decisions.some((d) => d.state !== 'FAILED') && <Refresh />}
      {decisions.map((d) => {
        const name = `${DECISION[d.type]}${d.sheetId ? `, ${d.sheetId}` : ''}`;
        if (d.state === 'FAILED') {
          return (
            <div key={d.id} className={styles.alert} role="alert">
              <strong>{name}: this did not work</strong>
              <pre className={styles.pre}>{d.result}</pre>
              {d.type !== 'new_pack' && <div><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run('dismissDecision', { id: d.id })}>Dismiss</button></div>}
            </div>
          );
        }
        return (
          <section key={d.id} className={`${styles.panel} ${styles.pad}`}>
            <h2>{name}: {d.state === 'RUNNING' ? 'your Mac is working on it' : 'waiting for your Mac'}</h2>
            <p className={styles.note}>{macNote(d.state, macOnline)}</p>
            {d.state === 'PENDING' && d.type !== 'new_pack' && (
              <div><button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run('cancelDecision', { id: d.id }, 'Cancelled')}>Cancel</button></div>
            )}
          </section>
        );
      })}
    </div>
  );
}

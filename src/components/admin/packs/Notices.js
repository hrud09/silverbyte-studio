'use client';

import Link from 'next/link';
import { useAction } from './useAction';
import When from './When';
import styles from './packs.module.css';

const title = (text) => text.split('\n')[0].replace(/:$/, '');

export default function Notices({ api, notices }) {
  const [run, busy] = useAction(api);
  return (
    <section className={styles.panel}>
      <div className={styles.titleRow}>
        <h2>New ({notices.length})</h2>
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run('readNotices')}>Clear</button>
      </div>
      <ul className={styles.log}>
        {notices.map((n) => (
          <li key={n.id}>
            {n.link ? <Link href={n.link} className={styles.link}>{title(n.text)}</Link> : title(n.text)} <When at={n.at} />
          </li>
        ))}
      </ul>
    </section>
  );
}

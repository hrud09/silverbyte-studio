'use client';

import Link from 'next/link';
import { useAction } from './useAction';
import styles from './packs.module.css';

export default function StoreDraft({ packId, entry, linked }) {
  const [run, busy] = useAction();
  if (entry) {
    return (
      <p className={styles.note}>
        In your Assets Store as <Link href="/admin/assets" className={styles.link}>{entry.title}</Link> ({entry.status === 'DRAFT' ? 'draft' : 'published'}{linked ? '' : ', matched by itch.io page'})
      </p>
    );
  }
  return (
    <div>
      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run('storeDraft', { packId }, 'Draft created. Nothing is public until you publish it')}>
        Create store draft
      </button>
    </div>
  );
}

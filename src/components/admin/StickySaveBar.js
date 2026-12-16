'use client';

import { RotateCcw, Save } from 'lucide-react';
import styles from './StickySaveBar.module.css';

export default function StickySaveBar({ changeCount, saving, onDiscard, onSave }) {
  if (!changeCount) return null;
  return (
    <div className={styles.bar} role="region" aria-label="Unsaved changes">
      <span className={styles.message}>
        <span className={styles.dot} aria-hidden="true" />
        {changeCount} unsaved {changeCount === 1 ? 'change' : 'changes'}
      </span>
      <div className={styles.actions}>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onDiscard} disabled={saving}>
          <RotateCcw size={14} /> Discard
        </button>
        <button type="button" className="btn btn-primary btn-sm" onClick={onSave} disabled={saving}>
          <Save size={14} /> {saving ? 'Publishing…' : 'Publish changes'}
        </button>
      </div>
    </div>
  );
}

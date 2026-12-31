'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/admin/ToastContext';
import CopyButton from './CopyButton';
import { RefList } from './VersionHistory';
import { sendParts } from './sendParts';
import { tag } from './decisions';
import { useAction } from './useAction';
import styles from './packs.module.css';

/** Prompt, references and upload for the owner's own generation in ChatGPT. */
export default function MakeSheet({ packId, sheetId, rev, prompt, refs, style, canUpload }) {
  const [run, busy] = useAction();
  const [fix, setFix] = useState('');
  const [file, setFile] = useState(null);
  const [progress, setProgress] = useState(null);
  const router = useRouter();
  const { toast } = useToast();
  const next = tag(rev + 1);

  const prepare = (e) => {
    e.preventDefault();
    run('prepare', { packId, sheetId, fix }, 'Sent to your Mac');
  };
  async function upload(e) {
    e.preventDefault();
    setProgress(0);
    try {
      await sendParts(`/api/admin/packs/upload?pack=${encodeURIComponent(packId)}&sheet=${sheetId}`, file, setProgress);
      toast.success('Sent to your Mac');
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    }
    setProgress(null);
  }
  const form = (
    <form className={styles.form} onSubmit={prepare}>
      {rev > 0 && (
        <label className={styles.field}>
          What to fix from {tag(rev)}
          <textarea className="textarea" rows={3} maxLength={2000} value={fix} onChange={(e) => setFix(e.target.value)} />
        </label>
      )}
      <div><button type="submit" className={`btn ${prompt ? 'btn-secondary btn-sm' : 'btn-primary'}`} disabled={busy}>{prompt ? 'Rebuild from the plan' : `Prepare the ${next} prompt`}</button></div>
    </form>
  );
  return (
    <section className={`${styles.panel} ${styles.pad}`}>
      <h2>Make {next}</h2>
      {prompt ? (
        <>
          <p className={styles.note}>1. Copy the prompt and attach the references in order.</p>
          <div><CopyButton text={prompt} primary /></div>
          {refs.length > 0 ? <RefList refs={refs} /> : <p className={styles.note}>This prompt has no references.</p>}
          {canUpload ? (
            <form className={styles.form} onSubmit={upload}>
              <label className={styles.field}>
                2. Upload the PNG exactly as you downloaded it
                <input type="file" accept="image/png" required className={styles.file} onChange={(e) => setFile(e.target.files[0] || null)} />
              </label>
              <button type="submit" className="btn btn-primary" disabled={!file || progress !== null}>
                {progress !== null ? `Uploading, ${progress}%` : style ? 'Send for review' : 'Send and cut'}
              </button>
            </form>
          ) : (
            <p className={styles.note}>2. Save the PNG on your Mac. Uploading here needs private storage, which is not set up.</p>
          )}
          <details>
            <summary className={styles.link}>Change the prompt</summary>
            <div style={{ marginTop: 10 }}>{form}</div>
          </details>
        </>
      ) : (
        <>
          <p className={styles.note}>Your Mac writes the prompt from this sheet&apos;s plan and the pack&apos;s style.</p>
          {form}
        </>
      )}
    </section>
  );
}

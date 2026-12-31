'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/admin/ToastContext';
import { useAction } from '@/components/admin/packs/useAction';
import ui from '@/components/admin/packs/packs.module.css';
import styles from './portal.module.css';

const API = '/api/studio/actions';
const PART = 3_000_000; // keep in step with src/app/api/studio/upload/route.js

export function CopyBrief({ text }) {
  const { toast } = useToast();
  return <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success('Brief copied'), () => toast.error('Select the text and copy it'))}>Copy brief</button>;
}

export function OfferAnswer({ taskId }) {
  const [run, busy] = useAction(API);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');
  if (declining) {
    return (
      <form className={ui.form} onSubmit={(e) => { e.preventDefault(); run('answer', { taskId, accept: false, reason }, 'Declined'); }}>
        <label className={ui.field}>Reason (optional)<textarea className="textarea" rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <div className={ui.group}>
          <button type="submit" className="btn btn-primary" disabled={busy}>Decline</button>
          <button type="button" className="btn btn-secondary" onClick={() => setDeclining(false)}>Back</button>
        </div>
      </form>
    );
  }
  return (
    <div className={ui.group}>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run('answer', { taskId, accept: true }, 'Task accepted')}>Accept task</button>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDeclining(true)}>Decline</button>
    </div>
  );
}

export function AskExtension({ taskId, due }) {
  const [run, busy] = useAction(API);
  const [day, setDay] = useState('');
  const [reason, setReason] = useState('');
  return (
    <details className={`${ui.panel} ${ui.fold}`}>
      <summary>Ask for more time</summary>
      <form className={ui.form} style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); run('extension', { taskId, day, reason }, 'Request sent'); }}>
        <label className={ui.field}>New date<input className="input" type="date" required min={due} value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <label className={ui.field}>Reason<textarea className="textarea" rows={3} required maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <div><button type="submit" className="btn btn-secondary" disabled={busy}>Send request</button></div>
      </form>
    </details>
  );
}

export function UploadArt({ taskId }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [progress, setProgress] = useState(null);
  const router = useRouter();
  const { toast } = useToast();

  function choose(e) {
    const next = e.target.files[0] || null;
    if (preview) URL.revokeObjectURL(preview);
    setFile(next);
    setPreview(next ? URL.createObjectURL(next) : '');
  }
  async function submit(e) {
    e.preventDefault();
    const parts = Math.ceil(file.size / PART);
    const upload = crypto.randomUUID();
    try {
      if (file.size > 20_000_000) throw new Error('Use a PNG under 20 MB');
      for (let part = 0; part < parts; part += 1) {
        setProgress(Math.round((part / parts) * 100));
        const res = await fetch(`/api/studio/upload?task=${taskId}&upload=${upload}&part=${part}&parts=${parts}`, { method: 'POST', body: file.slice(part * PART, (part + 1) * PART) });
        const json = await res.json().catch(() => null);
        if (!json?.success) throw new Error(json?.error || 'The upload failed. Try again');
      }
      toast.success('Submitted for review');
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    }
    setProgress(null);
  }
  return (
    <section className={`${ui.panel} ${ui.pad}`}>
      <h2>Submit your art</h2>
      <p className={ui.note}>Send the full-size PNG exactly as you downloaded it. Do not crop or resize it.</p>
      <form className={ui.form} onSubmit={submit}>
        <input type="file" accept="image/png" required className={styles.file} aria-label="PNG file" onChange={choose} />
        {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen file */}
        {preview && <img src={preview} alt="The file you chose" className={styles.preview} />}
        <button type="submit" className="btn btn-primary" disabled={!file || progress !== null}>{progress === null ? 'Submit for review' : `Uploading, ${progress}%`}</button>
      </form>
    </section>
  );
}

'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/admin/ToastContext';
import Thumb from './Thumb';
import { sendParts } from './sendParts';
import styles from './packs.module.css';

const nameOf = (id) => id.split('/').pop();

/** Choose the images a prompt attaches, in order, from any pack's sheets and references. */
export default function RefPicker({ packId, packs, value, onChange, canUpload }) {
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState(packId);
  const [term, setTerm] = useState('');
  const [progress, setProgress] = useState(null);
  const router = useRouter();
  const { toast } = useToast();
  const images = packs.flatMap((p) => p.library.map((l) => ({ id: `${p.id}/${l.name}`, name: l.name, view: l.view, pack: p.id })));
  const viewOf = (id) => images.find((i) => i.id === id)?.view;
  const shown = images.filter((i) => i.pack === from && i.name.toLowerCase().includes(term.trim().toLowerCase()));

  function move(at, by) {
    const next = [...value];
    [next[at], next[at + by]] = [next[at + by], next[at]];
    onChange(next);
  }
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setProgress(0);
    try {
      await sendParts(`/api/admin/packs/upload?pack=${encodeURIComponent(packId)}&name=${encodeURIComponent(file.name)}`, file, setProgress);
      toast.success('Sent to your Mac. It appears in the list after your Mac files it');
      router.refresh();
    } catch (error) {
      toast.error(error.message);
    }
    setProgress(null);
  }
  return (
    <fieldset className={styles.fieldset}>
      <legend>Reference images</legend>
      {value.length ? (
        <ol className={styles.refRows}>
          {value.map((id, i) => (
            <li key={id}>
              <Thumb src={viewOf(id)} />
              <span>{i + 1}. {nameOf(id)}</span>
              <span className={styles.group}>
                <button type="button" className="btn btn-secondary btn-sm" disabled={!i} aria-label={`Move ${nameOf(id)} up`} onClick={() => move(i, -1)}>Up</button>
                <button type="button" className="btn btn-secondary btn-sm" aria-label={`Remove ${nameOf(id)}`} onClick={() => onChange(value.filter((v) => v !== id))}>Remove</button>
              </span>
            </li>
          ))}
        </ol>
      ) : <p className={styles.note}>None chosen. Every sheet except S00 needs at least one, normally the approved style test.</p>}
      <div className={styles.group}>
        <button type="button" className="btn btn-secondary btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close the list' : 'Choose images'}</button>
        {canUpload && (
          <label className="btn btn-secondary btn-sm">
            {progress === null ? 'Upload a new one' : `Uploading, ${progress}%`}
            <input type="file" accept="image/png,image/jpeg,image/webp" className={styles.hidden} disabled={progress !== null} onChange={upload} />
          </label>
        )}
      </div>
      {open && (
        <>
          <div className={styles.pair}>
            <label className={styles.field}>Pack
              <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>
                {packs.map((p) => <option key={p.id} value={p.id}>{p.title} ({p.library.length})</option>)}
              </select>
            </label>
            <label className={styles.field}>Find<input className="input" type="search" value={term} onChange={(e) => setTerm(e.target.value)} /></label>
          </div>
          {shown.length ? (
            <ul className={`${styles.thumbs} ${styles.scroll}`}>
              {shown.map((i) => (
                <li key={i.id}>
                  <button
                    type="button" aria-pressed={value.includes(i.id)} disabled={!value.includes(i.id) && value.length >= 10}
                    onClick={() => onChange(value.includes(i.id) ? value.filter((v) => v !== i.id) : [...value, i.id])}
                  >
                    <Thumb src={i.view} /><span>{i.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : <p className={styles.note}>No images here yet.</p>}
        </>
      )}
    </fieldset>
  );
}

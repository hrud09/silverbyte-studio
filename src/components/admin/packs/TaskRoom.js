'use client';

import { useState } from 'react';
import { useAction } from './useAction';
import When from './When';
import styles from './packs.module.css';

function Upload({ upload, src, pins, active, onPick, draft }) {
  const [failed, setFailed] = useState(false);
  const place = (e) => {
    if (!onPick) return;
    const box = e.currentTarget.getBoundingClientRect();
    const at = (v) => Math.min(1, Math.max(0, v));
    // Enter or Space on the image gives no pointer position, so use the middle.
    const byKey = e.detail === 0;
    onPick({ submissionId: upload.id, x: byKey ? 0.5 : at((e.clientX - box.left) / box.width), y: byKey ? 0.5 : at((e.clientY - box.top) / box.height) });
  };
  if (failed) return <div className={styles.frame}><p>This upload could not be loaded. Refresh the page to try again.</p></div>;
  return (
    <div className={styles.frame}>
      <button type="button" className={styles.art} onClick={place} disabled={!onPick} aria-label={onPick ? `Upload ${upload.number}. Click a spot to comment on it` : `Upload ${upload.number}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- private link that expires, so it must not be cached or optimized */}
        <img src={src} alt={`Upload ${upload.number}`} onError={() => setFailed(true)} />
        {pins.map((p) => (
          <span key={p.id} className={`${styles.pin} ${active === p.id ? styles.pinOn : ''}`} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }}>{p.pin}</span>
        ))}
        {draft?.submissionId === upload.id && <span className={`${styles.pin} ${styles.pinOn}`} style={{ left: `${draft.x * 100}%`, top: `${draft.y * 100}%` }}>+</span>}
      </button>
    </div>
  );
}

/** Uploads with pinned comments, and the conversation. Used by the owner and the freelancer. */
export default function TaskRoom({ taskId, uploads, messages, me, others, api, fileUrl, canWrite = true }) {
  const [run, busy] = useAction(api);
  const [picked, setPicked] = useState(null); // null follows the newest upload
  const [compare, setCompare] = useState(false);
  const [text, setText] = useState('');
  const [draft, setDraft] = useState(null);
  const [active, setActive] = useState(null);
  const now = uploads.find((u) => u.id === picked) || uploads[0];
  const other = now && (uploads.find((u) => u.number < now.number) || uploads.find((u) => u.id !== now.id));
  const pinned = messages.filter((m) => m.submissionId).map((m, i) => ({ ...m, pin: i + 1 }));
  const numbers = new Map(pinned.map((m) => [m.id, m.pin]));

  async function send(e) {
    e.preventDefault();
    if (await run('message', { taskId, text, ...draft })) {
      setText('');
      setDraft(null);
    }
  }
  return (
    <>
      {now && (
        <section className={styles.panel} aria-label="Uploads">
          <div className={styles.viewerTools}>
            <div className={styles.group} role="group" aria-label="Upload">
              {uploads.map((u) => (
                <button key={u.id} type="button" className={styles.chip} aria-pressed={u.id === now.id} onClick={() => setPicked(u.id)}>Upload {u.number}</button>
              ))}
            </div>
            {other && (
              <button type="button" className={styles.chip} aria-pressed={compare} onClick={() => setCompare(!compare)}>Compare with upload {other.number}</button>
            )}
          </div>
          <div className={`${styles.stage} ${compare && other ? styles.two : ''}`}>
            {(compare && other ? [now, other] : [now]).map((u) => (
              <Upload key={u.id} upload={u} src={`${fileUrl}${u.id}`} pins={pinned.filter((p) => p.submissionId === u.id)} active={active} draft={draft} onPick={canWrite ? setDraft : null} />
            ))}
          </div>
          <p className={styles.foot}>{now.check}{canWrite ? '. Click the art to comment on a spot.' : ''}</p>
        </section>
      )}
      <section className={styles.panel} aria-label="Messages">
        <h2>Messages</h2>
        {messages.length === 0 && <p className={styles.empty}>No messages yet.</p>}
        <ul className={styles.log}>
          {messages.map((m) => (
            <li key={m.id}>
              <strong>{m.sender === me ? 'You' : others}</strong> <When at={m.createdAt} />
              {numbers.has(m.id) && (
                <button type="button" className={styles.link} onClick={() => { setPicked(m.submissionId); setActive(m.id); }}>
                  Pin {numbers.get(m.id)} on upload {uploads.find((u) => u.id === m.submissionId)?.number}
                </button>
              )}
              <p className={styles.said}>{m.text}</p>
            </li>
          ))}
        </ul>
        {canWrite && (
          <form className={`${styles.form} ${styles.foot}`} onSubmit={send}>
            {draft && (
              <p className={styles.note}>
                Commenting on a spot on upload {uploads.find((u) => u.id === draft.submissionId)?.number}.{' '}
                <button type="button" className={styles.link} onClick={() => setDraft(null)}>Remove the pin</button>
              </p>
            )}
            <textarea className="textarea" rows={3} required maxLength={4000} aria-label="Message" placeholder="Write a message" value={text} onChange={(e) => setText(e.target.value)} />
            <div><button type="submit" className="btn btn-secondary" disabled={busy}>Send</button></div>
          </form>
        )}
      </section>
    </>
  );
}

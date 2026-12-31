'use client';

import { useState } from 'react';
import CopyButton from './CopyButton';
import { useAction } from './useAction';
import styles from './packs.module.css';

const BULLET = /^(- \*\*(.+?):\*\*)[ \t]*(.*)$/;
const LABEL = /^(([A-Z][\w ]{2,40}):)[ \t]*(.*)$/;

// Approvals are recorded by their own buttons.
const HIDDEN = /^(Status|Approved S00)/;

/** Find "- **Label:** answer" lines, and "Label: answer" lines inside the prompt style block, so they can be edited as a form. */
function readFields(text) {
  let inBlock = false;
  return text.split('\n').flatMap((line, at) => {
    if (line.includes('PROMPT STYLE START')) inBlock = true;
    if (line.includes('PROMPT STYLE END')) inBlock = false;
    const m = (inBlock ? LABEL : BULLET).exec(line);
    return m && !HIDDEN.test(m[2]) ? [{ at, head: m[1], label: m[2], value: m[3], block: inBlock }] : [];
  });
}

function Editor({ packId, doc, onDone }) {
  const [run, busy] = useAction();
  const [text, setText] = useState(doc.text);
  const fields = readFields(text);
  const [form, setForm] = useState(fields.length >= 3);

  function setField(at, head, value) {
    const lines = text.split('\n');
    lines[at] = `${head} ${value.replace(/\s*\n\s*/g, ' ')}`.trimEnd();
    setText(lines.join('\n'));
  }
  async function save(e) {
    e.preventDefault();
    if (await run('saveDoc', { packId, doc: doc.key, mark: doc.mark, text }, 'Sent to your Mac')) onDone();
  }
  return (
    <form className={`${styles.form} ${styles.docBody}`} onSubmit={save}>
      {fields.length > 0 && (
        <div className={styles.group} role="group" aria-label="Editor">
          <button type="button" className={styles.chip} aria-pressed={form} onClick={() => setForm(true)}>Form</button>
          <button type="button" className={styles.chip} aria-pressed={!form} onClick={() => setForm(false)}>Full text</button>
        </div>
      )}
      {form ? fields.map((f) => (
        <label key={f.at} className={styles.field}>
          {f.label}
          <textarea
            className="textarea" rows={f.value.length > 90 ? 3 : 1} value={f.value.replace(/^\[FILL IN.*\]$/, '')}
            placeholder={/^\[FILL IN/.test(f.value) ? f.value.replace(/^\[FILL IN ?|\]$/g, '') || 'Fill in' : ''}
            onChange={(e) => setField(f.at, f.head, e.target.value)}
          />
        </label>
      )) : (
        <textarea className={`textarea ${styles.docText}`} aria-label={doc.title} value={text} maxLength={60000} onChange={(e) => setText(e.target.value)} />
      )}
      <div className={styles.group}>
        <button type="submit" className="btn btn-primary" disabled={busy || text === doc.text}>Save</button>
        <button type="button" className="btn btn-secondary" onClick={onDone}>Cancel</button>
      </div>
    </form>
  );
}

/** Planning and store text. Saving sends the change to the Mac, which owns the files. */
export default function Documents({ packId, docs, initial, briefWaiting, locked }) {
  const [run, busy] = useAction();
  const [key, setKey] = useState(docs.some((d) => d.key === initial) ? initial : docs[0].key);
  const [editing, setEditing] = useState(false);
  const doc = docs.find((d) => d.key === key) || docs[0];
  return (
    <section className={styles.panel} aria-label="Documents">
      <div className={styles.viewerTools}>
        <div className={styles.group} role="group" aria-label="Document">
          {docs.map((d) => (
            <button key={d.key} type="button" className={styles.chip} aria-pressed={d.key === doc.key} disabled={editing && d.key !== doc.key} onClick={() => setKey(d.key)}>{d.title}</button>
          ))}
        </div>
      </div>
      {editing ? <Editor key={doc.mark} packId={packId} doc={doc} onDone={() => setEditing(false)} /> : (
        <div className={styles.docBody}>
          <div className={styles.group}>
            {doc.key === 'brief' && briefWaiting && (
              <button
                type="button" className="btn btn-primary btn-sm" disabled={busy || locked}
                onClick={() => window.confirm('Approve this brief as it is shown?') && run('approveBrief', { packId, mark: doc.mark }, 'Approval sent to your Mac')}
              >
                Approve brief
              </button>
            )}
            {doc.edit && <button type="button" className="btn btn-secondary btn-sm" disabled={locked} onClick={() => setEditing(true)}>Edit</button>}
            <CopyButton key={doc.key} text={doc.text} label="Copy text" />
          </div>
          <pre className={styles.pre}>{doc.text}</pre>
        </div>
      )}
    </section>
  );
}

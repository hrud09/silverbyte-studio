'use client';

import { useState } from 'react';
import { TASK_STATUS, dueText, isLate, money, showDay } from '@/lib/taskRules';
import AssignForm from './AssignForm';
import MakeSheet from './MakeSheet';
import Refresh from './Refresh';
import { DECISION, macNote, tag } from './decisions';
import { useAction } from './useAction';
import styles from './packs.module.css';

function Note({ label, button, onSend, busy, placeholder, danger }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  if (!open) return <button type="button" className="btn btn-secondary" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <form
      className={styles.form}
      onSubmit={async (e) => {
        e.preventDefault();
        if (await onSend(text)) setOpen(false);
      }}
    >
      <textarea className="textarea" rows={4} required maxLength={4000} aria-label={label} placeholder={placeholder} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
      <div className={styles.group}>
        <button type="submit" className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} disabled={busy}>{button}</button>
        <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Back</button>
      </div>
    </form>
  );
}

function TaskTerms({ task, run, busy }) {
  const [fee, setFee] = useState(String(task.fee));
  const [due, setDue] = useState(task.due);
  return (
    <details>
      <summary className={styles.link}>Change fee or deadline</summary>
      <form className={styles.form} style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); run('edit', { taskId: task.id, fee: Number(fee), due }, 'Task updated'); }}>
        <div className={styles.pair}>
          <label className={styles.field}>Fee (BDT)<input className="input" type="number" min={task.status === 'OFFERED' ? 0 : task.fee} max="1000000" step="1" required value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          <label className={styles.field}>Deadline<input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        </div>
        <div><button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>Save</button></div>
      </form>
    </details>
  );
}

/** The next thing the owner can do with a sheet. */
export default function SheetActions({ sheet, task, command, lastFailure, artists, today, macOnline, canUpload }) {
  const [run, busy] = useAction();
  const at = { packId: sheet.packId, sheetId: sheet.sheetId };

  if (command) {
    return (
      <section className={`${styles.panel} ${styles.pad}`} aria-live="polite">
        <Refresh />
        <h2>{DECISION[command.type]}: {command.state === 'RUNNING' ? 'your Mac is working on it' : 'waiting for your Mac'}</h2>
        <p className={styles.note}>
          {macNote(command.state, macOnline)}
        </p>
        {command.state === 'PENDING' && (
          <div><button type="button" className="btn btn-secondary" disabled={busy} onClick={() => run('cancelDecision', { id: command.id }, 'Cancelled')}>Cancel</button></div>
        )}
      </section>
    );
  }

  const latest = sheet.revisions[0];
  const reviewable = sheet.macGroup === 'review' && (!task || task.status === 'CUT');
  // Staged art the owner may approve. A freelancer task must use the newest cut.
  const ready = reviewable && !sheet.style ? sheet.revisions.filter((r) => r.fingerprint && r.have === sheet.count && (!task || r.rev === sheet.rev)) : [];
  const canChange = task ? ['SUBMITTED', 'CUT'].includes(task.status) : ['review', 'finish'].includes(sheet.macGroup) && Boolean(latest || sheet.rev);
  const styleArt = sheet.style && sheet.macGroup === 'review' ? sheet.styleArt : null;
  const failure = lastFailure && (
    <div className={styles.alert} role="alert">
      <strong>{DECISION[lastFailure.type]} did not work</strong>
      <pre className={styles.pre}>{lastFailure.result}</pre>
    </div>
  );

  return (
    <>
      {failure}
      {task && (
        <section className={`${styles.panel} ${styles.pad}`}>
          <h2>{TASK_STATUS[task.status].studio}</h2>
          <dl className={styles.facts}>
            <div><dt>Freelancer</dt><dd>{task.artistName}</dd></div>
            <div><dt>Fee</dt><dd>{money(task.fee)}</dd></div>
            <div><dt>Deadline</dt><dd className={isLate(task) ? styles.late : ''}>{dueText(task)}</dd></div>
          </dl>
          {task.askedDue && (
            <div className={styles.alert}>
              <strong>Asked for more time, until {showDay(task.askedDue)}</strong>
              <p className={styles.note}>{task.askedWhy}</p>
              <div className={styles.group}>
                <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => run('extension', { taskId: task.id, agree: true }, 'Deadline moved')}>Agree</button>
                <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run('extension', { taskId: task.id, agree: false }, 'Deadline kept')}>Keep the deadline</button>
              </div>
            </div>
          )}
          {task.status === 'SUBMITTED' && (
            <>
              <p className={styles.note}>If the art looks right, your Mac cuts it into sprites. You approve the result after that.</p>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={() => run('import', at, 'Sent to your Mac')}>Import and cut</button>
            </>
          )}
          <TaskTerms key={`${task.fee}${task.due}`} task={task} run={run} busy={busy} />
        </section>
      )}
      {(ready.length > 0 || canChange) && (
        <section className={`${styles.panel} ${styles.pad}`}>
          <h2>Your decision</h2>
          {styleArt && (
            <>
              <p className={styles.note}>Approving locks the prompt style and attaches this image to every planned sheet that has no reference yet.</p>
              <button
                type="button" className="btn btn-primary" disabled={busy}
                onClick={() => window.confirm(`Approve ${tag(styleArt.rev)} as the style for this pack?`) && run('approveStyle', { packId: sheet.packId, rev: styleArt.rev, raw: styleArt.raw }, 'Approval sent to your Mac')}
              >
                Approve style {tag(styleArt.rev)}
              </button>
            </>
          )}
          {ready.length > 0 && <p className={styles.note}>Check every state first. Approving exports the sprites on your Mac{task ? ` and accepts ${task.artistName}'s work` : ''}.</p>}
          {ready.map((r) => (
            <button
              key={r.rev}
              type="button"
              className={`btn ${r === ready[0] ? 'btn-primary' : 'btn-secondary'}`}
              disabled={busy}
              onClick={() => window.confirm(`Approve ${sheet.sheetId} ${tag(r.rev)} and export its ${sheet.count} sprites?`) && run('approve', { ...at, rev: r.rev, fingerprint: r.fingerprint }, 'Approval sent to your Mac')}
            >
              Approve {tag(r.rev)}
            </button>
          ))}
          {!ready.length && !styleArt && !task && <p className={styles.note}>Claude or Codex must finish the files before you can approve this sheet.</p>}
          {canChange && (
            <Note
              label="Request changes" button="Send" busy={busy}
              placeholder={task ? `What should ${task.artistName} change?` : 'What should change? Claude and Codex read this in the pack log.'}
              onSend={(text) => run('changes', { ...at, text }, task ? `Sent to ${task.artistName}` : 'Sent to your Mac')}
            />
          )}
        </section>
      )}
      {!task && sheet.macGroup !== 'done' && sheet.grid && (
        <MakeSheet key={sheet.prompt} packId={sheet.packId} sheetId={sheet.sheetId} rev={sheet.rev} prompt={sheet.prompt} refs={sheet.refs} style={sheet.style} canUpload={canUpload} />
      )}
      {!task && sheet.macGroup !== 'done' && (
        <section className={`${styles.panel} ${styles.pad}`}>
          <h2>Assign to a freelancer</h2>
          {sheet.prompt ? (
            <AssignForm packId={sheet.packId} sheetIds={[sheet.sheetId]} artists={artists} today={today} prompt={sheet.prompt} />
          ) : sheet.grid ? (
            <p className={styles.note}>Prepare the prompt first.</p>
          ) : (
            <p className={styles.note}>This sheet is made from other art, so there is nothing to assign.</p>
          )}
        </section>
      )}
      {task && task.status !== 'IMPORTING' && (
        <Note label="Cancel this task" button="Cancel task" danger busy={busy} placeholder={`Reason for ${task.artistName}`} onSend={(reason) => run('cancelTask', { taskId: task.id, reason }, 'Task cancelled')} />
      )}
    </>
  );
}

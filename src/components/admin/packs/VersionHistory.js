'use client';

import { useState } from 'react';
import CopyButton from './CopyButton';
import Thumb from './Thumb';
import { tag } from './decisions';
import styles from './packs.module.css';

const TOOL = { codex: 'Codex', 'chatgpt-web': 'ChatGPT' };

export function RefList({ refs }) {
  return (
    <ol className={styles.thumbs}>
      {refs.map((r, i) => (
        <li key={r.name + i}>
          {r.full || r.view ? (
            <a href={r.full || r.view} target="_blank" rel="noopener"><Thumb src={r.view || r.full} /><span>{i + 1}. {r.name}</span></a>
          ) : (
            <><Thumb /><span>{i + 1}. {r.name}</span></>
          )}
        </li>
      ))}
    </ol>
  );
}

/** The prompt, references and original art of every revision. */
export default function VersionHistory({ sheetId, versions }) {
  const [rev, setRev] = useState((versions.find((v) => v.raw || v.hasArt) || versions[0]).rev);
  const now = versions.find((v) => v.rev === rev) || versions[0];
  const facts = [TOOL[now.tool] || now.tool, now.date, now.size].filter(Boolean).join(' · ');
  return (
    <section className={styles.panel} aria-label="Prompt and source history">
      <h2>Prompts and original art</h2>
      <div className={`${styles.viewerTools} ${styles.flush}`}>
        <div className={styles.group} role="group" aria-label="Revision">
          {versions.map((v) => (
            <button key={v.rev} type="button" className={styles.chip} aria-pressed={v.rev === now.rev} onClick={() => setRev(v.rev)}>{tag(v.rev)}</button>
          ))}
        </div>
        {facts && <span className={styles.muted}>{facts}</span>}
      </div>
      <div className={styles.source}>
        <div className={styles.sourceArt}>
          <h3>Original sheet</h3>
          {now.hasArt ? (
            <a href={now.raw || undefined} target="_blank" rel="noopener" aria-label={`Open the original of ${sheetId} ${tag(now.rev)}`}>
              <Thumb key={now.rev} src={now.raw} alt={`${sheetId} ${tag(now.rev)} as generated`} />
            </a>
          ) : (
            <p className={styles.note}>{now.prompt ? 'Not generated yet.' : 'No original was saved for this revision.'}</p>
          )}
        </div>
        <div className={styles.sourceText}>
          <div className={styles.rowHead}><h3>Prompt</h3>{now.prompt && <CopyButton key={now.rev} text={now.prompt} />}</div>
          {now.prompt ? <pre className={styles.promptBox} tabIndex={0}>{now.prompt}</pre> : <p className={styles.note}>Prompt not saved.</p>}
          <h3>References</h3>
          {now.refs.length ? <RefList refs={now.refs} /> : <p className={styles.note}>{now.prompt ? 'None listed with this prompt.' : 'Not saved.'}</p>}
        </div>
      </div>
    </section>
  );
}

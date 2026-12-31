'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import RefPicker from './RefPicker';
import { useAction } from './useAction';
import styles from './packs.module.css';

const BLANK = { category: '', columns: '3', rows: '2', cell: '400', background: 'transparent', family: '', width: '256', height: '256', notes: '', refs: [], items: [] };
const LIMIT = 10;
const sizeOf = (v) => Math.min(LIMIT, Math.max(1, Math.floor(Number(v)) || 1));

/** Plan one sheet: its grid, objects, references and export size. */
export default function PlanEditor({ packId, sheetId, plan, packs, isNew, hasArt, extraStates, canUpload }) {
  const [run, busy] = useAction();
  const router = useRouter();
  const [id, setId] = useState(sheetId);
  const [row, setRow] = useState({ ...BLANK, ...plan });
  const set = (key) => (e) => setRow({ ...row, [key]: e.target.value });
  const style = id.trim().toUpperCase() === 'S00';
  const fixed = hasArt || extraStates; // object names are already used by files on the Mac
  const count = sizeOf(row.columns) * sizeOf(row.rows);
  const items = Array.from({ length: count }, (_, i) => row.items[i] || { name: '', text: '' });
  const dropped = row.items.slice(count).filter((i) => i.name || i.text).length;
  const setItem = (at, key, value) => {
    const next = [...row.items];
    for (let i = 0; i <= at; i += 1) next[i] = next[i] || { name: '', text: '' };
    next[at] = { ...next[at], [key]: value };
    setRow({ ...row, items: next });
  };
  const back = isNew ? `/admin/packs/${packId}` : `/admin/packs/${packId}/${sheetId}`;

  async function save(e) {
    e.preventDefault();
    if (dropped && !window.confirm(`The smaller grid removes ${dropped} ${dropped === 1 ? 'object' : 'objects'}. Continue?`)) return;
    if (await run('saveSheet', { packId, sheetId: id, mark: plan?.mark || '', row: { ...row, items } }, 'Sent to your Mac')) router.push(back);
  }
  async function remove() {
    if (!window.confirm(`Remove ${sheetId} and its planned objects from the plan?`)) return;
    if (await run('removeSheet', { packId, sheetId, mark: plan.mark }, 'Sent to your Mac')) router.push(`/admin/packs/${packId}`);
  }
  return (
    <form className={styles.stack} onSubmit={save}>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Sheet</h2>
        <div className={styles.pair}>
          <label className={styles.field}>Sheet ID
            <input className="input" required pattern="[Ss][0-9]{2,3}[A-Za-z]?" title="S00 to S999, with an optional letter" value={id} readOnly={!isNew} onChange={(e) => setId(e.target.value)} />
            {isNew && <small>S00 is the style test. It sets the look and is not exported.</small>}
          </label>
          <label className={styles.field}>What it contains<input className="input" required maxLength={200} placeholder="shop and booster icons" value={row.category} onChange={set('category')} /></label>
        </div>
        <div className={styles.quad}>
          <label className={styles.field}>Columns<input className="input" type="number" min="1" max={LIMIT} required readOnly={fixed} value={row.columns} onChange={set('columns')} /></label>
          <label className={styles.field}>Rows<input className="input" type="number" min="1" max={LIMIT} required readOnly={fixed} value={row.rows} onChange={set('rows')} /></label>
          <label className={styles.field}>Cell size (px)<input className="input" type="number" min="64" max="1024" required value={row.cell} onChange={set('cell')} /></label>
          <label className={styles.field}>Background<input className="input" required pattern="transparent|#[0-9A-Fa-f]{6}" title="transparent, or a HEX color such as #FF00FF" value={row.background} onChange={set('background')} /></label>
        </div>
        {!style && !extraStates && (
          <div className={styles.quad}>
            <label className={styles.field}>Export folder<input className="input" required pattern="[a-z0-9_]{1,40}" title="Lowercase letters, numbers and underscores" placeholder="icons" value={row.family} onChange={set('family')} /></label>
            <label className={styles.field}>Width (px)<input className="input" type="number" min="32" max="4096" required value={row.width} onChange={set('width')} /></label>
            <label className={styles.field}>Height (px)<input className="input" type="number" min="32" max="4096" required value={row.height} onChange={set('height')} /></label>
          </div>
        )}
        {hasArt && <p className={styles.note}>This sheet has art, so its grid and object names are fixed.</p>}
        {!hasArt && extraStates && <p className={styles.note}>This sheet has extra states planned in the manifest, so its grid, object names and sizes are fixed here.</p>}
      </section>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Objects ({count})</h2>
        <p className={styles.note}>Left to right, top to bottom. The name becomes the file name. The description goes into the prompt.</p>
        <ol className={styles.objects}>
          {items.map((item, i) => (
            <li key={i}>
              <input className="input" required pattern="[a-z0-9_]{1,80}" title="Lowercase letters, numbers and underscores" aria-label={`Object ${i + 1} name`} placeholder="icon_name" readOnly={fixed} value={item.name} onChange={(e) => setItem(i, 'name', e.target.value)} />
              <textarea className="textarea" rows={2} required maxLength={1000} aria-label={`Object ${i + 1} description`} placeholder="Shape, colors and details that make it recognizable" value={item.text} onChange={(e) => setItem(i, 'text', e.target.value)} />
            </li>
          ))}
        </ol>
      </section>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>References and notes</h2>
        <RefPicker packId={packId} packs={packs} value={row.refs} onChange={(refs) => setRow({ ...row, refs })} canUpload={canUpload} />
        <label className={styles.field}>Notes for this sheet<textarea className="textarea" rows={4} maxLength={4000} value={row.notes} onChange={set('notes')} /></label>
      </section>
      <div className={styles.group}>
        <button type="submit" className="btn btn-primary" disabled={busy}>{isNew ? 'Add sheet' : 'Save plan'}</button>
        <button type="button" className="btn btn-secondary" onClick={() => router.push(back)}>Cancel</button>
        {!isNew && !hasArt && <button type="button" className="btn btn-danger" disabled={busy} onClick={remove}>Remove sheet</button>}
      </div>
    </form>
  );
}

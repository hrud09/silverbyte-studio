'use client';

import { useState } from 'react';
import { useAction } from '@/components/admin/packs/useAction';
import ui from '@/components/admin/packs/packs.module.css';

export function PrintButton() {
  return <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.print()}>Print or save as PDF</button>;
}

export function ReportProblem({ paymentId }) {
  const [run, busy] = useAction('/api/studio/actions');
  const [text, setText] = useState('');
  return (
    <details>
      <summary className={ui.link}>Report a problem</summary>
      <form className={ui.form} style={{ marginTop: 10 }} onSubmit={(e) => { e.preventDefault(); run('problem', { paymentId, text }, 'Sent to the studio'); }}>
        <textarea className="textarea" rows={3} required maxLength={1000} aria-label="What is wrong with this payment" placeholder="For example, it has not arrived" value={text} onChange={(e) => setText(e.target.value)} />
        <div><button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>Send</button></div>
      </form>
    </details>
  );
}

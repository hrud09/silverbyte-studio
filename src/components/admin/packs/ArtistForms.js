'use client';

import { useState } from 'react';
import { useToast } from '@/components/admin/ToastContext';
import { useAction } from './useAction';
import styles from './packs.module.css';

function CopyLink({ link, children }) {
  const { toast } = useToast();
  const url = `${window.location.origin}${link}`;
  return (
    <div className={styles.alert}>
      <p>{children}</p>
      <input className={`input ${styles.key}`} readOnly value={url} aria-label="Private link" onFocus={(e) => e.target.select()} />
      <div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigator.clipboard.writeText(url).then(() => toast.success('Link copied'), () => toast.error('Select the link and copy it'))}>Copy link</button>
      </div>
    </div>
  );
}

export function InviteForm({ invites }) {
  const [run, busy] = useAction();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [made, setMade] = useState(null);
  return (
    <section className={`${styles.panel} ${styles.pad}`}>
      <h2>Invite a freelancer</h2>
      <form
        className={styles.form}
        onSubmit={async (e) => {
          e.preventDefault();
          const data = await run('invite', { email, name });
          if (!data) return;
          setMade({ ...data, email });
          setEmail('');
          setName('');
        }}
      >
        <label className={styles.field}>Name<input className="input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
        <label className={styles.field}>Email<input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <div><button type="submit" className="btn btn-primary" disabled={busy}>Create invite</button></div>
      </form>
      {made && (
        <CopyLink key={made.link} link={made.link}>
          {made.sent ? `Invite emailed to ${made.email}. You can also send this link yourself.` : `Send this link to ${made.email} yourself. It was not emailed.`} It works once, for 7 days, and is shown only now.
        </CopyLink>
      )}
      {invites.map((i) => (
        <p key={i.email} className={styles.note}>
          {i.email} is invited until {i.until}.{' '}
          <button type="button" className={styles.link} disabled={busy} onClick={() => run('cancelInvite', { email: i.email }, 'Invite cancelled')}>Cancel invite</button>
        </p>
      ))}
    </section>
  );
}

export function AgreementForm({ agreement, version }) {
  const [run, busy] = useAction();
  const [text, setText] = useState(agreement);
  return (
    <details className={`${styles.panel} ${styles.fold}`}>
      <summary>{version && agreement ? `Freelancer agreement (version ${version})` : 'Add a freelancer agreement'}</summary>
      <form className={styles.form} style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); run('agreement', { text }, 'Agreement saved'); }}>
        <p className={styles.note}>New freelancers accept this when they join. After a change, existing freelancers must accept the new version before they can accept work.</p>
        <textarea className={`textarea ${styles.brief}`} aria-label="Agreement text" maxLength={50000} value={text} onChange={(e) => setText(e.target.value)} />
        <div><button type="submit" className="btn btn-secondary" disabled={busy || text.trim() === agreement}>Save as a new version</button></div>
      </form>
    </details>
  );
}

export function ArtistControls({ artist }) {
  const [run, busy] = useAction();
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState(artist.notes);
  const [fee, setFee] = useState(artist.defaultFee ? String(artist.defaultFee) : '');
  const status = (value, done) => run('artistStatus', { artistId: artist.id, status: value }, done);
  return (
    <>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Access</h2>
        {artist.status === 'PENDING' && (
          <>
            <p className={styles.note}>{artist.name} cannot see any work until you approve this account.</p>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => status('ACTIVE', 'Approved')}>Approve account</button>
          </>
        )}
        {artist.status === 'SUSPENDED' && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => status('ACTIVE', 'Access restored')}>Restore access</button>}
        {artist.status !== 'SUSPENDED' && (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => window.confirm(`Suspend ${artist.name}? They are signed out everywhere at once. Open tasks stay assigned.`) && status('SUSPENDED', 'Suspended')}>Suspend</button>
        )}
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={async () => { const data = await run('resetLink', { artistId: artist.id }); if (data) setLink(data.link); }}>Create a password link</button>
        {link && <CopyLink key={link} link={link}>Send this to {artist.name} yourself. It works once, for 24 hours.</CopyLink>}
        <button
          type="button" className="btn btn-danger" disabled={busy}
          onClick={() => window.confirm(`Erase ${artist.name}'s personal details? This cannot be undone. Their tasks and payments stay, without a name.`) && run('removeArtist', { artistId: artist.id }, 'Personal details erased')}
        >
          Erase personal details
        </button>
      </section>
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Private notes</h2>
        <form className={styles.form} onSubmit={(e) => { e.preventDefault(); run('artistNotes', { artistId: artist.id, notes, defaultFee: Number(fee || 0) }, 'Saved'); }}>
          <label className={styles.field}>Usual fee per sheet (BDT)<input className="input" type="number" min="0" max="1000000" step="1" value={fee} onChange={(e) => setFee(e.target.value)} /></label>
          <label className={styles.field}>Notes<textarea className="textarea" rows={4} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
          <p className={styles.note}>Only you see these.</p>
          <div><button type="submit" className="btn btn-secondary" disabled={busy}>Save</button></div>
        </form>
      </section>
    </>
  );
}

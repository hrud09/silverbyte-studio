'use client';

import { useEffect, useState } from 'react';
import { postAction } from '@/components/admin/packs/useAction';
import styles from './portal.module.css';
import ui from '@/components/admin/packs/packs.module.css';

/** The secret is after the # in the link, so it never reaches server logs. */
export default function JoinForm() {
  const [token, setToken] = useState('');
  const [link, setLink] = useState(null);
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const secret = window.location.hash.slice(1);
    postAction('/api/studio/actions', 'readLink', { token: secret })
      .then((data) => {
        setToken(secret);
        setLink(data);
        setName(data.name);
      })
      .catch((e) => setError(e.message));
  }, []);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await postAction('/api/studio/actions', 'useLink', { token, name, password, agreed: agreed ? link.agreementVersion : 0 });
      window.location.replace('/studio');
    } catch (problem) {
      setError(problem.message);
      setBusy(false);
    }
  }
  const joining = link?.kind === 'INVITE';
  return (
    <main className={styles.gate}>
      <h1>{!link || joining ? 'Join Silver Byte Studio' : 'Choose a new password'}</h1>
      {!link && !error && <p className={ui.note}>Checking your link…</p>}
      {link && (
        <form className={ui.form} onSubmit={submit}>
          <label className={ui.field}>Email<input className="input" type="email" autoComplete="username" readOnly value={link.email} /></label>
          {joining && <label className={ui.field}>Your name<input className="input" autoComplete="name" required maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>}
          <label className={ui.field}>
            Password
            <input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={password} onChange={(e) => setPassword(e.target.value)} />
            <small>At least 12 characters</small>
          </label>
          {link.agreement && (
            <>
              <div className={styles.agreement} tabIndex={0} role="region" aria-label="Agreement">{link.agreement}</div>
              <label className={ui.check}>
                <input type="checkbox" required checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
                <span>I have read and accept this agreement</span>
              </label>
            </>
          )}
          <button type="submit" className="btn btn-primary" disabled={busy}>{joining ? 'Create account' : 'Save password'}</button>
        </form>
      )}
      {error && <p className={ui.alert} role="alert">{error}</p>}
    </main>
  );
}

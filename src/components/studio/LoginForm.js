'use client';

import { useState } from 'react';
import { postAction } from '@/components/admin/packs/useAction';
import styles from './portal.module.css';
import ui from '@/components/admin/packs/packs.module.css';

export default function LoginForm({ canEmail }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(action, body, after) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await postAction('/api/studio/actions', action, body);
      after();
    } catch (e) {
      setError(e.message);
    }
    setBusy(false);
  }
  return (
    <main className={styles.gate}>
      <div>
        <h1>Freelancer studio</h1>
        <p className={ui.muted}>Silver Byte Studio</p>
      </div>
      <form className={ui.form} onSubmit={(e) => { e.preventDefault(); send('signIn', { email, password }, () => window.location.assign('/studio')); }}>
        <label className={ui.field}>Email<input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label className={ui.field}>Password<input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        {error && <p className={ui.alert} role="alert">{error}</p>}
        {message && <p className={ui.alert} role="status">{message}</p>}
        <button type="submit" className="btn btn-primary" disabled={busy}>Sign in</button>
        {canEmail ? (
          <button
            type="button" className={ui.link} disabled={busy}
            onClick={() => (email ? send('forgot', { email }, () => setMessage('If this email has an account, a reset link is on its way.')) : setError('Enter your email first'))}
          >
            Forgot your password?
          </button>
        ) : (
          <p className={ui.note}>Forgot your password? Ask the studio for a new password link.</p>
        )}
        <p className={ui.note}>Accounts are by invitation only.</p>
      </form>
    </main>
  );
}

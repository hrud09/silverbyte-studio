'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/admin/ToastContext';
import styles from './packs.module.css';

export default function ConnectMac({ connected, siteUrl }) {
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();

  async function send(method, done) {
    setBusy(true);
    try {
      const res = await fetch('/api/admin/packs/device', { method });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      done(json.data);
      router.refresh();
    } catch (error) {
      toast.error(error.message || 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  }
  const create = () => {
    if (connected && !window.confirm('Create a new key? The current connection stops working until you paste the new key on your Mac.')) return;
    send('POST', (data) => setToken(data.token));
  };
  const disconnect = () => {
    if (!window.confirm('Disconnect this Mac? Pack information stays here but stops updating.')) return;
    send('DELETE', () => {
      setToken('');
      toast.success('Mac disconnected');
    });
  };

  return (
    <section className={`${styles.panel} ${styles.pad}`}>
      <h2>{connected && !token ? 'Replace the connection' : 'Connect your Mac'}</h2>
      {token ? (
        <ol className={styles.steps}>
          <li>
            On your Mac, open Terminal in the asset packs folder and run:
            <code className={styles.code}>python3 Studio/sync.py connect {siteUrl}</code>
          </li>
          <li>
            Paste this key when asked. It is shown only once, and nothing appears while you paste.
            <input className={`input ${styles.key}`} readOnly value={token} aria-label="Connection key" onFocus={(e) => e.target.select()} style={{ marginTop: 6 }} />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginTop: 8 }}
              onClick={() => navigator.clipboard.writeText(token).then(() => toast.success('Key copied'), () => toast.error('Select the key and copy it.'))}
            >
              Copy key
            </button>
          </li>
          <li>Restart Silver Byte Studio. It sends updates while it is running.</li>
        </ol>
      ) : (
        <p className={styles.note}>
          Your Mac sends pack progress, briefs and previews here, and asks for your decisions. This site can only request four things: prepare a brief, import a freelancer upload, approve a sheet, or note changes.
        </p>
      )}
      <div className={styles.group}>
        <button type="button" className={`btn ${token || connected ? 'btn-secondary' : 'btn-primary'}`} onClick={create} disabled={busy}>
          {token || connected ? 'Create a new key' : 'Create key'}
        </button>
        {(connected || token) && (
          <button type="button" className="btn btn-secondary" onClick={disconnect} disabled={busy}>
            Disconnect
          </button>
        )}
      </div>
    </section>
  );
}

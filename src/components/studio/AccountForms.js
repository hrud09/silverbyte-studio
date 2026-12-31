'use client';

import { useState } from 'react';
import { useAction } from '@/components/admin/packs/useAction';
import When from '@/components/admin/packs/When';
import ui from '@/components/admin/packs/packs.module.css';
import styles from './portal.module.css';

const API = '/api/studio/actions';

export function AcceptAgreement({ text, version }) {
  const [run, busy] = useAction(API);
  return (
    <section className={`${ui.panel} ${ui.pad}`}>
      <h2>Agreement to accept</h2>
      <div className={styles.agreement} tabIndex={0} role="region" aria-label="Agreement">{text}</div>
      <div><button type="button" className="btn btn-primary" disabled={busy} onClick={() => run('agree', { version }, 'Agreement accepted')}>I have read and accept it</button></div>
    </section>
  );
}

export function ProfileForm({ profile }) {
  const [run, busy] = useAction(API);
  const [form, setForm] = useState(profile);
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const input = (key, label, props) => (
    <label className={ui.field}>{label}<input className="input" value={form[key]} onChange={set(key)} {...props} /></label>
  );
  return (
    <section className={`${ui.panel} ${ui.pad}`}>
      <h2>Profile</h2>
      <form className={ui.form} onSubmit={(e) => { e.preventDefault(); run('profile', form, 'Profile saved'); }}>
        <div className={ui.pair}>
          {input('name', 'Name', { required: true, maxLength: 60, autoComplete: 'name' })}
          {input('phone', 'Phone', { type: 'tel', maxLength: 30, autoComplete: 'tel' })}
          {input('country', 'Country', { maxLength: 60, autoComplete: 'country-name' })}
          {input('timeZone', 'Time zone', { maxLength: 60, placeholder: 'GMT+6' })}
        </div>
        {input('languages', 'Languages', { maxLength: 120 })}
        <label className={ui.field}>Skills<textarea className="textarea" rows={3} maxLength={500} value={form.skills} onChange={set('skills')} /></label>
        <label className={ui.field}>Portfolio links, one per line<textarea className="textarea" rows={3} maxLength={1000} value={form.links} onChange={set('links')} /></label>
        <div className={ui.pair}>
          <label className={ui.field}>
            Availability
            <select className="select" value={form.availability} onChange={set('availability')}>
              <option value="AVAILABLE">Available</option><option value="BUSY">Busy</option><option value="AWAY">Away</option>
            </select>
          </label>
          {form.availability === 'AWAY' ? input('awayUntil', 'Away until', { type: 'date' }) : input('weeklySheets', 'Sheets a week', { type: 'number', min: 0, max: 100 })}
          {input('payoutMethod', 'How to pay you', { maxLength: 60, placeholder: 'bKash, bank' })}
          {input('payoutName', 'Account name', { maxLength: 80 })}
        </div>
        <p className={ui.note}>Do not enter account numbers here. The studio asks for them directly.</p>
        <label className={ui.check}><input type="checkbox" checked={form.emailUpdates} onChange={set('emailUpdates')} /><span>Email me about tasks and payments</span></label>
        <div><button type="submit" className="btn btn-primary" disabled={busy}>Save profile</button></div>
      </form>
    </section>
  );
}

export function PasswordForm() {
  const [run, busy] = useAction(API);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  return (
    <section className={`${ui.panel} ${ui.pad}`}>
      <h2>Change password</h2>
      <form
        className={ui.form}
        onSubmit={async (e) => {
          e.preventDefault();
          if (await run('password', { current, next }, 'Password changed. Other devices were signed out')) {
            setCurrent('');
            setNext('');
          }
        }}
      >
        <label className={ui.field}>Current password<input className="input" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
        <label className={ui.field}>New password<input className="input" type="password" autoComplete="new-password" required minLength={12} maxLength={128} value={next} onChange={(e) => setNext(e.target.value)} /><small>At least 12 characters</small></label>
        <div><button type="submit" className="btn btn-secondary" disabled={busy}>Change password</button></div>
      </form>
    </section>
  );
}

export function Devices({ devices }) {
  const [run, busy] = useAction(API);
  return (
    <section className={ui.panel}>
      <h2>Signed-in devices</h2>
      <ul className={ui.log}>{devices.map((d) => <li key={d.id}>{d.name}{d.here ? ' (this device)' : ''} <When at={d.at} /></li>)}</ul>
      <div className={`${ui.foot} ${ui.group}`}>
        <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={async () => { if (await run('signOut')) window.location.assign('/studio/login'); }}>Sign out</button>
        {devices.length > 1 && <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => run('signOutOthers', {}, 'Other devices signed out')}>Sign out other devices</button>}
      </div>
    </section>
  );
}

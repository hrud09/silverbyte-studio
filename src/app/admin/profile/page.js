'use client';

import React, { useState, useEffect } from 'react';
import { User, ShieldCheck, Eye, EyeOff, AlertTriangle } from 'lucide-react';
import { useToast } from '@/components/admin/ToastContext';
import { useSession } from 'next-auth/react';
import styles from './profile.module.css';

export default function AdminProfilePage() {
  const { update } = useSession();
  const { toast } = useToast();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [role, setRole] = useState('ADMIN');
  const [isDefaultCredentials, setIsDefaultCredentials] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  // Credentials form state
  const [newUsername, setNewUsername] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [isUpdatingCredentials, setIsUpdatingCredentials] = useState(false);

  useEffect(() => {
    async function loadProfile() {
      try {
        setIsLoading(true);
        const res = await fetch('/api/user/profile');
        const json = await res.json();
        if (json.success) {
          setName(json.data.name || '');
          setEmail(json.data.email || '');
          setUsername(json.data.username || 'admin');
          setNewUsername(json.data.username || 'admin');
          setRole(json.data.role || 'ADMIN');
          setIsDefaultCredentials(Boolean(json.data.isDefaultCredentials));
        }
      } catch (err) {
        console.error(err);
      } finally {
        setIsLoading(false);
      }
    }
    loadProfile();
  }, []);

  const handleUpdateProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error('Display Name cannot be empty');
      return;
    }

    setIsUpdatingProfile(true);
    try {
      const res = await fetch('/api/user/profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update profile');

      await update({ name: json.data.name, email: json.data.email });
      toast.success('Profile updated successfully!');
    } catch (err) {
      toast.error(err.message || 'Error updating profile');
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const handleUpdateCredentials = async (e) => {
    e.preventDefault();

    const trimmedUsername = newUsername.trim();
    const idChanged = trimmedUsername.toLowerCase() !== username.toLowerCase();
    const passwordChanged = newPassword.length > 0;

    if (!currentPassword) {
      toast.error('Enter your current password to confirm changes.');
      return;
    }

    if (!idChanged && !passwordChanged) {
      toast.error('Enter a new Admin ID or a new password to update.');
      return;
    }

    if (passwordChanged) {
      if (newPassword.length < 4) {
        toast.error('New password must be at least 4 characters.');
        return;
      }
      if (newPassword !== confirmPassword) {
        toast.error('New password and confirmation do not match.');
        return;
      }
    }

    setIsUpdatingCredentials(true);
    try {
      const res = await fetch('/api/admin/credentials', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newUsername: idChanged ? trimmedUsername : undefined,
          newPassword: passwordChanged ? newPassword : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update credentials');

      setUsername(json.data.username);
      setNewUsername(json.data.username);
      setIsDefaultCredentials(Boolean(json.data.isDefaultCredentials));
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await update({ username: json.data.username });
      toast.success('Admin sign-in credentials updated!');
    } catch (err) {
      toast.error(err.message || 'Error updating credentials');
    } finally {
      setIsUpdatingCredentials(false);
    }
  };

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Admin Profile &amp; Security</h1>
        <p className={styles.subtitle}>
          Manage your administrator account details and dashboard sign-in credentials.
        </p>
      </div>

      {!isLoading && isDefaultCredentials && (
        <div role="status" className={styles.securityNotice}>
          <AlertTriangle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
          <div>
            <strong>Default first-time credentials are active.</strong> Please update your Admin ID and password below to secure your dashboard.
          </div>
        </div>
      )}

      <div className={styles.grid}>
        {/* Profile Card */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <User size={20} color="var(--color-primary)" />
              <h2 className={styles.cardTitle}>Account Details</h2>
            </div>
            <span className="badge badge-primary">{role}</span>
          </div>

          <form onSubmit={handleUpdateProfile} className={styles.cardBody}>
            <div className={styles.avatarSection}>
              <div className={styles.largeAvatar}>
                {name ? name.charAt(0).toUpperCase() : 'A'}
              </div>
              <div>
                <div style={{ fontWeight: 600, fontSize: '1rem' }}>{name || 'Administrator'}</div>
                <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
                  ID: <code>{username || 'admin'}</code>
                  {email ? ` • ${email}` : ''}
                </div>
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="profile-name" className="input-label">Display Name</label>
              <input
                id="profile-name"
                type="text"
                className="input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                disabled={isLoading}
                required
              />
            </div>

            <div className="input-group">
              <label htmlFor="profile-email" className="input-label">Email Address</label>
              <input
                id="profile-email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isLoading}
                required
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isUpdatingProfile || isLoading}
              style={{ alignSelf: 'flex-start', marginTop: 'var(--space-2)' }}
            >
              {isUpdatingProfile ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </form>
        </div>

        {/* Sign-In Credentials Card */}
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <ShieldCheck size={20} color="var(--color-primary)" />
              <h2 className={styles.cardTitle}>Sign-In Credentials</h2>
            </div>
          </div>

          <form onSubmit={handleUpdateCredentials} className={styles.cardBody}>
            <div className="input-group">
              <label htmlFor="cred-username" className="input-label">Admin ID</label>
              <input
                id="cred-username"
                type="text"
                className="input"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                disabled={isLoading || isUpdatingCredentials}
                required
              />
              <span className={styles.fieldHint}>
                Used on the login screen (3–64 characters: letters, numbers, `.`, `_`, `-`, `@`).
              </span>
            </div>

            <div className="input-group">
              <label htmlFor="cred-current-password" className="input-label">Current Password</label>
              <div className={styles.passwordField}>
                <input
                  id="cred-current-password"
                  type={showCurrentPassword ? 'text' : 'password'}
                  className="input"
                  autoComplete="current-password"
                  placeholder="Required to save changes"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  disabled={isLoading || isUpdatingCredentials}
                  required
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowCurrentPassword((prev) => !prev)}
                  aria-label={showCurrentPassword ? 'Hide current password' : 'Show current password'}
                  tabIndex={-1}
                >
                  {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="cred-new-password" className="input-label">New Password</label>
              <div className={styles.passwordField}>
                <input
                  id="cred-new-password"
                  type={showNewPassword ? 'text' : 'password'}
                  className="input"
                  autoComplete="new-password"
                  placeholder="Leave blank to keep current password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  disabled={isLoading || isUpdatingCredentials}
                />
                <button
                  type="button"
                  className={styles.passwordToggle}
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide new password' : 'Show new password'}
                  tabIndex={-1}
                >
                  {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <div className="input-group">
              <label htmlFor="cred-confirm-password" className="input-label">Confirm New Password</label>
              <input
                id="cred-confirm-password"
                type={showNewPassword ? 'text' : 'password'}
                className="input"
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                disabled={isLoading || isUpdatingCredentials || !newPassword}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              disabled={isUpdatingCredentials || isLoading}
              style={{ alignSelf: 'flex-start', marginTop: 'var(--space-2)' }}
            >
              {isUpdatingCredentials ? 'Updating...' : 'Update Credentials'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

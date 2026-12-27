'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { signIn } from 'next-auth/react';
import { User, Lock, Eye, EyeOff, AlertCircle, LogIn, ArrowLeft } from 'lucide-react';
import styles from './login.module.css';

function LoginForm() {
  const requestedPath = useSearchParams().get('callbackUrl') || '';
  const callbackUrl = /^\/admin(?:\/[\w-]+)*$/.test(requestedPath) ? requestedPath : '/admin';

  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(event) {
    event.preventDefault();
    const trimmedId = loginId.trim();
    if (!trimmedId || !password) {
      setError('Please enter both your Admin ID and password.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      const result = await signIn('credentials', {
        loginId: trimmedId,
        password,
        callbackUrl,
        redirect: false,
      });

      if (!result?.ok || result.error) {
        setError('Invalid Admin ID or password. Please try again.');
        setBusy(false);
        return;
      }

      window.location.replace(callbackUrl);
    } catch {
      setError('Sign-in failed. Please try again.');
      setBusy(false);
    }
  }

  return (
    <div className={styles.loginCard}>
      <div className={styles.brandHeader}>
        <div className={styles.logoIcon}>
          <img src="/logo.png" alt="Silverbyte Studio" className={styles.logoImg} />
        </div>
        <h1 className={styles.brandTitle}>Silverbyte Studio Admin</h1>
        <p className={styles.brandSubtitle}>
          Sign in with your administrator credentials to access the console.
        </p>
      </div>

      {error && (
        <div role="alert" className={styles.errorBanner}>
          <AlertCircle size={16} style={{ flexShrink: 0 }} />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className={styles.form} noValidate>
        <div className="input-group">
          <label htmlFor="admin-login-id" className="input-label">
            Admin ID
          </label>
          <div className={styles.inputWrapper}>
            <User size={16} className={styles.inputIcon} aria-hidden="true" />
            <input
              id="admin-login-id"
              name="loginId"
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder="Enter admin ID"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              className={styles.loginInput}
              disabled={busy}
              required
            />
          </div>
        </div>

        <div className="input-group">
          <label htmlFor="admin-login-password" className="input-label">
            Password
          </label>
          <div className={styles.inputWrapper}>
            <Lock size={16} className={styles.inputIcon} aria-hidden="true" />
            <input
              id="admin-login-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={styles.loginInput}
              disabled={busy}
              required
            />
            <button
              type="button"
              className={styles.passwordToggle}
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              tabIndex={-1}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>

        <button type="submit" disabled={busy} className={styles.submitBtn}>
          <LogIn size={16} />
          <span>{busy ? 'Signing in…' : 'Sign In'}</span>
        </button>
      </form>

      <Link href="/appstore" target="_blank" rel="noopener noreferrer" className={styles.backToStore}>
        <ArrowLeft size={14} />
        <span>Back to Silver Red Store</span>
      </Link>
    </div>
  );
}

export default function AdminLoginPage() {
  return (
    <div className={styles.loginContainer}>
      <Suspense fallback={<div className="spinner" />}>
        <LoginForm />
      </Suspense>
    </div>
  );
}

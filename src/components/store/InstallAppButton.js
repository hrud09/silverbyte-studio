'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import styles from './InstallAppButton.module.css';

export default function InstallAppButton() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isIos, setIsIos] = useState(false);
  const [isInstalled, setIsInstalled] = useState(true);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;

    if (standalone) {
      setIsInstalled(true);
      return;
    }

    setIsInstalled(false);

    const ua = window.navigator.userAgent;
    const iosDevice = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
    setIsIos(iosDevice);

    const handleBeforeInstallPrompt = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowIosGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!showIosGuide) return;
    const handleOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setShowIosGuide(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showIosGuide]);

  if (isInstalled || (!deferredPrompt && !isIos)) {
    return null;
  }

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
      }
      setDeferredPrompt(null);
      return;
    }

    if (isIos) {
      setShowIosGuide((prev) => !prev);
    }
  };

  return (
    <div className={styles.wrapper} ref={wrapperRef}>
      <button
        type="button"
        onClick={handleInstallClick}
        className={styles.installBtn}
        title="Install Silver Red Store on your device"
        aria-label="Install App"
      >
        <Download size={14} className={styles.icon} />
        <span className={styles.label}>Install App</span>
      </button>

      {showIosGuide && (
        <div className={styles.iosPopover} role="dialog" aria-label="Install on iOS">
          <div className={styles.popoverHeader}>
            <span className={styles.popoverTitle}>Install Silver Red Store</span>
            <button
              type="button"
              className={styles.closeBtn}
              onClick={() => setShowIosGuide(false)}
              aria-label="Close"
            >
              <X size={14} />
            </button>
          </div>
          <ol className={styles.steps}>
            <li>
              Tap the <Share size={13} className={styles.inlineIcon} /> <strong>Share</strong> button in Safari
            </li>
            <li>
              Scroll down and tap <PlusSquare size={13} className={styles.inlineIcon} /> <strong>Add to Home Screen</strong>
            </li>
          </ol>
        </div>
      )}
    </div>
  );
}

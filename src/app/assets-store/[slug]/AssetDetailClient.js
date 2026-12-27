'use client';

import React, { useState, useEffect } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Download,
  Share2,
  Check,
  Maximize2,
  X,
} from 'lucide-react';
import styles from './page.module.css';

export function AssetGallery({ images = [], title = '' }) {
  const [activeIdx, setActiveIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const count = images.length;
  const active = images[activeIdx] || images[0];

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') setActiveIdx((i) => (i + 1) % count);
      if (e.key === 'ArrowLeft') setActiveIdx((i) => (i - 1 + count) % count);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxOpen, count]);

  if (!count) return null;

  const prev = () => setActiveIdx((i) => (i - 1 + count) % count);
  const next = () => setActiveIdx((i) => (i + 1) % count);

  return (
    <div className={styles.galleryWrap}>
      <div className={styles.galleryStage}>
        <img
          src={active.url}
          alt={active.alt || `${title} preview ${activeIdx + 1}`}
          className={styles.galleryMainImg}
          onClick={() => setLightboxOpen(true)}
        />

        <button
          type="button"
          className={styles.galleryExpandBtn}
          onClick={() => setLightboxOpen(true)}
          aria-label="Open full-size preview"
          title="View full size"
        >
          <Maximize2 size={16} />
        </button>

        {count > 1 && (
          <>
            <button
              type="button"
              className={`${styles.galleryArrow} ${styles.galleryArrowLeft}`}
              onClick={prev}
              aria-label="Previous graphic"
            >
              <ChevronLeft size={20} />
            </button>
            <button
              type="button"
              className={`${styles.galleryArrow} ${styles.galleryArrowRight}`}
              onClick={next}
              aria-label="Next graphic"
            >
              <ChevronRight size={20} />
            </button>
            <div className={styles.galleryCounter}>
              {activeIdx + 1} / {count}
            </div>
          </>
        )}
      </div>

      {active.caption && <p className={styles.galleryCaption}>{active.caption}</p>}

      {count > 1 && (
        <div className={styles.thumbStrip} role="tablist" aria-label="Graphics thumbnails">
          {images.map((img, idx) => (
            <button
              key={`${img.url}-${idx}`}
              type="button"
              role="tab"
              aria-selected={idx === activeIdx}
              className={`${styles.thumbBtn} ${idx === activeIdx ? styles.thumbBtnActive : ''}`}
              onClick={() => setActiveIdx(idx)}
            >
              <img src={img.thumbUrl || img.url} alt={img.alt || `Preview ${idx + 1}`} loading="lazy" />
            </button>
          ))}
        </div>
      )}

      {lightboxOpen && (
        <div
          className={styles.lightboxBackdrop}
          role="dialog"
          aria-modal="true"
          aria-label="Full-size preview"
          onClick={() => setLightboxOpen(false)}
        >
          <div className={styles.lightboxInner} onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              className={styles.lightboxClose}
              onClick={() => setLightboxOpen(false)}
              aria-label="Close"
            >
              <X size={20} />
            </button>
            <img
              src={active.url}
              alt={active.alt || title}
              className={styles.lightboxImg}
            />
            {count > 1 && (
              <div className={styles.lightboxControls}>
                <button type="button" onClick={prev} aria-label="Previous">
                  <ChevronLeft size={20} />
                </button>
                <span>
                  {activeIdx + 1} / {count}
                </span>
                <button type="button" onClick={next} aria-label="Next">
                  <ChevronRight size={20} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export function AssetCtaButton({ assetId, href, label, isPaid, fullWidth = false }) {
  const handleClick = () => {
    if (!assetId) return;
    fetch(`/api/assets-store/${encodeURIComponent(assetId)}`, { method: 'POST' }).catch(() => {});
  };

  return (
    <a
      href={href || '#'}
      target="_blank"
      rel="noopener noreferrer"
      onClick={handleClick}
      className={`${styles.ctaBtn} ${isPaid ? styles.ctaBtnPaid : styles.ctaBtnFree} ${
        fullWidth ? styles.ctaBtnFull : ''
      }`}
    >
      {isPaid ? <ExternalLink size={16} /> : <Download size={16} />}
      <span>{label}</span>
    </a>
  );
}

export function ShareAssetButton({ title }) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
    } catch {
      // Fallback to clipboard
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  return (
    <button type="button" className={styles.shareBtn} onClick={handleShare}>
      {copied ? <Check size={16} /> : <Share2 size={16} />}
      <span>{copied ? 'Link Copied!' : 'Share'}</span>
    </button>
  );
}

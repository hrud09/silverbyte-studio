'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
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
  const touchStartX = useRef(null);
  const thumbRefs = useRef([]);

  const count = images.length;
  const active = images[activeIdx] || images[0];

  const prev = useCallback(() => setActiveIdx((i) => (i - 1 + count) % count), [count]);
  const next = useCallback(() => setActiveIdx((i) => (i + 1) % count), [count]);

  // Keyboard navigation & body scroll lock in lightbox
  useEffect(() => {
    if (!lightboxOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e) => {
      if (e.key === 'Escape') setLightboxOpen(false);
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [lightboxOpen, next, prev]);

  // Keep active thumbnail visible in horizontal strip
  useEffect(() => {
    const el = thumbRefs.current[activeIdx];
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
    }
  }, [activeIdx]);

  if (!count) return null;

  const handleTouchStart = (e) => {
    if (e.touches && e.touches.length === 1) {
      touchStartX.current = e.touches[0].clientX;
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || count <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX;
    if (typeof endX !== 'number') return;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) > 40) {
      if (delta < 0) next();
      else prev();
    }
  };

  return (
    <div className={styles.galleryWrap}>
      <div
        className={styles.galleryStage}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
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
              ref={(node) => {
                thumbRefs.current[idx] = node;
              }}
              type="button"
              role="tab"
              aria-selected={idx === activeIdx}
              aria-label={`Preview ${idx + 1} of ${count}`}
              className={`${styles.thumbBtn} ${idx === activeIdx ? styles.thumbBtnActive : ''}`}
              onClick={() => setActiveIdx(idx)}
            >
              <img
                src={img.thumbUrl || img.url}
                alt={img.alt || `Preview ${idx + 1}`}
                loading="lazy"
              />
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
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <button
            type="button"
            className={styles.lightboxClose}
            onClick={() => setLightboxOpen(false)}
            aria-label="Close preview"
          >
            <X size={20} />
          </button>

          <div className={styles.lightboxInner} onClick={(e) => e.stopPropagation()}>
            <img
              src={active.url}
              alt={active.alt || title}
              className={styles.lightboxImg}
            />
            {active.caption && <p className={styles.lightboxCaption}>{active.caption}</p>}
            {count > 1 && (
              <div className={styles.lightboxControls}>
                <button type="button" onClick={prev} aria-label="Previous image">
                  <ChevronLeft size={20} />
                </button>
                <span>
                  {activeIdx + 1} / {count}
                </span>
                <button type="button" onClick={next} aria-label="Next image">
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

export function AssetCtaButton({
  assetId,
  href,
  label,
  isPaid,
  fullWidth = false,
  compact = false,
}) {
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
      } ${compact ? styles.ctaBtnCompact : ''}`}
    >
      {isPaid ? <ExternalLink size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
      <span>{label}</span>
    </a>
  );
}

export function ShareAssetButton({ title, compact = false, fullWidth = false }) {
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
    <>
      <button
        type="button"
        className={`${styles.shareBtn} ${compact ? styles.shareBtnCompact : ''} ${
          fullWidth ? styles.shareBtnFull : ''
        }`}
        onClick={handleShare}
        aria-label={copied ? 'Link copied to clipboard' : 'Share this asset pack'}
      >
        {copied ? <Check size={16} aria-hidden="true" /> : <Share2 size={16} aria-hidden="true" />}
        {!compact && <span>{copied ? 'Link Copied!' : 'Share'}</span>}
      </button>
      <span className={styles.srOnly} aria-live="polite">
        {copied ? 'Asset pack link copied to clipboard.' : ''}
      </span>
    </>
  );
}

export function MobileStickyBar({
  targetId = 'primary-action-card',
  assetId,
  href,
  label,
  priceLabel,
  isPaid,
  title,
}) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const target = document.getElementById(targetId);
    if (!target || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setVisible(!entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [targetId]);

  return (
    <div
      className={`${styles.mobileStickyBar} ${visible ? styles.mobileStickyBarVisible : ''}`}
      aria-hidden={!visible}
    >
      <div className={styles.mobileStickyPrice}>
        <span className={styles.mobileStickyPriceLabel}>{priceLabel || (isPaid ? 'Paid' : 'Free')}</span>
      </div>
      <div className={styles.mobileStickyActions}>
        <AssetCtaButton
          assetId={assetId}
          href={href}
          label={label}
          isPaid={isPaid}
          compact
        />
        <ShareAssetButton title={title} compact />
      </div>
    </div>
  );
}

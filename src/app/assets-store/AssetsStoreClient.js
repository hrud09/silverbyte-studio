'use client';

import { useState, useMemo, useDeferredValue } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

const CATEGORIES = [
  'All',
  '2D',
  '3D',
  'UI',
  'Plugins',
  'AI Agent Skills',
  'Game Templates',
  'Audio',
  'Shaders',
  'Other',
];

const PRICING_OPTS = [
  { key: 'ALL', label: 'All' },
  { key: 'FREE', label: 'Free' },
  { key: 'PAID', label: 'Paid' },
];

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let val = bytes;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(val >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

export default function AssetsStoreClient({ initialAssets = [] }) {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get('category');
  const initialQuery = searchParams.get('q') || '';

  const [category, setCategory] = useState(
    initialCategory && CATEGORIES.includes(initialCategory) ? initialCategory : 'All'
  );
  const [pricing, setPricing] = useState('ALL');
  const [search, setSearch] = useState(initialQuery);
  const deferredSearch = useDeferredValue(search);

  const visibleCategories = useMemo(() => {
    const populated = new Set(initialAssets.map((item) => item.category).filter(Boolean));
    if (populated.size === 0) return CATEGORIES;
    return CATEGORIES.filter((cat) => cat === 'All' || cat === category || populated.has(cat));
  }, [initialAssets, category]);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return initialAssets.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (pricing !== 'ALL' && item.pricing !== pricing) return false;
      if (q) {
        const hay = `${item.title || ''} ${item.summary || ''} ${item.tags || ''} ${item.category || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialAssets, category, pricing, deferredSearch]);

  const total = initialAssets.length;
  const hasActiveFilters = category !== 'All' || pricing !== 'ALL' || search.trim() !== '';

  const handleCategoryClick = (cat, e) => {
    setCategory(cat);
    const btn = e.currentTarget;
    if (btn && typeof btn.scrollIntoView === 'function') {
      btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    }
  };

  return (
    <div className="as-shell">
      <header className="as-header">
        <h1 className="as-title">Assets Store</h1>
      </header>

      <section className="as-controls" aria-label="Filter assets">
        <div className="as-search-wrap">
          <svg
            className="as-search-icon"
            width="17"
            height="17"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="search"
            className="as-search"
            placeholder="Search assets, engines, tags..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search assets"
          />
          {search && (
            <button
              type="button"
              className="as-search-clear"
              onClick={() => setSearch('')}
              aria-label="Clear search"
            >
              &times;
            </button>
          )}
        </div>

        <div className="as-tabs-row" role="tablist" aria-label="Asset categories">
          {visibleCategories.map((cat) => {
            const isActive = category === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`as-tab ${isActive ? 'is-active' : ''}`}
                onClick={(e) => handleCategoryClick(cat, e)}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="as-filter-bar">
          <div className="as-segmented" role="group" aria-label="Filter by pricing">
            {PRICING_OPTS.map((opt) => {
              const isActive = pricing === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={isActive}
                  className={`as-seg-btn ${isActive ? 'is-active' : ''}`}
                  onClick={() => setPricing(opt.key)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
          {hasActiveFilters && (
            <button
              type="button"
              className="as-reset-btn"
              onClick={() => {
                setCategory('All');
                setPricing('ALL');
                setSearch('');
              }}
            >
              Reset
            </button>
          )}
        </div>
      </section>

      {filtered.length === 0 ? (
        <div className="as-empty">
          <svg
            className="as-empty-icon"
            width="48"
            height="48"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
            <path d="m3.3 7 8.7 5 8.7-5" />
            <path d="M12 22V12" />
          </svg>
          <h2>{total === 0 ? 'No assets published yet' : 'No matching assets'}</h2>
          <p>
            {total === 0
              ? 'New 2D, 3D, UI, Plugins, AI Agent Skills, and Game Templates will appear here as soon as they are published.'
              : 'Try clearing your search or switching category and pricing filters.'}
          </p>
        </div>
      ) : (
        <div className="as-grid">
          {filtered.map((asset, index) => {
            const isPaid = asset.pricing === 'PAID';
            const tags = (asset.tags || '')
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean)
              .slice(0, 4);
            const pageHref = asset.pageUrl || `/assets-store/${encodeURIComponent(asset.slug)}`;
            return (
              <Link
                key={asset.id}
                href={pageHref}
                className="as-card"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <div className="as-card-media">
                  {asset.thumbnailUrl ? (
                    <img
                      src={asset.thumbnailUrl}
                      alt={asset.title}
                      loading={index < 6 ? 'eager' : 'lazy'}
                      decoding="async"
                      fetchPriority={index < 3 ? 'high' : 'auto'}
                    />
                  ) : (
                    <svg
                      className="as-card-fallback"
                      width="44"
                      height="44"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      aria-hidden="true"
                    >
                      <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                      <path d="m3.3 7 8.7 5 8.7-5" />
                      <path d="M12 22V12" />
                    </svg>
                  )}
                  <div className="as-card-badges">
                    <span className="as-badge as-badge--cat">{asset.category}</span>
                    <span className={`as-badge ${isPaid ? 'as-badge--paid' : 'as-badge--free'}`}>
                      {asset.priceLabel || (isPaid ? 'Paid' : 'Free')}
                    </span>
                  </div>
                </div>
                <div className="as-card-body">
                  <h3 className="as-card-title">{asset.title}</h3>
                  <p className="as-card-summary">
                    {asset.summary || 'View details and download options.'}
                  </p>
                  {tags.length > 0 && (
                    <div className="as-card-tags">
                      {tags.map((t) => (
                        <span key={t} className="as-tag">
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="as-card-footer">
                    <span>
                      {asset.ratingValue
                        ? `★ ${Number(asset.ratingValue).toFixed(1)}`
                        : `v${asset.version || '1.0'}`}
                      {asset.galleryCount > 1
                        ? ` · ${asset.galleryCount} imgs`
                        : asset.fileSize
                        ? ` · ${formatBytes(asset.fileSize)}`
                        : ''}
                    </span>
                    <span>Open Pack Page &rarr;</span>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

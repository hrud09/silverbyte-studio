'use client';

import React, { useState, useRef, useMemo } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Sparkles,
  Upload,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ExternalLink,
  RefreshCw,
  Trash2,
  Pause,
  Play,
  Package,
  Layers,
} from 'lucide-react';
import styles from './bulkImport.module.css';

const CATEGORIES = [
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

const CONCURRENCY = 3;

function extractItchUrlsClient(rawText) {
  const text = String(rawText || '');
  const matches =
    text.match(/https?:\/\/[a-z0-9-]+\.itch\.io\/[a-z0-9._~:/?#[\]@!$&'()*+,;=%-]+/gi) || [];
  const seen = new Set();
  const urls = [];
  let duplicatesRemoved = 0;

  for (const raw of matches) {
    const cleaned = raw.replace(/[),.;:!?'"\]>]+$/g, '');
    try {
      const parsed = new URL(cleaned);
      const firstSeg = parsed.pathname.split('/').filter(Boolean)[0];
      if (!firstSeg) continue;
      const projectUrl = `https://${parsed.hostname.toLowerCase()}/${firstSeg}`;
      if (seen.has(projectUrl)) {
        duplicatesRemoved += 1;
        continue;
      }
      seen.add(projectUrl);
      urls.push(projectUrl);
    } catch {
      // ignore invalid
    }
  }

  return { urls, duplicatesRemoved };
}

export default function BulkImportAssetsPage() {
  const [inputTab, setInputTab] = useState('paste'); // 'paste' | 'discover'
  const [rawText, setRawText] = useState('');
  const [discoverUrl, setDiscoverUrl] = useState('');
  const [discovering, setDiscovering] = useState(false);
  const [discoverNotice, setDiscoverNotice] = useState(null);

  const [checking, setChecking] = useState(false);
  const [existingPolicy, setExistingPolicy] = useState('skip'); // 'skip' | 'resync'
  const [defaultStatus, setDefaultStatus] = useState('PUBLISHED');

  // Queue items: { url, selected, existing, state, error, previewTitle, previewThumb, scraped, saved, category, status }
  // state: 'queued' | 'fetching' | 'ready' | 'saving' | 'imported' | 'skipped' | 'failed'
  const [queue, setQueue] = useState([]);
  const [running, setRunning] = useState(false);
  const [runPhase, setRunPhase] = useState(''); // 'fetch' | 'fast' | 'publish'
  const cancelRef = useRef(false);

  const [bulkCategory, setBulkCategory] = useState('2D');

  const parsedInput = useMemo(() => extractItchUrlsClient(rawText), [rawText]);

  const loadUrlsIntoQueue = async (entries) => {
    // entries: [{ url, previewTitle?, previewThumb?, previewPrice? }]
    if (!entries.length) return;
    setChecking(true);
    setDiscoverNotice(null);
    try {
      const urls = entries.map((e) => e.url);
      let existingMap = {};
      try {
        const res = await fetch('/api/assets-store/check-urls', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ urls }),
        });
        const json = await res.json();
        if (json?.success && json.data?.existing) {
          existingMap = json.data.existing;
        }
      } catch {
        // non-fatal
      }

      setQueue((prev) => {
        const prevMap = new Map(prev.map((item) => [item.url, item]));
        for (const entry of entries) {
          if (prevMap.has(entry.url)) continue;
          const existing = existingMap[entry.url] || null;
          prevMap.set(entry.url, {
            url: entry.url,
            selected: !existing || existingPolicy === 'resync',
            existing,
            state: 'queued',
            error: '',
            previewTitle: entry.previewTitle || existing?.title || entry.url.split('/').pop(),
            previewThumb: entry.previewThumb || '',
            previewPrice: entry.previewPrice || '',
            scraped: null,
            saved: null,
            category: existing?.category || '2D',
            status: existing?.status || defaultStatus,
          });
        }
        return [...prevMap.values()];
      });
    } finally {
      setChecking(false);
    }
  };

  const handleLoadFromPaste = async () => {
    if (!parsedInput.urls.length) return;
    await loadUrlsIntoQueue(parsedInput.urls.map((url) => ({ url })));
    setRawText('');
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      setRawText((prev) => (prev ? `${prev}\n${text}` : text));
    } finally {
      e.target.value = '';
    }
  };

  const handleDiscover = async () => {
    if (!discoverUrl.trim()) return;
    setDiscovering(true);
    setDiscoverNotice(null);
    try {
      const res = await fetch('/api/assets-store/discover-itch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: discoverUrl.trim() }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Could not discover links from that page');
      }
      const items = json.data?.items || [];
      if (items.length === 0) {
        setDiscoverNotice({
          type: 'error',
          message: 'No asset pack links were found on that itch.io page.',
        });
        return;
      }
      await loadUrlsIntoQueue(
        items.map((it) => ({
          url: it.url,
          previewTitle: it.title,
          previewThumb: it.thumbUrl,
          previewPrice: it.priceLabel,
        }))
      );
      setDiscoverNotice({
        type: 'success',
        message: `Discovered ${items.length} pack(s) from "${json.data.pageTitle}" and added them to your queue.`,
      });
    } catch (err) {
      setDiscoverNotice({ type: 'error', message: err.message || 'Discovery failed' });
    } finally {
      setDiscovering(false);
    }
  };

  const updateRow = (url, patch) => {
    setQueue((prev) =>
      prev.map((item) => (item.url === url ? { ...item, ...patch } : item))
    );
  };

  // Controlled-concurrency worker pool
  const runPool = async (items, workerFn) => {
    cancelRef.current = false;
    setRunning(true);
    let cursor = 0;

    const worker = async () => {
      while (cursor < items.length && !cancelRef.current) {
        const idx = cursor++;
        const item = items[idx];
        await workerFn(item);
      }
    };

    try {
      const workers = Array.from(
        { length: Math.min(CONCURRENCY, items.length) },
        () => worker()
      );
      await Promise.all(workers);
    } finally {
      setRunning(false);
      setRunPhase('');
    }
  };

  // Fetch metadata for queued/failed rows (mode: 'preview' or 'fast')
  const handleRunFetch = async (mode, onlyFailed = false) => {
    const targets = queue.filter((item) => {
      if (onlyFailed) return item.state === 'failed';
      return item.state === 'queued' || item.state === 'failed';
    });
    if (!targets.length) return;

    setRunPhase(mode === 'fast' ? 'fast' : 'fetch');
    await runPool(targets, async (item) => {
      if (item.existing && existingPolicy === 'skip') {
        updateRow(item.url, { state: 'skipped', selected: false, error: '' });
        return;
      }

      updateRow(item.url, { state: 'fetching', error: '' });
      try {
        const saveDirectly = mode === 'fast';
        const res = await fetch('/api/assets-store/import-itch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: item.url,
            save: saveDirectly,
            status: item.status || defaultStatus,
            assetId: saveDirectly && item.existing && existingPolicy === 'resync' ? item.existing.id : undefined,
          }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Fetch failed');
        }

        if (saveDirectly) {
          updateRow(item.url, {
            state: 'imported',
            saved: json.data,
            scraped: json.data,
            category: json.data.category || item.category,
            status: json.data.status || item.status,
            error: '',
          });
        } else {
          updateRow(item.url, {
            state: 'ready',
            selected: true,
            scraped: json.data,
            category: json.data.category || item.category,
            status: item.existing?.status || defaultStatus,
            error: '',
          });
        }
      } catch (err) {
        updateRow(item.url, {
          state: 'failed',
          error: err.message || 'Could not fetch itch.io page',
        });
      }
    });
  };

  // Publish all selected 'ready' rows from the Review Table
  const handlePublishSelected = async () => {
    const targets = queue.filter((item) => item.selected && item.state === 'ready' && item.scraped);
    if (!targets.length) return;

    setRunPhase('publish');
    await runPool(targets, async (item) => {
      updateRow(item.url, { state: 'saving', error: '' });
      try {
        const isResync = Boolean(item.existing && existingPolicy === 'resync');
        const endpoint = isResync
          ? `/api/assets-store/${item.existing.id}`
          : '/api/assets-store';
        const method = isResync ? 'PATCH' : 'POST';

        const payload = {
          ...item.scraped,
          category: item.category,
          status: item.status,
        };

        const res = await fetch(endpoint, {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Save failed');
        }
        updateRow(item.url, {
          state: 'imported',
          saved: json.data,
          error: '',
        });
      } catch (err) {
        updateRow(item.url, {
          state: 'failed',
          error: err.message || 'Could not save asset pack',
        });
      }
    });
  };

  const handleStop = () => {
    cancelRef.current = true;
  };

  const handleToggleAll = (checked) => {
    setQueue((prev) =>
      prev.map((item) =>
        item.state === 'imported' || item.state === 'skipped'
          ? item
          : { ...item, selected: checked }
      )
    );
  };

  const handleApplyBulkCategory = () => {
    setQueue((prev) =>
      prev.map((item) => (item.selected ? { ...item, category: bulkCategory } : item))
    );
  };

  const handleApplyBulkStatus = (nextStatus) => {
    setQueue((prev) =>
      prev.map((item) => (item.selected ? { ...item, status: nextStatus } : item))
    );
  };

  // Summary counts
  const counts = useMemo(() => {
    let queued = 0;
    let ready = 0;
    let selectedReady = 0;
    let imported = 0;
    let failed = 0;
    let skipped = 0;
    let active = 0;
    for (const item of queue) {
      if (item.state === 'queued') queued++;
      else if (item.state === 'ready') {
        ready++;
        if (item.selected) selectedReady++;
      } else if (item.state === 'imported') imported++;
      else if (item.state === 'failed') failed++;
      else if (item.state === 'skipped') skipped++;
      else if (item.state === 'fetching' || item.state === 'saving') active++;
    }
    const processed = ready + imported + failed + skipped;
    return { queued, ready, selectedReady, imported, failed, skipped, active, processed };
  }, [queue]);

  const progressPct = queue.length > 0 ? Math.round((counts.processed / queue.length) * 100) : 0;

  return (
    <div className={styles.page}>
      <div className={styles.topNav}>
        <Link href="/admin/assets" className={styles.backLink}>
          <ArrowLeft size={16} /> Back to Assets Store
        </Link>
        <a href="/assets-store" target="_blank" rel="noopener noreferrer" className={styles.btnSecondary}>
          View Public Storefront <ExternalLink size={14} />
        </a>
      </div>

      <div className={styles.header}>
        <h1>Bulk Import Asset Packs from itch.io</h1>
        <p>
          Paste dozens of itch.io links, drop a <code>.txt</code>/<code>.csv</code> file, or scan an
          itch.io creator profile / collection. Each pack is fetched concurrently, checked for
          duplicates, and turned into its own custom page on your site.
        </p>
      </div>

      {/* Step 1: Add Links */}
      <section className={styles.card}>
        <div className={styles.tabRow}>
          <button
            type="button"
            className={`${styles.tabBtn} ${inputTab === 'paste' ? styles.tabBtnActive : ''}`}
            onClick={() => setInputTab('paste')}
          >
            <Layers size={15} /> Paste Links / Upload File
          </button>
          <button
            type="button"
            className={`${styles.tabBtn} ${inputTab === 'discover' ? styles.tabBtnActive : ''}`}
            onClick={() => setInputTab('discover')}
          >
            <Search size={15} /> Discover from Creator Profile or Collection
          </button>
        </div>

        {inputTab === 'paste' ? (
          <div className={styles.inputSection}>
            <textarea
              className={styles.textarea}
              rows={5}
              placeholder={
                'Paste any itch.io links here (one per line, comma-separated, Markdown, or copied from a spreadsheet):\nhttps://creator.itch.io/pixel-ui-pack\nhttps://creator.itch.io/fantasy-tileset\nhttps://creator.itch.io/retro-sfx-bundle'
              }
              value={rawText}
              onChange={(e) => setRawText(e.target.value)}
              disabled={checking || running}
            />
            <div className={styles.inputFooter}>
              <div className={styles.inputStats}>
                <label className={styles.uploadChip}>
                  <Upload size={14} /> Load .txt / .csv
                  <input
                    type="file"
                    accept=".txt,.csv,.md"
                    onChange={handleFileUpload}
                    style={{ display: 'none' }}
                  />
                </label>
                {parsedInput.urls.length > 0 && (
                  <span className={styles.detectedPill}>
                    {parsedInput.urls.length} unique itch.io{' '}
                    {parsedInput.urls.length === 1 ? 'link' : 'links'} detected
                    {parsedInput.duplicatesRemoved > 0
                      ? ` · ${parsedInput.duplicatesRemoved} duplicate(s) ignored`
                      : ''}
                  </span>
                )}
              </div>

              <button
                type="button"
                className={styles.btnPrimary}
                disabled={parsedInput.urls.length === 0 || checking || running}
                onClick={handleLoadFromPaste}
              >
                {checking ? <Loader2 size={15} className={styles.spin} /> : <Play size={15} />}
                {checking ? 'Checking duplicates...' : `Add ${parsedInput.urls.length || ''} to Queue`}
              </button>
            </div>
          </div>
        ) : (
          <div className={styles.inputSection}>
            <div className={styles.discoverRow}>
              <input
                type="url"
                className={styles.urlInput}
                placeholder="https://yourname.itch.io  or  https://itch.io/c/12345/my-assets"
                value={discoverUrl}
                onChange={(e) => setDiscoverUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleDiscover();
                  }
                }}
                disabled={discovering || running}
              />
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={handleDiscover}
                disabled={!discoverUrl.trim() || discovering || running}
              >
                {discovering ? <Loader2 size={15} className={styles.spin} /> : <Search size={15} />}
                {discovering ? 'Scanning page...' : 'Discover Packs'}
              </button>
            </div>
            <p className={styles.hint}>
              Works with any public itch.io creator homepage or collection URL — finds all listed
              asset packs and loads them into the queue below.
            </p>
            {discoverNotice && (
              <div
                className={`${styles.notice} ${
                  discoverNotice.type === 'success' ? styles.noticeSuccess : styles.noticeError
                }`}
              >
                {discoverNotice.type === 'success' ? (
                  <CheckCircle2 size={16} />
                ) : (
                  <AlertCircle size={16} />
                )}
                <span>{discoverNotice.message}</span>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 2: Queue & Review Table */}
      {queue.length > 0 && (
        <section className={styles.card}>
          <div className={styles.queueHeader}>
            <div>
              <h2>Import Queue ({queue.length})</h2>
              <p className={styles.queueSub}>
                {counts.imported} imported · {counts.ready} ready to publish · {counts.queued}{' '}
                queued
                {counts.skipped > 0 ? ` · ${counts.skipped} skipped` : ''}
                {counts.failed > 0 ? ` · ${counts.failed} failed` : ''}
              </p>
            </div>

            <div className={styles.queueControls}>
              <select
                className={styles.select}
                value={existingPolicy}
                onChange={(e) => setExistingPolicy(e.target.value)}
                disabled={running}
                title="How to handle links already in your Assets Store"
              >
                <option value="skip">Existing: Skip duplicates</option>
                <option value="resync">Existing: Re-sync &amp; update</option>
              </select>

              <select
                className={styles.select}
                value={defaultStatus}
                onChange={(e) => setDefaultStatus(e.target.value)}
                disabled={running}
                title="Default status for new imports"
              >
                <option value="PUBLISHED">Default: Published</option>
                <option value="DRAFT">Default: Draft</option>
              </select>

              {running ? (
                <button type="button" className={styles.btnDanger} onClick={handleStop}>
                  <Pause size={15} /> Stop
                </button>
              ) : (
                <>
                  {counts.queued > 0 && (
                    <>
                      <button
                        type="button"
                        className={styles.btnSecondary}
                        onClick={() => handleRunFetch('preview')}
                      >
                        Fetch &amp; Review ({counts.queued})
                      </button>
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={() => handleRunFetch('fast')}
                      >
                        <Sparkles size={15} /> One-Click Import All ({counts.queued})
                      </button>
                    </>
                  )}
                  {counts.failed > 0 && (
                    <button
                      type="button"
                      className={styles.btnSecondary}
                      onClick={() => handleRunFetch('preview', true)}
                    >
                      <RefreshCw size={14} /> Retry Failed ({counts.failed})
                    </button>
                  )}
                  <button
                    type="button"
                    className={styles.btnGhost}
                    onClick={() => setQueue([])}
                  >
                    Clear Queue
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Progress Bar */}
          {(running || counts.processed > 0) && (
            <div className={styles.progressWrap}>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${progressPct}%` }} />
              </div>
              <span className={styles.progressLabel}>
                {running
                  ? `${runPhase === 'publish' ? 'Saving' : 'Fetching'}… ${counts.processed}/${queue.length} (${progressPct}%)`
                  : `${counts.processed}/${queue.length} processed (${progressPct}%)`}
              </span>
            </div>
          )}

          {/* Bulk Edit Toolbar for Ready Rows */}
          {counts.ready > 0 && !running && (
            <div className={styles.bulkBar}>
              <div className={styles.bulkBarLeft}>
                <button
                  type="button"
                  className={styles.btnTiny}
                  onClick={() => handleToggleAll(true)}
                >
                  Select All
                </button>
                <button
                  type="button"
                  className={styles.btnTiny}
                  onClick={() => handleToggleAll(false)}
                >
                  None
                </button>

                <span className={styles.bulkDivider} />

                <select
                  className={styles.selectSmall}
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className={styles.btnTiny}
                  onClick={handleApplyBulkCategory}
                >
                  Set Category
                </button>

                <button
                  type="button"
                  className={styles.btnTiny}
                  onClick={() => handleApplyBulkStatus('PUBLISHED')}
                >
                  All Published
                </button>
                <button
                  type="button"
                  className={styles.btnTiny}
                  onClick={() => handleApplyBulkStatus('DRAFT')}
                >
                  All Draft
                </button>
              </div>

              <button
                type="button"
                className={styles.btnPrimary}
                disabled={counts.selectedReady === 0}
                onClick={handlePublishSelected}
              >
                <Sparkles size={15} /> Publish Selected ({counts.selectedReady})
              </button>
            </div>
          )}

          {/* Queue Table */}
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th style={{ width: 36 }}>
                    <input
                      type="checkbox"
                      aria-label="Select all"
                      checked={
                        queue.some((i) => i.state === 'ready') &&
                        queue.filter((i) => i.state === 'ready').every((i) => i.selected)
                      }
                      onChange={(e) => handleToggleAll(e.target.checked)}
                    />
                  </th>
                  <th>Asset Pack</th>
                  <th>Category</th>
                  <th>Price</th>
                  <th>Graphics</th>
                  <th>Status</th>
                  <th>State</th>
                  <th style={{ width: 44 }} />
                </tr>
              </thead>
              <tbody>
                {queue.map((item) => {
                  const title = item.scraped?.title || item.previewTitle;
                  const thumb = item.scraped?.thumbnailUrl || item.previewThumb;
                  const price = item.scraped?.priceLabel || item.previewPrice || '—';
                  const galleryCount = item.scraped?.gallery?.length || 0;
                  const pageUrl =
                    item.saved?.pageUrl ||
                    (item.saved?.slug ? `/assets-store/${item.saved.slug}` : item.existing?.pageUrl);

                  return (
                    <tr key={item.url}>
                      <td>
                        <input
                          type="checkbox"
                          checked={item.selected}
                          disabled={
                            running ||
                            item.state === 'imported' ||
                            item.state === 'skipped'
                          }
                          onChange={(e) =>
                            updateRow(item.url, { selected: e.target.checked })
                          }
                        />
                      </td>
                      <td>
                        <div className={styles.packCell}>
                          {thumb ? (
                            <img src={thumb} alt="" className={styles.thumb} />
                          ) : (
                            <div className={styles.thumbFallback}>
                              <Package size={16} />
                            </div>
                          )}
                          <div className={styles.packText}>
                            <div className={styles.packTitle}>
                              {title}
                              {item.existing && (
                                <span className={styles.existingTag}>Already in Store</span>
                              )}
                            </div>
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className={styles.packUrl}
                            >
                              {item.url}
                            </a>
                          </div>
                        </div>
                      </td>
                      <td>
                        <select
                          className={styles.selectSmall}
                          value={item.category}
                          disabled={running || item.state === 'imported'}
                          onChange={(e) =>
                            updateRow(item.url, { category: e.target.value })
                          }
                        >
                          {CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <span className={styles.priceText}>{price}</span>
                      </td>
                      <td>
                        {galleryCount > 0 ? (
                          <span className={styles.galleryBadge}>{galleryCount} imgs</span>
                        ) : (
                          <span className={styles.muted}>—</span>
                        )}
                      </td>
                      <td>
                        <select
                          className={styles.selectSmall}
                          value={item.status}
                          disabled={running || item.state === 'imported'}
                          onChange={(e) =>
                            updateRow(item.url, { status: e.target.value })
                          }
                        >
                          <option value="PUBLISHED">Published</option>
                          <option value="DRAFT">Draft</option>
                        </select>
                      </td>
                      <td>
                        <div className={styles.stateCell}>
                          {item.state === 'queued' && (
                            <span className={`${styles.pill} ${styles.pillQueued}`}>Queued</span>
                          )}
                          {(item.state === 'fetching' || item.state === 'saving') && (
                            <span className={`${styles.pill} ${styles.pillWorking}`}>
                              <Loader2 size={12} className={styles.spin} />
                              {item.state === 'fetching' ? 'Fetching...' : 'Saving...'}
                            </span>
                          )}
                          {item.state === 'ready' && (
                            <span className={`${styles.pill} ${styles.pillReady}`}>Ready</span>
                          )}
                          {item.state === 'imported' && (
                            <div className={styles.importedWrap}>
                              <span className={`${styles.pill} ${styles.pillImported}`}>
                                <CheckCircle2 size={12} /> Imported
                              </span>
                              {pageUrl && (
                                <a
                                  href={pageUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className={styles.viewPageLink}
                                >
                                  View Page ↗
                                </a>
                              )}
                            </div>
                          )}
                          {item.state === 'skipped' && (
                            <span className={`${styles.pill} ${styles.pillSkipped}`}>Skipped</span>
                          )}
                          {item.state === 'failed' && (
                            <span
                              className={`${styles.pill} ${styles.pillFailed}`}
                              title={item.error}
                            >
                              Failed: {item.error.slice(0, 40)}
                            </span>
                          )}
                        </div>
                      </td>
                      <td>
                        <button
                          type="button"
                          className={styles.iconBtn}
                          title="Remove from queue"
                          disabled={running}
                          onClick={() =>
                            setQueue((prev) => prev.filter((i) => i.url !== item.url))
                          }
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

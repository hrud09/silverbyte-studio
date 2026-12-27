'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  Package,
  Plus,
  ExternalLink,
  Upload,
  Link2,
  Pencil,
  Trash2,
  X,
  Image as ImageIcon,
  Sparkles,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Layers,
  Eye,
} from 'lucide-react';
import { uploadFileWithProgress } from '@/lib/uploadClient';
import styles from './assets.module.css';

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

const EMPTY_FORM = {
  title: '',
  category: '2D',
  pricing: 'FREE',
  priceLabel: 'Free',
  summary: '',
  details: '',
  richHtml: '',
  tags: '',
  version: '1.0',
  license: 'CC0 / Commercial OK',
  thumbnailUrl: '',
  bannerUrl: '',
  gallery: [],
  itchMeta: {},
  deliveryType: 'R2_UPLOAD',
  filePath: '',
  fileName: '',
  fileSize: 0,
  externalUrl: '',
  status: 'PUBLISHED',
};

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${val.toFixed(val >= 10 || idx === 0 ? 0 : 1)} ${units[idx]}`;
}

function isItchUrl(url) {
  return /itch\.io/i.test(String(url || ''));
}

export default function AdminAssetsStorePage() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [pricingFilter, setPricingFilter] = useState('ALL');

  // Quick itch.io importer state
  const [batchMode, setBatchMode] = useState(false);
  const [itchInput, setItchInput] = useState('');
  const [importStatus, setImportStatus] = useState('PUBLISHED');
  const [importing, setImporting] = useState(false);
  const [importNotice, setImportNotice] = useState(null); // { type: 'success'|'error', message, pageUrl? }
  const [syncingId, setSyncingId] = useState(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');
  const [modalItchUrl, setModalItchUrl] = useState('');
  const [modalFetching, setModalFetching] = useState(false);
  const [newGalleryUrl, setNewGalleryUrl] = useState('');

  const [assetUploadPct, setAssetUploadPct] = useState(null);
  const [thumbUploadPct, setThumbUploadPct] = useState(null);

  const loadAssets = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/assets-store?all=1', { cache: 'no-store' });
      const json = await res.json();
      if (json?.success && Array.isArray(json.data)) {
        setAssets(json.data);
      }
    } catch (err) {
      console.error('Failed to load assets:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAssets();
  }, [loadAssets]);

  const openCreateModal = (prefill = null) => {
    setEditingId(null);
    setForm(prefill ? { ...EMPTY_FORM, ...prefill } : EMPTY_FORM);
    setModalItchUrl(prefill?.externalUrl || '');
    setNewGalleryUrl('');
    setFormError('');
    setAssetUploadPct(null);
    setThumbUploadPct(null);
    setModalOpen(true);
  };

  const openEditModal = (asset) => {
    setEditingId(asset.id);
    setForm({
      title: asset.title || '',
      category: asset.category || '2D',
      pricing: asset.pricing || 'FREE',
      priceLabel: asset.priceLabel || (asset.pricing === 'PAID' ? '$9' : 'Free'),
      summary: asset.summary || '',
      details: asset.details || '',
      richHtml: asset.richHtml || '',
      tags: asset.tags || '',
      version: asset.version || '1.0',
      license: asset.license || '',
      thumbnailUrl: asset.thumbnailUrl || '',
      bannerUrl: asset.bannerUrl || '',
      gallery: Array.isArray(asset.gallery) ? asset.gallery : [],
      itchMeta: asset.itchMeta && typeof asset.itchMeta === 'object' ? asset.itchMeta : {},
      deliveryType: asset.deliveryType || 'R2_UPLOAD',
      filePath: asset.filePath || '',
      fileName: asset.fileName || '',
      fileSize: asset.fileSize || 0,
      externalUrl: asset.externalUrl || '',
      status: asset.status || 'PUBLISHED',
    });
    setModalItchUrl(isItchUrl(asset.externalUrl) ? asset.externalUrl : '');
    setNewGalleryUrl('');
    setFormError('');
    setAssetUploadPct(null);
    setThumbUploadPct(null);
    setModalOpen(true);
  };

  // Quick bar: One-click import & save (single or batch)
  const handleQuickImport = async (mode) => {
    setImportNotice(null);
    const raw = itchInput.trim();
    if (!raw) {
      setImportNotice({ type: 'error', message: 'Paste at least one itch.io asset pack URL first.' });
      return;
    }

    setImporting(true);
    try {
      if (batchMode || raw.includes('\n')) {
        const urls = raw
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const res = await fetch('/api/assets-store/import-itch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ urls, save: true, status: importStatus }),
        });
        const json = await res.json();
        if (!res.ok || !json?.success) {
          throw new Error(json?.error || 'Batch import failed');
        }
        const okCount = json.data?.imported?.length || 0;
        const failCount = json.data?.failed?.length || 0;
        setItchInput('');
        await loadAssets();
        setImportNotice({
          type: okCount > 0 ? 'success' : 'error',
          message:
            failCount > 0
              ? `Imported ${okCount} pack(s). ${failCount} failed (${json.data.failed[0]?.error || 'check URL'}).`
              : `Imported ${okCount} asset pack(s) from itch.io and generated their store pages!`,
        });
        return;
      }

      // Single URL: either preview in modal OR one-click publish
      const saveDirectly = mode === 'save';
      const res = await fetch('/api/assets-store/import-itch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: raw, save: saveDirectly, status: importStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Could not fetch itch.io page');
      }

      if (saveDirectly) {
        const created = json.data;
        setItchInput('');
        await loadAssets();
        setImportNotice({
          type: 'success',
          message: `Created "${created.title}" with ${(created.gallery || []).length} graphics!`,
          pageUrl: created.pageUrl || `/assets-store/${created.slug}`,
        });
      } else {
        openCreateModal({ ...json.data, status: importStatus });
      }
    } catch (err) {
      setImportNotice({ type: 'error', message: err.message || 'Import failed' });
    } finally {
      setImporting(false);
    }
  };

  // Re-sync an existing itch.io asset directly from the table
  const handleResyncRow = async (asset) => {
    if (!asset.externalUrl || !isItchUrl(asset.externalUrl)) return;
    setSyncingId(asset.id);
    setImportNotice(null);
    try {
      const res = await fetch('/api/assets-store/import-itch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: asset.externalUrl, assetId: asset.id, save: true }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Re-sync failed');
      }
      await loadAssets();
      setImportNotice({
        type: 'success',
        message: `Synced "${json.data.title}" from itch.io (price, description & ${(json.data.gallery || []).length} graphics updated).`,
        pageUrl: json.data.pageUrl,
      });
    } catch (err) {
      setImportNotice({ type: 'error', message: err.message || 'Failed to sync from itch.io' });
    } finally {
      setSyncingId(null);
    }
  };

  // Fetch inside the Create/Edit modal
  const handleModalItchFetch = async () => {
    const targetUrl = (modalItchUrl || form.externalUrl || '').trim();
    if (!targetUrl) {
      setFormError('Paste an itch.io URL to fetch its details.');
      return;
    }
    setFormError('');
    setModalFetching(true);
    try {
      const res = await fetch('/api/assets-store/import-itch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetUrl, save: false }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Could not fetch itch.io page');
      }
      const d = json.data;
      setForm((prev) => ({
        ...prev,
        title: d.title || prev.title,
        category: d.category || prev.category,
        pricing: d.pricing || prev.pricing,
        priceLabel: d.priceLabel || prev.priceLabel,
        summary: d.summary || prev.summary,
        details: d.details || prev.details,
        richHtml: d.richHtml || prev.richHtml,
        tags: d.tags || prev.tags,
        version: d.version || prev.version,
        license: d.license || prev.license,
        thumbnailUrl: d.thumbnailUrl || prev.thumbnailUrl,
        bannerUrl: d.bannerUrl || prev.bannerUrl,
        gallery: Array.isArray(d.gallery) ? d.gallery : prev.gallery,
        itchMeta: d.itchMeta || prev.itchMeta,
        deliveryType: 'EXTERNAL_URL',
        externalUrl: d.externalUrl || targetUrl,
      }));
    } catch (err) {
      setFormError(err.message || 'Could not fetch from itch.io');
    } finally {
      setModalFetching(false);
    }
  };

  const handlePricingChange = (nextPricing) => {
    setForm((prev) => ({
      ...prev,
      pricing: nextPricing,
      priceLabel:
        nextPricing === 'FREE'
          ? 'Free'
          : prev.priceLabel === 'Free' || !prev.priceLabel
          ? '$9'
          : prev.priceLabel,
      deliveryType: nextPricing === 'PAID' ? 'EXTERNAL_URL' : prev.deliveryType,
    }));
  };

  const handleAssetFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setAssetUploadPct(1);
    try {
      const baseName = form.title
        ? `${form.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${form.version || '1-0'}`
        : undefined;
      const result = await uploadFileWithProgress({
        file,
        folder: 'assets-store',
        baseName,
        onProgress: (pct) => setAssetUploadPct(pct),
      });
      setForm((prev) => ({
        ...prev,
        deliveryType: 'R2_UPLOAD',
        filePath: result.key || result.url,
        fileName: result.fileName || file.name,
        fileSize: result.size || file.size,
      }));
      setAssetUploadPct(100);
    } catch (err) {
      setFormError(err.message || 'Asset upload failed');
      setAssetUploadPct(null);
    } finally {
      e.target.value = '';
    }
  };

  const handleThumbnailUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormError('');
    setThumbUploadPct(1);
    try {
      const result = await uploadFileWithProgress({
        file,
        folder: 'assets-thumbnails',
        onProgress: (pct) => setThumbUploadPct(pct),
      });
      setForm((prev) => ({
        ...prev,
        thumbnailUrl: result.url,
      }));
      setThumbUploadPct(100);
    } catch (err) {
      setFormError(err.message || 'Thumbnail upload failed');
      setThumbUploadPct(null);
    } finally {
      e.target.value = '';
    }
  };

  const handleAddGalleryUrl = () => {
    const url = newGalleryUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) return;
    setForm((prev) => ({
      ...prev,
      gallery: [...(prev.gallery || []), { url, thumbUrl: url, alt: prev.title || '' }],
    }));
    setNewGalleryUrl('');
  };

  const handleRemoveGalleryIndex = (idx) => {
    setForm((prev) => ({
      ...prev,
      gallery: (prev.gallery || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError('');
    if (!form.title.trim()) {
      setFormError('Title is required.');
      return;
    }
    if (form.deliveryType === 'EXTERNAL_URL' && !form.externalUrl.trim()) {
      setFormError('Please enter the itch.io or external URL.');
      return;
    }
    if (form.deliveryType === 'R2_UPLOAD' && !form.filePath.trim()) {
      setFormError('Please upload an asset file to Cloudflare R2 (or switch to External URL).');
      return;
    }

    setSaving(true);
    try {
      const url = editingId ? `/api/assets-store/${editingId}` : '/api/assets-store';
      const method = editingId ? 'PATCH' : 'POST';
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to save asset');
      }
      setModalOpen(false);
      await loadAssets();
    } catch (err) {
      setFormError(err.message || 'Failed to save asset');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (asset) => {
    if (!window.confirm(`Delete "${asset.title}"? This cannot be undone.`)) return;
    try {
      const res = await fetch(`/api/assets-store/${asset.id}`, { method: 'DELETE' });
      const json = await res.json();
      if (res.ok && json?.success) {
        setAssets((prev) => prev.filter((item) => item.id !== asset.id));
      }
    } catch (err) {
      console.error('Delete failed:', err);
    }
  };

  const filtered = assets.filter((item) => {
    if (categoryFilter !== 'ALL' && item.category !== categoryFilter) return false;
    if (pricingFilter !== 'ALL' && item.pricing !== pricingFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const hay = `${item.title} ${item.summary} ${item.tags} ${item.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <h1>Assets Store</h1>
          <p>
            Paste an itch.io link to auto-fetch graphics, descriptions, files &amp; build a custom
            asset pack page on your site — or upload free packs directly to Cloudflare R2.
          </p>
        </div>
        <div className={styles.headerActions}>
          <a href="/assets-store" target="_blank" rel="noopener noreferrer" className={styles.btnSecondary}>
            View Storefront <ExternalLink size={15} />
          </a>
          <Link href="/admin/assets/bulk-import" className={styles.btnSecondary}>
            <Layers size={15} /> Bulk Import
          </Link>
          <button type="button" className={styles.btnPrimary} onClick={() => openCreateModal()}>
            <Plus size={16} /> Add Manually
          </button>
        </div>
      </div>

      {/* Quick itch.io Auto-Importer */}
      <section className={styles.itchCard}>
        <div className={styles.itchCardTop}>
          <div className={styles.itchCardHeading}>
            <span className={styles.itchIconBadge}>
              <Sparkles size={18} />
            </span>
            <div>
              <h2>Import Asset Pack from itch.io</h2>
              <p>
                Drop any itch.io page link — we automatically pull the cover, screenshots, rich
                description, pricing, license, tags &amp; file list and design its own page on your
                site.
              </p>
            </div>
          </div>
          <button
            type="button"
            className={styles.batchToggle}
            onClick={() => setBatchMode((b) => !b)}
          >
            <Layers size={14} /> {batchMode ? 'Single Link Mode' : 'Batch Import Links'}
          </button>
        </div>

        <div className={styles.itchInputRow}>
          {batchMode ? (
            <textarea
              className={styles.itchTextarea}
              rows={3}
              placeholder={
                'Paste multiple itch.io links (one per line):\nhttps://silverbytestudio.itch.io/pack-one\nhttps://silverbytestudio.itch.io/pack-two'
              }
              value={itchInput}
              onChange={(e) => setItchInput(e.target.value)}
              disabled={importing}
            />
          ) : (
            <input
              type="url"
              className={styles.itchUrlInput}
              placeholder="https://yourname.itch.io/your-asset-pack"
              value={itchInput}
              onChange={(e) => setItchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleQuickImport('save');
                }
              }}
              disabled={importing}
            />
          )}

          <div className={styles.itchControls}>
            <select
              className={styles.select}
              value={importStatus}
              onChange={(e) => setImportStatus(e.target.value)}
              disabled={importing}
              aria-label="Import status"
            >
              <option value="PUBLISHED">Publish Immediately</option>
              <option value="DRAFT">Save as Draft</option>
            </select>

            {!batchMode && (
              <button
                type="button"
                className={styles.btnSecondary}
                onClick={() => handleQuickImport('preview')}
                disabled={importing}
              >
                Fetch &amp; Review
              </button>
            )}

            <button
              type="button"
              className={styles.btnPrimary}
              onClick={() => handleQuickImport('save')}
              disabled={importing}
            >
              <Sparkles size={15} />
              {importing
                ? 'Fetching from itch.io...'
                : batchMode
                ? 'Import All Packs'
                : 'Auto-Import & Build Page'}
            </button>
          </div>
        </div>

        {importNotice && (
          <div
            className={`${styles.importNotice} ${
              importNotice.type === 'success' ? styles.importNoticeSuccess : styles.importNoticeError
            }`}
          >
            {importNotice.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>{importNotice.message}</span>
            {importNotice.pageUrl && (
              <a
                href={importNotice.pageUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.noticeLink}
              >
                Open Asset Page <ExternalLink size={13} />
              </a>
            )}
          </div>
        )}
      </section>

      <div className={styles.filters}>
        <input
          type="search"
          className={styles.searchInput}
          placeholder="Search assets by title, tag, or description..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.select}
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
        >
          <option value="ALL">All Categories</option>
          {CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          className={styles.select}
          value={pricingFilter}
          onChange={(e) => setPricingFilter(e.target.value)}
        >
          <option value="ALL">All Pricing</option>
          <option value="FREE">Free</option>
          <option value="PAID">Paid</option>
        </select>
      </div>

      <div className={styles.tableWrap}>
        {loading ? (
          <div className={styles.emptyState}>Loading assets...</div>
        ) : filtered.length === 0 ? (
          <div className={styles.emptyState}>
            <Package size={36} strokeWidth={1.6} />
            <h3>No assets yet</h3>
            <p>
              Paste an itch.io link above to auto-generate your first asset pack page, or add one
              manually.
            </p>
            <button type="button" className={styles.btnPrimary} onClick={() => openCreateModal()}>
              <Plus size={16} /> Add Your First Asset
            </button>
          </div>
        ) : (
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Asset</th>
                <th>Category</th>
                <th>Pricing</th>
                <th>Source / Graphics</th>
                <th>Status</th>
                <th>Clicks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((asset) => {
                const galleryCount = Array.isArray(asset.gallery) ? asset.gallery.length : 0;
                const fromItch = isItchUrl(asset.externalUrl);
                return (
                  <tr key={asset.id}>
                    <td>
                      <div className={styles.assetCell}>
                        {asset.thumbnailUrl ? (
                          <img src={asset.thumbnailUrl} alt="" className={styles.thumb} />
                        ) : (
                          <div className={styles.thumbPlaceholder}>
                            <Package size={18} />
                          </div>
                        )}
                        <div>
                          <div className={styles.assetTitle}>{asset.title}</div>
                          <div className={styles.assetMeta}>
                            v{asset.version || '1.0'}
                            {asset.fileSize ? ` · ${formatBytes(asset.fileSize)}` : ''}
                            {asset.itchMeta?.authorName ? ` · by ${asset.itchMeta.authorName}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>{asset.category}</td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          asset.pricing === 'PAID' ? styles.badgePaid : styles.badgeFree
                        }`}
                      >
                        {asset.priceLabel || (asset.pricing === 'PAID' ? 'Paid' : 'Free')}
                      </span>
                    </td>
                    <td>
                      <div className={styles.sourceCell}>
                        <span>{fromItch ? 'itch.io' : asset.deliveryType === 'EXTERNAL_URL' ? 'External' : 'Cloudflare R2'}</span>
                        {galleryCount > 0 && (
                          <span className={styles.galleryPill}>{galleryCount} imgs</span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span
                        className={`${styles.badge} ${
                          asset.status === 'PUBLISHED' ? styles.badgePublished : styles.badgeDraft
                        }`}
                      >
                        {asset.status}
                      </span>
                    </td>
                    <td>{asset.downloads || 0}</td>
                    <td>
                      <div className={styles.rowActions}>
                        <a
                          href={`/assets-store/${asset.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={styles.iconBtn}
                          title="View Asset Pack Page"
                        >
                          <Eye size={15} />
                        </a>
                        {fromItch && (
                          <button
                            type="button"
                            className={styles.iconBtn}
                            title="Re-sync latest data & graphics from itch.io"
                            disabled={syncingId === asset.id}
                            onClick={() => handleResyncRow(asset)}
                          >
                            <RefreshCw
                              size={15}
                              className={syncingId === asset.id ? styles.spin : ''}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          className={styles.iconBtn}
                          title="Edit"
                          onClick={() => openEditModal(asset)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          className={`${styles.iconBtn} ${styles.iconBtnDanger}`}
                          title="Delete"
                          onClick={() => handleDelete(asset)}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className={styles.modalOverlay} onClick={() => !saving && setModalOpen(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>{editingId ? 'Edit Asset Pack' : 'Add New Asset Pack'}</h2>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {/* In-modal itch.io Auto-Fill Strip */}
            <div className={styles.modalItchBox}>
              <label>Auto-fill / Re-sync from itch.io URL</label>
              <div className={styles.modalItchRow}>
                <input
                  type="url"
                  placeholder="https://creator.itch.io/asset-pack"
                  value={modalItchUrl}
                  onChange={(e) => setModalItchUrl(e.target.value)}
                  disabled={modalFetching}
                />
                <button
                  type="button"
                  className={styles.btnPrimary}
                  onClick={handleModalItchFetch}
                  disabled={modalFetching}
                >
                  <Sparkles size={14} />
                  {modalFetching ? 'Fetching...' : 'Fetch Details'}
                </button>
              </div>
            </div>

            <form onSubmit={handleSave} className={styles.formGrid}>
              {formError && <div className={`${styles.errorBanner} ${styles.fullWidth}`}>{formError}</div>}

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g., Tactile RPG UI Pack"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>

              <div className={styles.field}>
                <label>Category</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                >
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className={styles.field}>
                <label>Status</label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="PUBLISHED">Published</option>
                  <option value="DRAFT">Draft (Hidden)</option>
                </select>
              </div>

              <div className={styles.field}>
                <label>Pricing</label>
                <select
                  value={form.pricing}
                  onChange={(e) => handlePricingChange(e.target.value)}
                >
                  <option value="FREE">Free</option>
                  <option value="PAID">Paid</option>
                </select>
              </div>

              <div className={styles.field}>
                <label>Price Label</label>
                <input
                  type="text"
                  placeholder={form.pricing === 'PAID' ? '$9' : 'Free'}
                  value={form.priceLabel}
                  onChange={(e) => setForm({ ...form, priceLabel: e.target.value })}
                />
              </div>

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Delivery Method</label>
                <div className={styles.modeTabs}>
                  <button
                    type="button"
                    className={`${styles.modeTab} ${
                      form.deliveryType === 'R2_UPLOAD' ? styles.modeTabActive : ''
                    }`}
                    onClick={() => setForm({ ...form, deliveryType: 'R2_UPLOAD' })}
                  >
                    <Upload size={15} /> Upload to Cloudflare R2
                  </button>
                  <button
                    type="button"
                    className={`${styles.modeTab} ${
                      form.deliveryType === 'EXTERNAL_URL' ? styles.modeTabActive : ''
                    }`}
                    onClick={() => setForm({ ...form, deliveryType: 'EXTERNAL_URL' })}
                  >
                    <Link2 size={15} /> itch.io / External URL
                  </button>
                </div>
              </div>

              {form.deliveryType === 'R2_UPLOAD' ? (
                <div className={`${styles.field} ${styles.fullWidth}`}>
                  <label>Asset File (Cloudflare R2)</label>
                  <div className={styles.uploadBox}>
                    <div className={styles.uploadRow}>
                      <input type="file" onChange={handleAssetFileUpload} />
                    </div>
                    {assetUploadPct !== null && (
                      <div className={styles.progressTrack}>
                        <div className={styles.progressFill} style={{ width: `${assetUploadPct}%` }} />
                      </div>
                    )}
                    {form.filePath && (
                      <div className={styles.hint}>
                        Uploaded: <strong>{form.fileName || form.filePath}</strong>{' '}
                        {form.fileSize ? `(${formatBytes(form.fileSize)})` : ''}
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className={`${styles.field} ${styles.fullWidth}`}>
                  <label>itch.io / External URL *</label>
                  <input
                    type="url"
                    placeholder="https://silverbytestudio.itch.io/your-asset-pack"
                    value={form.externalUrl}
                    onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                  />
                  <span className={styles.hint}>
                    Buy / download CTA on your asset pack page links directly here.
                  </span>
                </div>
              )}

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Cover / Thumbnail Image (Upload to R2 or auto-filled from itch.io)</label>
                <div className={styles.uploadBox}>
                  <div className={styles.uploadRow}>
                    <ImageIcon size={16} />
                    <input type="file" accept="image/*" onChange={handleThumbnailUpload} />
                    {form.thumbnailUrl && (
                      <img src={form.thumbnailUrl} alt="Cover preview" className={styles.coverPreview} />
                    )}
                  </div>
                  {thumbUploadPct !== null && (
                    <div className={styles.progressTrack}>
                      <div className={styles.progressFill} style={{ width: `${thumbUploadPct}%` }} />
                    </div>
                  )}
                  <input
                    type="url"
                    placeholder="https://... (auto-filled on fetch/upload or paste image URL)"
                    value={form.thumbnailUrl}
                    onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                  />
                </div>
              </div>

              {/* Gallery Screenshots */}
              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>
                  Showcase Graphics &amp; Screenshots ({(form.gallery || []).length})
                </label>
                {(form.gallery || []).length > 0 && (
                  <div className={styles.galleryGrid}>
                    {form.gallery.map((img, idx) => (
                      <div key={`${img.url}-${idx}`} className={styles.galleryItem}>
                        <img src={img.thumbUrl || img.url} alt={img.alt || ''} />
                        <button
                          type="button"
                          className={styles.galleryRemove}
                          onClick={() => handleRemoveGalleryIndex(idx)}
                          title="Remove graphic"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className={styles.galleryAddRow}>
                  <input
                    type="url"
                    placeholder="Add extra screenshot/GIF URL..."
                    value={newGalleryUrl}
                    onChange={(e) => setNewGalleryUrl(e.target.value)}
                  />
                  <button
                    type="button"
                    className={styles.btnSecondary}
                    onClick={handleAddGalleryUrl}
                  >
                    Add Image
                  </button>
                </div>
              </div>

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Short Summary</label>
                <input
                  type="text"
                  placeholder="One-line overview shown on the store card & hero"
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <div className={styles.labelRow}>
                  <label>Full Details / What&apos;s Included</label>
                  {form.richHtml && (
                    <span className={styles.richBadge}>
                      Rich itch.io layout active
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, richHtml: '' })}
                        title="Switch to plain text details below"
                      >
                        Use plain text instead
                      </button>
                    </span>
                  )}
                </div>
                <textarea
                  placeholder="Describe contents, file formats, engine compatibility, setup notes..."
                  value={form.details}
                  onChange={(e) => setForm({ ...form, details: e.target.value })}
                />
              </div>

              <div className={styles.field}>
                <label>Tags (comma-separated)</label>
                <input
                  type="text"
                  placeholder="Unity, Godot, PNG, SVG"
                  value={form.tags}
                  onChange={(e) => setForm({ ...form, tags: e.target.value })}
                />
              </div>

              <div className={styles.field}>
                <label>Version</label>
                <input
                  type="text"
                  placeholder="1.0"
                  value={form.version}
                  onChange={(e) => setForm({ ...form, version: e.target.value })}
                />
              </div>

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>License</label>
                <input
                  type="text"
                  placeholder="e.g., CC0 / MIT / Commercial License"
                  value={form.license}
                  onChange={(e) => setForm({ ...form, license: e.target.value })}
                />
              </div>

              <div className={`${styles.modalFooter} ${styles.fullWidth}`}>
                <button
                  type="button"
                  className={styles.btnSecondary}
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                >
                  Cancel
                </button>
                <button type="submit" className={styles.btnPrimary} disabled={saving}>
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Publish Asset'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

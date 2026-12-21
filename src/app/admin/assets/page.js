'use client';

import React, { useEffect, useState, useCallback } from 'react';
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
  tags: '',
  version: '1.0',
  license: 'CC0 / Commercial OK',
  thumbnailUrl: '',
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

export default function AdminAssetsStorePage() {
  const [assets, setAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [pricingFilter, setPricingFilter] = useState('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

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

  const openCreateModal = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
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
      tags: asset.tags || '',
      version: asset.version || '1.0',
      license: asset.license || '',
      thumbnailUrl: asset.thumbnailUrl || '',
      deliveryType: asset.deliveryType || 'R2_UPLOAD',
      filePath: asset.filePath || '',
      fileName: asset.fileName || '',
      fileSize: asset.fileSize || 0,
      externalUrl: asset.externalUrl || '',
      status: asset.status || 'PUBLISHED',
    });
    setFormError('');
    setAssetUploadPct(null);
    setThumbUploadPct(null);
    setModalOpen(true);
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
            Manage 2D, 3D, UI, Plugins, AI Agent Skills &amp; Game Templates. Upload free assets to
            Cloudflare R2 or link paid assets from itch.io.
          </p>
        </div>
        <div className={styles.headerActions}>
          <a href="/assets-store" target="_blank" rel="noopener noreferrer" className={styles.btnSecondary}>
            View Storefront <ExternalLink size={15} />
          </a>
          <button type="button" className={styles.btnPrimary} onClick={openCreateModal}>
            <Plus size={16} /> Add Asset
          </button>
        </div>
      </div>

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
              Upload a free asset to Cloudflare R2 or add an itch.io link to publish it to the
              Assets Store.
            </p>
            <button type="button" className={styles.btnPrimary} onClick={openCreateModal}>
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
                <th>Delivery</th>
                <th>Status</th>
                <th>Clicks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((asset) => (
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
                    {asset.deliveryType === 'EXTERNAL_URL' ? 'External / itch.io' : 'Cloudflare R2'}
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
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modalOpen && (
        <div className={styles.modalOverlay} onClick={() => !saving && setModalOpen(false)}>
          <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
            <div className={styles.modalHeader}>
              <h2>{editingId ? 'Edit Asset' : 'Add New Asset'}</h2>
              <button
                type="button"
                className={styles.iconBtn}
                onClick={() => setModalOpen(false)}
                aria-label="Close"
              >
                <X size={18} />
              </button>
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
                    <Link2 size={15} /> Embedded / External URL (itch.io)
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
                  <label>External / itch.io URL *</label>
                  <input
                    type="url"
                    placeholder="https://silverbytestudio.itch.io/your-asset-pack"
                    value={form.externalUrl}
                    onChange={(e) => setForm({ ...form, externalUrl: e.target.value })}
                  />
                  <span className={styles.hint}>
                    Use for paid itch.io listings or any external download/embed link.
                  </span>
                </div>
              )}

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Thumbnail Image (Upload to R2 or paste URL)</label>
                <div className={styles.uploadBox}>
                  <div className={styles.uploadRow}>
                    <ImageIcon size={16} />
                    <input type="file" accept="image/*" onChange={handleThumbnailUpload} />
                  </div>
                  {thumbUploadPct !== null && (
                    <div className={styles.progressTrack}>
                      <div className={styles.progressFill} style={{ width: `${thumbUploadPct}%` }} />
                    </div>
                  )}
                  <input
                    type="url"
                    placeholder="https://... (auto-filled on upload or paste image URL)"
                    value={form.thumbnailUrl}
                    onChange={(e) => setForm({ ...form, thumbnailUrl: e.target.value })}
                  />
                </div>
              </div>

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Short Summary</label>
                <input
                  type="text"
                  placeholder="One-line overview shown on the store card"
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                />
              </div>

              <div className={`${styles.field} ${styles.fullWidth}`}>
                <label>Full Details / What&apos;s Included</label>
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

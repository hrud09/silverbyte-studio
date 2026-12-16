'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ExternalLink, RefreshCw, Home, Sparkles, LayoutList, Package, ChevronRight, ArrowLeft, AlertTriangle, EyeOff, Eye, Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/admin/ToastContext';
import Switch from '@/components/admin/Switch';
import StickySaveBar from '@/components/admin/StickySaveBar';
import styles from './portfolio.module.css';

const PANELS = [
  { id: 'homepage', label: 'Homepage', icon: Home },
  { id: 'hero', label: 'Hero banner', icon: Sparkles },
  { id: 'sections', label: 'Sections', icon: LayoutList },
  { id: 'products', label: 'Products', icon: Package },
];

const SLOTS = [
  { key: 'nav', label: 'Navigation', description: 'Listed in the top menu' },
  { key: 'showcase', label: 'Showcase', description: 'Featured in the homepage showcase' },
  { key: 'shipped', label: 'Shipped', description: 'Shown in the "shipped" strip' },
  { key: 'grid', label: 'Product grid', description: 'Shown in the main product grid' },
  { key: 'footer', label: 'Footer', description: 'Linked in the site footer' },
];

// "ctaTitle" -> "Cta title"
const humanize = (key) => {
  const s = key.replace(/[_-]/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

// Count leaf values that differ between two JSON trees.
function countChanges(a, b) {
  if (a === b) return 0;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    let n = 0;
    keys.forEach((k) => { n += countChanges(a[k], b[k]); });
    return n;
  }
  if ((a ?? '') === (b ?? '')) return 0;
  return 1;
}

function TextField({ label, value, onChange, multiline, hint }) {
  const Tag = multiline ? 'textarea' : 'input';
  return (
    <label className={styles.field}>
      <span className={styles.labelRow}>
        <span className={styles.label}>{label}</span>
        {multiline && <span className={styles.count}>{(value || '').length} chars</span>}
      </span>
      <Tag
        className={multiline ? styles.textarea : styles.input}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && <span className={styles.hint}>{hint}</span>}
    </label>
  );
}

export default function AdminPortfolioPage() {
  const router = useRouter();
  const [saved, setSaved] = useState(null);
  const [data, setData] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [saving, setSaving] = useState(false);
  const [panel, setPanel] = useState('homepage');
  const [productIdx, setProductIdx] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { toast } = useToast();

  const changeCount = useMemo(() => (data && saved ? countChanges(saved, data) : 0), [data, saved]);

  const loadPortfolio = useCallback(async () => {
    setStatus('loading');
    try {
      const res = await fetch('/api/portfolio');
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to load portfolio data');
      setSaved(json.data);
      setData(json.data);
      setStatus('ready');
    } catch (err) {
      toast.error(err.message || 'Failed to load portfolio data');
      setStatus('error');
    }
  }, [toast]);

  useEffect(() => { loadPortfolio(); }, [loadPortfolio]);

  // Warn before leaving with unsaved edits.
  useEffect(() => {
    if (!changeCount) return undefined;
    const handler = (e) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [changeCount]);

  const handleSave = async () => {
    if (!data) return;
    setSaving(true);
    try {
      const res = await fetch('/api/portfolio', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error || 'Failed to save portfolio');
      setSaved(json.data);
      setData(json.data);
      toast.success('Published — changes are live on the homepage');
    } catch (err) {
      toast.error(err.message || 'Failed to save portfolio');
    } finally {
      setSaving(false);
    }
  };

  // Quick actions write straight to the database. Apply the same change to both the
  // saved copy and the working copy so other unsaved edits are kept.
  const applyToBoth = (fn) => {
    setSaved((prev) => fn(prev));
    setData((prev) => fn(prev));
  };

  const togglePublished = async (product) => {
    const published = product.published === false;
    setBusyId(product.id);
    try {
      const res = await fetch(`/api/portfolio/products/${encodeURIComponent(product.id)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published }),
      });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      applyToBoth((d) => ({
        ...d,
        products: d.products.map((p) => (p.id === product.id ? { ...p, published } : p)),
      }));
      toast.success(published ? `${product.name} is live again` : `${product.name} is now hidden from the site`);
    } catch (err) {
      toast.error(err.message || 'Failed to update product');
    } finally {
      setBusyId(null);
    }
  };

  const deleteProduct = async (product) => {
    const ok = window.confirm(
      `Delete "${product.name}" permanently?\n\nIt will be removed from the website, the database and cloud storage. This can't be undone.`
    );
    if (!ok) return;
    setBusyId(product.id);
    try {
      const res = await fetch(`/api/portfolio/products/${encodeURIComponent(product.id)}`, { method: 'DELETE' });
      const json = await res.json();
      if (!json.success) throw new Error(json.error);
      applyToBoth((d) => ({ ...d, products: d.products.filter((p) => p.id !== product.id) }));
      setProductIdx(null);
      if (json.data.failedFiles?.length) {
        toast.error(`${product.name} deleted, but ${json.data.failedFiles.length} cloud file(s) could not be removed`);
      } else {
        toast.success(`${product.name} deleted`);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to delete product');
    } finally {
      setBusyId(null);
    }
  };

  const renderQuickActions = (p, labels = false) => {
    const unpublished = p.published === false;
    const busy = busyId === p.id;
    return (
      <div className={styles.quickActions}>
        <button
          type="button"
          className={styles.quickBtn}
          onClick={() => togglePublished(p)}
          disabled={busy}
          title={unpublished ? 'Publish' : 'Unpublish'}
          aria-label={`${unpublished ? 'Publish' : 'Unpublish'} ${p.name}`}
        >
          {unpublished ? <Eye size={15} /> : <EyeOff size={15} />}
          {labels && <span>{unpublished ? 'Publish' : 'Unpublish'}</span>}
        </button>
        <button
          type="button"
          className={`${styles.quickBtn} ${styles.quickDanger}`}
          onClick={() => deleteProduct(p)}
          disabled={busy}
          title="Delete"
          aria-label={`Delete ${p.name}`}
        >
          <Trash2 size={15} />
          {labels && <span>Delete</span>}
        </button>
      </div>
    );
  };

  const handleReload = () => {
    if (changeCount && !window.confirm('Discard your unsaved changes and reload?')) return;
    loadPortfolio();
  };

  const update = (fn) => setData((prev) => fn(prev));
  const updateHero = (field, value) => update((p) => ({ ...p, hero: { ...(p.hero || {}), [field]: value } }));
  const updateProduct = (index, fn) => update((p) => {
    const products = [...(p.products || [])];
    products[index] = fn(products[index]);
    return { ...p, products };
  });

  if (status !== 'ready' || !data) {
    return (
      <div className={styles.page}>
        <header className={styles.headerRow}>
          <div>
            <h1 className={styles.title}>Studio Portfolio</h1>
            <p className={styles.subtitle}>Content for the public homepage.</p>
          </div>
        </header>
        {status === 'loading' ? (
          <div className={styles.layout}>
            <div className="skeleton" style={{ height: 220, borderRadius: 14 }} />
            <div className="skeleton" style={{ height: 420, borderRadius: 14 }} />
          </div>
        ) : (
          <div className={styles.card}>
            <div className={styles.errorState}>
              <AlertTriangle size={32} />
              <h2 className={styles.cardTitle}>Couldn&apos;t load the portfolio</h2>
              <p className={styles.muted}>Check your connection and the database, then try again.</p>
              <button type="button" className="btn btn-primary btn-sm" onClick={loadPortfolio}>Try again</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  const products = data.products || [];
  const product = productIdx !== null ? products[productIdx] : null;
  const sectionEntries = Object.entries(data.sections || {});

  return (
    <div className={styles.page}>
      <header className={styles.headerRow}>
        <div>
          <h1 className={styles.title}>Studio Portfolio</h1>
          <p className={styles.subtitle}>Content for the public homepage. Publishing makes changes live right away.</p>
        </div>
        <div className={styles.actions}>
          <button type="button" onClick={handleReload} className={styles.iconBtn} title="Reload from database" aria-label="Reload from database">
            <RefreshCw size={16} />
          </button>
          <a href="/" target="_blank" rel="noopener noreferrer" className={styles.previewBtn}>
            <ExternalLink size={15} /> View live site
          </a>
        </div>
      </header>

      <div className={styles.layout}>
        <nav className={styles.subnav} aria-label="Portfolio sections">
          {PANELS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`${styles.subnavItem} ${panel === id ? styles.subnavActive : ''}`}
              aria-current={panel === id ? 'page' : undefined}
              onClick={() => { setPanel(id); setProductIdx(null); }}
            >
              <Icon size={16} aria-hidden="true" />
              <span>{label}</span>
              {id === 'products' && <span className={styles.pill}>{products.length}</span>}
              {id === 'sections' && <span className={styles.pill}>{sectionEntries.length}</span>}
            </button>
          ))}
        </nav>

        <div className={styles.content}>
          {panel === 'homepage' && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>Homepage</h2>
                <p className={styles.muted}>General settings for the landing page.</p>
              </div>
              <label className={styles.field}>
                <span className={styles.label}>Default audience</span>
                <select
                  className={styles.select}
                  value={data.settings?.defaultSpace || 'customers'}
                  onChange={(e) => update((p) => ({ ...p, settings: { ...p.settings, defaultSpace: e.target.value } }))}
                >
                  <option value="customers">For Customers</option>
                  <option value="business">For Business</option>
                </select>
                <span className={styles.hint}>Which tab visitors see first when they open the homepage.</span>
              </label>
            </section>
          )}

          {panel === 'hero' && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>Hero banner</h2>
                <p className={styles.muted}>The large banner at the top of the homepage.</p>
              </div>
              <Switch
                label="Show hero banner"
                description="Turn off to start the homepage at the first section."
                checked={data.hero?.show !== false}
                onChange={(v) => updateHero('show', v)}
              />
              <div className={`${styles.stack} ${data.hero?.show === false ? styles.dimmed : ''}`}>
                <div className={styles.grid2}>
                  <TextField label="Eyebrow" hint="Short line above the title" value={data.hero?.eyebrow} onChange={(v) => updateHero('eyebrow', v)} />
                  <TextField label="Title" value={data.hero?.title} onChange={(v) => updateHero('title', v)} />
                </div>
                <TextField label="Lead" multiline value={data.hero?.lead} onChange={(v) => updateHero('lead', v)} />
              </div>
            </section>
          )}

          {panel === 'sections' && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>Homepage sections</h2>
                <p className={styles.muted}>Headings and copy for each block on the page.</p>
              </div>
              {sectionEntries.length === 0 && <p className={styles.muted}>No sections defined.</p>}
              {sectionEntries.map(([section, fields]) => {
                const keys = Object.keys(fields || {}).filter((k) => typeof fields[k] === 'string');
                return (
                  <details key={section} className={styles.accordion}>
                    <summary className={styles.accordionHead}>
                      <ChevronRight size={16} className={styles.chevron} aria-hidden="true" />
                      <span>{humanize(section)}</span>
                      <span className={styles.muted}>{keys.length} fields</span>
                    </summary>
                    <div className={styles.grid2}>
                      {keys.map((key) => (
                        <TextField
                          key={key}
                          label={humanize(key)}
                          multiline={fields[key].length > 80}
                          value={fields[key]}
                          onChange={(v) => update((p) => ({
                            ...p,
                            sections: { ...p.sections, [section]: { ...p.sections[section], [key]: v } },
                          }))}
                        />
                      ))}
                    </div>
                  </details>
                );
              })}
            </section>
          )}

          {panel === 'products' && !product && (
            <section className={styles.card}>
              <div className={styles.cardHead}>
                <h2 className={styles.cardTitle}>Studio products</h2>
                <p className={styles.muted}>Pick a product to edit its card and where it appears.</p>
              </div>
              <ul className={styles.productList}>
                {products.map((p, idx) => (
                  <li key={p.id} className={`${styles.productItem} ${p.published === false ? styles.unpublished : ''}`}>
                    <button
                      type="button"
                      className={styles.productRow}
                      onClick={() => (p.source === 'store'
                        ? router.push(`/admin/store/apps/${encodeURIComponent(p.storeSlug)}/edit`)
                        : setProductIdx(idx))}
                    >
                      {p.icon
                        ? <img src={/^https?:\/\//.test(p.icon) ? p.icon : `/${p.icon.replace(/^\//, '')}`} alt="" className={styles.productIcon} />
                        : <span className={styles.productIcon} />}
                      <span className={styles.productMain}>
                        <span className={styles.productName}>{p.name}</span>
                        <span className={styles.chips}>
                          {p.source === 'store' && <span className={styles.chip}>Auto · from App Store</span>}
                          {p.published === false && <span className={styles.chipWarn}>Unpublished</span>}
                          {SLOTS.filter((s) => p.show?.[s.key]).map((s) => (
                            <span key={s.key} className={styles.chip}>{s.label}</span>
                          ))}
                          {!SLOTS.some((s) => p.show?.[s.key]) && <span className={styles.chipOff}>Hidden</span>}
                        </span>
                      </span>
                      <ChevronRight size={18} className={styles.muted} aria-hidden="true" />
                    </button>
                    {p.source !== 'store' && renderQuickActions(p)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {panel === 'products' && product && (
            <section className={styles.card}>
              <div className={styles.editorBar}>
                <button type="button" className={styles.backLink} onClick={() => setProductIdx(null)}>
                  <ArrowLeft size={14} /> All products
                </button>
                {renderQuickActions(product, true)}
              </div>
              {product.published === false && (
                <p className={styles.notice}>This product is unpublished: it is hidden everywhere on the site and its page returns “not found”.</p>
              )}
              <div className={styles.productTitleGroup}>
                {product.icon && <img src={`/${product.icon.replace(/^\//, '')}`} alt="" className={styles.productIconLg} />}
                <div>
                  <h2 className={styles.cardTitle}>{product.name}</h2>
                  <p className={styles.muted}>
                    {product.category} · /{product.page?.replace(/\.html$/, '')} · ID {product.id}
                  </p>
                </div>
              </div>

              <div className={styles.split}>
                <div className={styles.stack}>
                  <h3 className={styles.subhead}>Card content</h3>
                  <TextField label="Card title" value={product.cardTitle} onChange={(v) => updateProduct(productIdx, (p) => ({ ...p, cardTitle: v }))} />
                  <TextField
                    label="Link URL"
                    value={product.link?.url}
                    onChange={(v) => updateProduct(productIdx, (p) => ({ ...p, link: { ...(p.link || { type: 'store' }), url: v } }))}
                  />
                  <TextField label="Description" multiline value={product.description} onChange={(v) => updateProduct(productIdx, (p) => ({ ...p, description: v }))} />
                </div>
                <div className={styles.stack}>
                  <h3 className={styles.subhead}>Where it appears</h3>
                  <div className={styles.switchList}>
                    {SLOTS.map((s) => (
                      <Switch
                        key={s.key}
                        label={s.label}
                        description={s.description}
                        checked={Boolean(product.show?.[s.key])}
                        onChange={(v) => updateProduct(productIdx, (p) => ({ ...p, show: { ...(p.show || {}), [s.key]: v } }))}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          <StickySaveBar changeCount={changeCount} saving={saving} onDiscard={() => setData(saved)} onSave={handleSave} />
        </div>
      </div>
    </div>
  );
}

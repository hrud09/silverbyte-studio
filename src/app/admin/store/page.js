'use client';

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import {
  Download, Eye, Percent, Smartphone, Plus, ArrowRight, TrendingUp, Activity, Zap, Share2,
  RefreshCw, CheckCircle2, ChevronDown, FileWarning, PackageX, PencilLine, HardDrive, Search,
} from 'lucide-react';
import { DailyDownloadsChart } from '@/components/admin/Charts';
import QuickUploadModal from '@/components/admin/QuickUploadModal';
import QuickShareModal from '@/components/admin/QuickShareModal';
import { useToast } from '@/components/admin/ToastContext';
import { formatFileSize, formatNumber, formatRelativeTime, formatDate, getAppIconUrl } from '@/lib/utils';
import KpiCard from './KpiCard';
import styles from './store.module.css';

const RANGES = [7, 30, 90];

const sum = (rows, key) => rows.reduce((n, r) => n + (r[key] || 0), 0);
const pctChange = (cur, prev) => {
  if (!prev) return cur ? null : 0;
  return Math.round(((cur - prev) / prev) * 100);
};

function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function ActionsMenu({ onQuickUpload, onQuickShare }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const pick = (fn) => () => { setOpen(false); fn(); };
  return (
    <div className={styles.menuWrap} ref={ref}>
      <button type="button" className="btn btn-secondary btn-sm" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <Zap size={14} /> Quick actions <ChevronDown size={14} />
      </button>
      {open && (
        <div className={styles.menu} role="menu">
          <button type="button" role="menuitem" className={styles.menuItem} onClick={pick(onQuickUpload)}>
            <Zap size={15} />
            <span><strong>Quick upload</strong><small>Name, icon and APK in one step</small></span>
          </button>
          <button type="button" role="menuitem" className={styles.menuItem} onClick={pick(onQuickShare)}>
            <Share2 size={15} />
            <span><strong>Quick share</strong><small>Create a direct download link</small></span>
          </button>
          <Link href="/admin/store/releases" role="menuitem" className={styles.menuItem} onClick={() => setOpen(false)}>
            <PencilLine size={15} />
            <span><strong>Manage releases</strong><small>Publish or edit versions</small></span>
          </Link>
        </div>
      )}
    </div>
  );
}

function AttentionStrip({ attention }) {
  if (!attention) return null;
  const items = [];
  const { draftApps = [], draftAppCount = 0, appsWithoutRelease = [], releasesWithoutFile = [], draftReleaseCount = 0 } = attention;

  if (releasesWithoutFile.length) {
    items.push({
      tone: 'danger', icon: FileWarning,
      title: `${releasesWithoutFile.length} live release${releasesWithoutFile.length > 1 ? 's' : ''} missing a file`,
      detail: releasesWithoutFile.map((r) => `${r.app?.name} v${r.versionName}`).join(', '),
      href: `/admin/store/apps/${releasesWithoutFile[0].app?.slug}/releases`,
    });
  }
  if (appsWithoutRelease.length) {
    items.push({
      tone: 'warning', icon: PackageX,
      title: `${appsWithoutRelease.length} live app${appsWithoutRelease.length > 1 ? 's have' : ' has'} no published release`,
      detail: appsWithoutRelease.map((a) => a.name).join(', '),
      href: `/admin/store/apps/${appsWithoutRelease[0].slug}/releases`,
    });
  }
  if (draftAppCount) {
    items.push({
      tone: 'info', icon: PencilLine,
      title: `${draftAppCount} draft app${draftAppCount > 1 ? 's' : ''} not published yet`,
      detail: draftApps.map((a) => a.name).join(', '),
      href: '/admin/store/apps',
    });
  }
  if (draftReleaseCount) {
    items.push({
      tone: 'info', icon: PencilLine,
      title: `${draftReleaseCount} draft release${draftReleaseCount > 1 ? 's' : ''}`,
      detail: 'Waiting to be published',
      href: '/admin/store/releases',
    });
  }

  if (!items.length) {
    return (
      <div className={`${styles.attention} ${styles.allClear}`}>
        <CheckCircle2 size={18} aria-hidden="true" />
        <span>All clear: every live app has a published release with a file.</span>
      </div>
    );
  }

  return (
    <section className={styles.attentionGrid} aria-label="Needs attention">
      {items.map(({ tone, icon: Icon, title, detail, href }) => (
        <Link key={title} href={href} className={`${styles.attention} ${styles[tone]}`}>
          <Icon size={18} aria-hidden="true" />
          <span className={styles.attentionText}>
            <strong>{title}</strong>
            <small>{detail}</small>
          </span>
          <ArrowRight size={15} aria-hidden="true" />
        </Link>
      ))}
    </section>
  );
}

function Leaderboard({ apps }) {
  const max = Math.max(...apps.map((a) => a.downloads || 0), 1);
  if (!apps.length) return <p className={styles.empty}>No apps yet.</p>;
  return (
    <ol className={styles.leaderboard}>
      {apps.map((app, i) => (
        <li key={app.id}>
          <Link href={`/admin/store/apps/${app.slug}/edit`} className={styles.leaderRow}>
            <span className={styles.rank}>{i + 1}</span>
            <img
              src={getAppIconUrl(app)}
              alt=""
              className={styles.appIcon}
              onError={(e) => { e.currentTarget.src = `/api/placeholder/icon/${app.slug || 'app'}`; }}
            />
            <span className={styles.leaderMain}>
              <span className={styles.leaderName}>
                {app.name}
                {app.status !== 'PUBLISHED' && <span className="badge badge-warning">{app.status}</span>}
              </span>
              <span className={styles.bar}><span style={{ width: `${((app.downloads || 0) / max) * 100}%` }} /></span>
            </span>
            <span className={styles.leaderValue}>{formatNumber(app.downloads || 0)}</span>
          </Link>
        </li>
      ))}
    </ol>
  );
}

export default function StoreOverview() {
  const { toast } = useToast();
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [range, setRange] = useState(30);
  const [isQuickUploadOpen, setIsQuickUploadOpen] = useState(false);
  const [isQuickShareOpen, setIsQuickShareOpen] = useState(false);
  const now = useNow();

  const fetchStats = useCallback(async (manual = false) => {
    try {
      const res = await fetch('/api/stats', { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Failed to fetch statistics');
      setData(json.data);
      setError('');
    } catch (err) {
      setError(err.message || 'Error loading dashboard');
      if (manual) toast.error('Failed to refresh data');
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    let active = true;
    fetch('/api/stats', { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        if (!ok || !json.success) throw new Error(json.error || 'Failed to fetch statistics');
        setData(json.data);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Error loading dashboard');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const period = useMemo(() => {
    const trend = data?.dailyTrend || [];
    const cur = trend.slice(-range);
    const prev = trend.slice(-range * 2, -range);
    const downloads = sum(cur, 'downloads');
    const views = sum(cur, 'views');
    const prevDownloads = sum(prev, 'downloads');
    const prevViews = sum(prev, 'views');
    const conv = views ? (downloads / views) * 100 : 0;
    const prevConv = prevViews ? (prevDownloads / prevViews) * 100 : 0;
    return {
      cur,
      downloads,
      views,
      conv,
      downloadsChange: pctChange(downloads, prevDownloads),
      viewsChange: pctChange(views, prevViews),
      convChange: prevConv ? Math.round(conv - prevConv) : (conv ? null : 0),
    };
  }, [data, range]);

  if (isLoading && !data) {
    return (
      <div className={styles.page}>
        <div className="skeleton" style={{ width: 260, height: 32 }} />
        <div className="skeleton" style={{ height: 56, borderRadius: 14 }} />
        <div className={styles.kpiGrid}>
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="skeleton" style={{ height: 140, borderRadius: 14 }} />)}
        </div>
        <div className={styles.mainGrid}>
          <div className="skeleton" style={{ height: 360, borderRadius: 14 }} />
          <div className="skeleton" style={{ height: 360, borderRadius: 14 }} />
        </div>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="empty-state">
        <Activity size={48} className="empty-state-icon" style={{ color: 'var(--color-danger)' }} />
        <h3 className="empty-state-title">Couldn&apos;t load the store overview</h3>
        <p className="empty-state-desc">{error}</p>
        <button type="button" className="btn btn-primary" onClick={() => { setIsLoading(true); fetchStats(); }}>Try again</button>
      </div>
    );
  }

  const { stats, topApps = [], recentReleases = [], recentEvents = [], attention, generatedAt } = data;
  const rangeLabel = `last ${range} days`;
  const updatedAgo = generatedAt ? Math.max(0, Math.round((now - new Date(generatedAt).getTime()) / 60000)) : null;

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <div className={styles.titleRow}>
            <h1 className={styles.title}>Silver Red Store</h1>
            <span className={styles.liveBadge}><span className={styles.liveDot} aria-hidden="true" /> Live</span>
          </div>
          <p className={styles.subtitle}>
            {stats.publishedApps} live apps · {formatNumber(stats.totalDownloads)} all-time downloads · {formatFileSize(stats.totalStorageBytes)} stored
          </p>
        </div>
        <div className={styles.headerActions}>
          <span className={styles.updated}>
            {updatedAgo === null ? '' : updatedAgo < 1 ? 'Updated just now' : `Updated ${updatedAgo}m ago`}
          </span>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={() => { setIsRefreshing(true); fetchStats(true); }}
            disabled={isRefreshing}
            aria-label="Refresh metrics"
            title="Refresh metrics"
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} />
          </button>
          <ActionsMenu onQuickUpload={() => setIsQuickUploadOpen(true)} onQuickShare={() => setIsQuickShareOpen(true)} />
          <Link href="/admin/store/apps/new" className="btn btn-primary btn-sm">
            <Plus size={15} /> New app
          </Link>
        </div>
      </header>

      <AttentionStrip attention={attention} />

      <div className={styles.sectionBar}>
        <h2 className={styles.sectionTitle}>Performance</h2>
        <div className={styles.segmented} role="radiogroup" aria-label="Time range">
          {RANGES.map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={range === r}
              className={range === r ? styles.segActive : ''}
              onClick={() => setRange(r)}
            >
              {r}d
            </button>
          ))}
        </div>
      </div>

      <div className={styles.kpiGrid}>
        <KpiCard
          title="Downloads" icon={Download}
          value={formatNumber(period.downloads)}
          change={period.downloadsChange}
          caption={`vs previous ${range} days`}
          series={period.cur.map((d) => d.downloads)}
        />
        <KpiCard
          title="Store page views" icon={Eye}
          value={formatNumber(period.views)}
          change={period.viewsChange}
          caption={`vs previous ${range} days`}
          series={period.cur.map((d) => d.views)}
        />
        <KpiCard
          title="Conversion" icon={Percent}
          value={`${period.conv.toFixed(1)}%`}
          change={period.convChange}
          caption="downloads per view (pts)"
        />
        <KpiCard
          title="Live apps" icon={Smartphone}
          value={`${stats.publishedApps} / ${stats.totalApps}`}
          caption={`${stats.draftApps} draft · ${stats.publishedReleases} live releases`}
        />
      </div>

      <div className={styles.mainGrid}>
        <DailyDownloadsChart
          title="Downloads & views"
          subtitle={rangeLabel}
          data={period.cur}
        />
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>Top apps</h3>
            <Link href="/admin/store/analytics" className={styles.cardLink}>Analytics <ArrowRight size={14} /></Link>
          </div>
          <p className={styles.cardNote}>All-time downloads</p>
          <Leaderboard apps={topApps} />
        </section>
      </div>

      <div className={styles.bottomGrid}>
        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>Recent releases</h3>
            <Link href="/admin/store/releases" className={styles.cardLink}>All releases <ArrowRight size={14} /></Link>
          </div>
          {recentReleases.length ? (
            <ul className={styles.list}>
              {recentReleases.map((rel) => (
                <li key={rel.id} className={styles.listRow}>
                  <img
                    src={getAppIconUrl(rel.app)}
                    alt=""
                    className={styles.appIcon}
                    onError={(e) => { e.currentTarget.src = `/api/placeholder/icon/${rel.app?.slug || 'app'}`; }}
                  />
                  <span className={styles.listMain}>
                    <strong>{rel.app?.name}</strong>
                    <small>v{rel.versionName} · {rel.platform || 'Android'} · {formatDate(rel.createdAt)}</small>
                  </span>
                  <span className={`badge ${rel.status === 'PUBLISHED' ? 'badge-success' : rel.status === 'DRAFT' ? 'badge-warning' : 'badge-danger'}`}>
                    {rel.status === 'PUBLISHED' ? 'Live' : rel.status.charAt(0) + rel.status.slice(1).toLowerCase()}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className={styles.empty}>
              <p>No releases yet.</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setIsQuickUploadOpen(true)}>
                <Zap size={14} /> Quick upload
              </button>
            </div>
          )}
        </section>

        <section className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>Live activity</h3>
          </div>
          {recentEvents.length ? (
            <ul className={styles.list}>
              {recentEvents.map((event) => {
                const isDownload = event.type === 'DOWNLOAD';
                const isSearch = event.type === 'SEARCH';
                const EventIcon = isDownload ? Download : isSearch ? Search : TrendingUp;
                const titleText = isSearch
                  ? `Search: "${event.searchQuery || '—'}"`
                  : event.app?.name || 'Storefront';
                const subtitleText = isDownload
                  ? `Downloaded${event.appVersion?.versionName ? ` v${event.appVersion.versionName}` : ''}${event.device ? ` · ${event.device}` : ''}`
                  : isSearch
                  ? `${event.resultCount ?? 0} result${event.resultCount === 1 ? '' : 's'}${event.device ? ` · ${event.device}` : ''}`
                  : `Page viewed${event.device ? ` · ${event.device}` : ''}`;

                return (
                  <li key={event.id} className={styles.listRow}>
                    <span className={`${styles.eventIcon} ${isDownload ? styles.eventDownload : styles.eventView}`}>
                      <EventIcon size={14} />
                    </span>
                    <span className={styles.listMain}>
                      <strong>{titleText}</strong>
                      <small>{subtitleText}</small>
                    </span>
                    <span className={styles.time}>{formatRelativeTime(event.createdAt)}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={styles.empty}>No activity recorded yet.</p>
          )}
        </section>
      </div>

      <p className={styles.footnote}>
        <HardDrive size={13} aria-hidden="true" /> {formatFileSize(stats.totalStorageBytes)} of builds stored across {stats.totalReleases} releases
      </p>

      <QuickUploadModal isOpen={isQuickUploadOpen} onClose={() => setIsQuickUploadOpen(false)} onSuccess={() => fetchStats()} />
      <QuickShareModal isOpen={isQuickShareOpen} onClose={() => setIsQuickShareOpen(false)} onSuccess={() => fetchStats()} />
    </div>
  );
}

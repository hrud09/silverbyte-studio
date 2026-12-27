'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  Download,
  Eye,
  Percent,
  TrendingUp,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  RotateCcw,
  Search,
  Share2,
  Package,
} from 'lucide-react';
import StatCard from '@/components/admin/StatCard';
import { DailyDownloadsChart } from '@/components/admin/Charts';
import { useToast } from '@/components/admin/ToastContext';
import { formatNumber, formatDate, formatRelativeTime } from '@/lib/utils';
import styles from './analytics.module.css';

function formatDeltaBadge(delta, suffix = '%') {
  if (delta === undefined) return { trend: undefined, direction: 'neutral' };
  if (delta === null) return { trend: 'New', direction: 'up' };
  if (delta === 0) return { trend: `0${suffix}`, direction: 'neutral' };
  const sign = delta > 0 ? '+' : '';
  return {
    trend: `${sign}${delta}${suffix}`,
    direction: delta > 0 ? 'up' : 'down',
  };
}

export default function AdminAnalyticsPage() {
  const { toast } = useToast();
  const [range, setRange] = useState('30d'); // '7d' | '30d' | '90d' | 'all'
  const [data, setData] = useState(null);
  const [audit, setAudit] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isReconciling, setIsReconciling] = useState(false);

  const loadAnalytics = useCallback(async (targetRange) => {
    const [res, auditRes] = await Promise.all([
      fetch(`/api/analytics?range=${targetRange}`, { cache: 'no-store' }),
      fetch('/api/admin/analytics/reconcile', { cache: 'no-store' }),
    ]);

    const json = await res.json();
    const auditJson = await auditRes.json().catch(() => null);

    return {
      analytics: json.success ? json.data : null,
      audit: auditJson?.success ? auditJson.data : null,
    };
  }, []);

  const fetchAnalytics = useCallback(
    async (isManual = false) => {
      try {
        if (isManual) setIsRefreshing(true);
        else setIsLoading(true);

        const result = await loadAnalytics(range);
        if (result.analytics) setData(result.analytics);
        if (result.audit) setAudit(result.audit);
      } catch (err) {
        console.error(err);
        if (isManual) toast.error('Failed to refresh analytics');
      } finally {
        setIsLoading(false);
        setIsRefreshing(false);
      }
    },
    [loadAnalytics, range, toast]
  );

  useEffect(() => {
    let active = true;
    loadAnalytics(range)
      .then((result) => {
        if (!active) return;
        if (result.analytics) setData(result.analytics);
        if (result.audit) setAudit(result.audit);
      })
      .catch((err) => console.error(err))
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [loadAnalytics, range]);

  const handleReconcile = async () => {
    try {
      setIsReconciling(true);
      const res = await fetch('/api/admin/analytics/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'reconcile' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Reconciliation failed');
      toast.success(json.data.message);
      await fetchAnalytics(true);
    } catch (err) {
      toast.error(err.message || 'Could not reconcile analytics');
    } finally {
      setIsReconciling(false);
    }
  };

  const handleResetAll = async () => {
    if (
      !window.confirm(
        'Reset ALL historical analytics events, downloads, and page views to 0?\n\n' +
          'Use this only if you want to wipe test traffic and start with a 100% clean production slate. This cannot be undone.'
      )
    ) {
      return;
    }

    try {
      setIsReconciling(true);
      const res = await fetch('/api/admin/analytics/reconcile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: 'reset' }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) throw new Error(json.error || 'Reset failed');
      toast.success(json.data.message);
      await fetchAnalytics(true);
    } catch (err) {
      toast.error(err.message || 'Could not reset analytics');
    } finally {
      setIsReconciling(false);
    }
  };

  const handleExportCSV = () => {
    if (!data) return;

    const headers = ['Date (UTC)', 'Page Views', 'Unique Visitors', 'Downloads', 'Conversion Rate'];
    const rows = (data.timeline || []).map((t) => [
      t.date,
      t.views || 0,
      t.uniqueVisitors || 0,
      t.downloads || 0,
      t.views > 0 ? `${((t.downloads / t.views) * 100).toFixed(1)}%` : '0.0%',
    ]);

    let csvContent = 'data:text/csv;charset=utf-8,';
    csvContent += headers.join(',') + '\n';
    rows.forEach((rowArray) => {
      csvContent += rowArray.join(',') + '\n';
    });

    if (data.topApps && data.topApps.length > 0) {
      csvContent += '\n\nTop Performing Applications\n';
      csvContent +=
        'Rank,App Name,Slug,Status,Category,Period Views,Period Downloads,Total Downloads,Total Views,Lifetime Conversion Rate\n';
      data.topApps.forEach((app, idx) => {
        csvContent += `"${idx + 1}","${app.name}","${app.slug}","${app.status}","${app.category || ''}",${app.periodViews || 0},${app.periodDownloads || 0},${app.totalDownloads || 0},${app.totalViews || 0},"${app.conversionRate}%"\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `silverbyte-analytics-${range}-${new Date().toISOString().split('T')[0]}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const kpis = data?.kpis || {
    periodDownloads: 0,
    periodViews: 0,
    periodUniqueVisitors: 0,
    periodSearches: 0,
    conversionRate: '0.0%',
    lifetimeConversionRate: '0.0%',
    totalApps: 0,
    publishedApps: 0,
    totalDownloads: 0,
    totalViews: 0,
    quickShareDownloads: 0,
    totalQuickShares: 0,
    gameAssetDownloads: 0,
    totalGameAssets: 0,
  };

  const isAllTime = range === 'all';
  const dlDelta = formatDeltaBadge(kpis.downloadsChange, '%');
  const pvDelta = formatDeltaBadge(kpis.viewsChange, '%');
  const convDelta = formatDeltaBadge(kpis.conversionChangePts, ' pts');

  const needsSync =
    (audit && !audit.isClean) || (data?.integrity && !data.integrity.isSynced);

  return (
    <div className={styles.container}>
      {/* Header with Timeframe Filter, Sync/Refresh & Export */}
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>Analytics &amp; Insights</h1>
          <p className={styles.subtitle}>
            Verified public traffic only — admin visits, bots, crawlers, and rapid refresh spam are automatically excluded
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div className={styles.rangeButtons} role="radiogroup" aria-label="Analytics time range">
            {[
              ['7d', '7 Days'],
              ['30d', '30 Days'],
              ['90d', '90 Days'],
              ['all', 'All Time'],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`${styles.rangeBtn} ${range === val ? styles.active : ''}`}
                onClick={() => {
                  if (val !== range) {
                    setIsLoading(true);
                    setRange(val);
                  }
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fetchAnalytics(true)}
            disabled={isRefreshing || isLoading}
            title="Refresh live data"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <RefreshCw size={14} className={isRefreshing ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportCSV}
            disabled={!data || isLoading}
            title="Download CSV report"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <FileSpreadsheet size={15} color="var(--color-success)" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Data Integrity & Truth Banner */}
      <div
        className={styles.card}
        style={{
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
          borderColor: needsSync ? 'var(--color-warning)' : 'var(--color-border-light)',
          background: needsSync ? 'var(--color-warning-bg)' : 'var(--color-surface)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.8125rem' }}>
          {needsSync ? (
            <>
              <AlertTriangle size={17} style={{ color: 'var(--color-warning)', flexShrink: 0 }} />
              <span>
                <strong>Historical Counter Drift Detected:</strong>{' '}
                {audit?.pollutedEventCount > 0 && `${audit.pollutedEventCount} admin/bot event(s) found · `}
                {audit?.appMismatchCount > 0 && `${audit.appMismatchCount} app counter(s) out of sync with verified event ledger. `}
                Click <strong>Reconcile &amp; Clean</strong> to synchronize all counts to 100% verified events.
              </span>
            </>
          ) : (
            <>
              <ShieldCheck size={17} style={{ color: 'var(--color-success)', flexShrink: 0 }} />
              <span style={{ color: 'var(--color-text-secondary)' }}>
                <strong style={{ color: 'var(--color-text)' }}>100% Verified Ledger Sync:</strong>{' '}
                All app counters, release download counts, and UTC event timelines match with zero admin/bot noise.
              </span>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className={`btn ${needsSync ? 'btn-primary' : 'btn-secondary'} btn-sm`}
            onClick={handleReconcile}
            disabled={isReconciling}
            title="Purge any admin/bot noise and sync all App and Release counters with verified AnalyticsEvents"
          >
            <ShieldCheck size={14} />
            <span>{isReconciling ? 'Syncing...' : 'Reconcile & Clean'}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={handleResetAll}
            disabled={isReconciling}
            title="Wipe test history and reset all counters to 0"
            style={{ color: 'var(--color-danger)' }}
          >
            <RotateCcw size={14} />
            <span>Reset to 0</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Cards */}
      <div className={styles.kpiGrid}>
        <StatCard
          title={isAllTime ? 'All-Time Downloads' : 'Period Downloads'}
          value={formatNumber(kpis.periodDownloads)}
          icon={Download}
          iconBg="rgba(211, 47, 47, 0.1)"
          iconColor="#D32F2F"
          trend={dlDelta.trend}
          trendDirection={dlDelta.direction}
          trendLabel={isAllTime ? 'verified build downloads' : `vs previous ${range}`}
        />

        <StatCard
          title={isAllTime ? 'All-Time Page Views' : 'Period Page Views'}
          value={formatNumber(kpis.periodViews)}
          icon={Eye}
          iconBg="rgba(25, 118, 210, 0.1)"
          iconColor="#1976D2"
          trend={pvDelta.trend}
          trendDirection={pvDelta.direction}
          trendLabel={`${formatNumber(kpis.periodUniqueVisitors)} unique daily visitors`}
        />

        <StatCard
          title="Conversion Rate"
          value={kpis.conversionRate}
          icon={Percent}
          iconBg="rgba(46, 125, 50, 0.1)"
          iconColor="#2E7D32"
          trend={convDelta.trend}
          trendDirection={convDelta.direction}
          trendLabel={
            isAllTime
              ? 'lifetime views → downloads'
              : `vs previous ${range} (${kpis.lifetimeConversionRate} lifetime)`
          }
        />

        <StatCard
          title="Total Store Downloads"
          value={formatNumber(kpis.totalDownloads)}
          icon={TrendingUp}
          iconBg="rgba(245, 127, 23, 0.1)"
          iconColor="#F57F17"
          trendLabel={`${kpis.publishedApps} live / ${kpis.totalApps} total apps`}
          footerExtra={`${formatNumber(kpis.totalViews)} views`}
        />
      </div>

      {/* Studio-Wide Secondary Metrics Strip (Quick Share, Assets Store, Searches) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))',
          gap: 'var(--space-4)',
        }}
      >
        <div className={styles.card} style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Quick Share Downloads</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 2 }}>{formatNumber(kpis.quickShareDownloads)}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>across {kpis.totalQuickShares} share link{kpis.totalQuickShares === 1 ? '' : 's'}</div>
          </div>
          <Share2 size={20} style={{ color: 'var(--color-text-tertiary)' }} />
        </div>

        <div className={styles.card} style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Assets Store Clicks / Downloads</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 2 }}>{formatNumber(kpis.gameAssetDownloads)}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>across {kpis.totalGameAssets} asset pack{kpis.totalGameAssets === 1 ? '' : 's'}</div>
          </div>
          <Package size={20} style={{ color: 'var(--color-text-tertiary)' }} />
        </div>

        <div className={styles.card} style={{ padding: '14px 18px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-secondary)', fontWeight: 600 }}>Store Searches ({range.toUpperCase()})</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 700, marginTop: 2 }}>{formatNumber(kpis.periodSearches)}</div>
            <div style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>public user queries</div>
          </div>
          <Search size={20} style={{ color: 'var(--color-text-tertiary)' }} />
        </div>
      </div>

      {/* Main Downloads & Views Chart */}
      <div className={styles.card}>
        <DailyDownloadsChart
          title={`Daily Downloads vs Page Views (${isAllTime ? 'ALL TIME · UTC' : `${range.toUpperCase()} · UTC`})`}
          subtitle="Verified store page views vs APK/build downloads bucketed by UTC day"
          data={data?.timeline || []}
        />
      </div>

      {/* Top Performing Apps Table */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>Application Performance</h3>
          <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
            Real icons, period activity &amp; lifetime totals
          </span>
        </div>

        <div className={styles.tableContainer}>
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '60px' }}>Rank</th>
                <th>Application</th>
                <th>Category</th>
                <th>Period Views</th>
                <th>Period Downloads</th>
                <th>Total Views</th>
                <th>Total Downloads</th>
                <th>Lifetime Conversion</th>
              </tr>
            </thead>
            <tbody>
              {data?.topApps && data.topApps.length > 0 ? (
                data.topApps.map((app, idx) => (
                  <tr key={app.id}>
                    <td style={{ fontWeight: 700, color: idx < 3 ? 'var(--color-primary)' : 'inherit' }}>
                      #{idx + 1}
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img
                          src={app.iconUrl || `/api/placeholder/icon/${app.slug}`}
                          alt=""
                          style={{ width: 32, height: 32, borderRadius: 8, objectFit: 'cover' }}
                          onError={(e) => {
                            e.currentTarget.src = `/api/placeholder/icon/${app.slug}`;
                          }}
                        />
                        <Link
                          href={`/admin/store/apps/${app.slug}/edit`}
                          style={{ fontWeight: 600, color: 'var(--color-text)' }}
                        >
                          {app.name}
                        </Link>
                        {app.status !== 'PUBLISHED' && (
                          <span className="badge badge-warning" style={{ fontSize: '0.6875rem' }}>
                            {app.status}
                          </span>
                        )}
                      </div>
                    </td>
                    <td>
                      <span className={styles.categoryColorDot} style={{ backgroundColor: app.categoryColor }} />
                      <span>{app.category}</span>
                    </td>
                    <td>{formatNumber(app.periodViews || 0)}</td>
                    <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>
                      {formatNumber(app.periodDownloads || 0)}
                    </td>
                    <td>{formatNumber(app.totalViews || 0)}</td>
                    <td style={{ fontWeight: 600 }}>{formatNumber(app.totalDownloads || 0)}</td>
                    <td>
                      <span>{app.conversionRate}%</span>
                      <div className={styles.conversionBarTrack}>
                        <div
                          className={styles.conversionBarFill}
                          style={{ width: `${Math.min(parseFloat(app.conversionRate) || 0, 100)}%` }}
                        />
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} style={{ textAlign: 'center', padding: '24px', color: 'var(--color-text-secondary)' }}>
                    No applications found yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Category Breakdown & Top Searches */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
          gap: 'var(--space-5)',
        }}
      >
        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>Category Breakdown</h3>
            <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
              Published apps &amp; lifetime conversion
            </span>
          </div>

          <div className={styles.tableContainer}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Live Apps</th>
                  <th>Downloads</th>
                  <th>Page Views</th>
                  <th>Conversion</th>
                </tr>
              </thead>
              <tbody>
                {data?.categoryBreakdown && data.categoryBreakdown.length > 0 ? (
                  data.categoryBreakdown.map((cat) => (
                    <tr key={cat.id}>
                      <td>
                        <span className={styles.categoryColorDot} style={{ backgroundColor: cat.color }} />
                        <strong style={{ color: 'var(--color-text)' }}>{cat.name}</strong>
                      </td>
                      <td>
                        {cat.appCount} live
                        {cat.totalAppCount > cat.appCount ? ` (${cat.totalAppCount} total)` : ''}
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatNumber(cat.downloads)}</td>
                      <td>{formatNumber(cat.pageViews)}</td>
                      <td>{cat.conversionRate}%</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} style={{ textAlign: 'center', padding: '20px' }}>
                      No category data
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className={styles.card}>
          <div className={styles.cardHeader}>
            <h3 className={styles.cardTitle}>Top Search Queries</h3>
            <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
              {isAllTime ? 'All time' : `Last ${range}`}
            </span>
          </div>

          <div className={styles.tableContainer}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Query</th>
                  <th>Searches</th>
                  <th>Matches</th>
                </tr>
              </thead>
              <tbody>
                {data?.topSearches && data.topSearches.length > 0 ? (
                  data.topSearches.map((item) => (
                    <tr key={item.query}>
                      <td style={{ fontWeight: 600 }}>&ldquo;{item.query}&rdquo;</td>
                      <td>{formatNumber(item.count)}</td>
                      <td style={{ color: 'var(--color-text-secondary)' }}>
                        {item.lastResultCount} {item.lastResultCount === 1 ? 'result' : 'results'}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={3} style={{ textAlign: 'center', padding: '24px', color: 'var(--color-text-secondary)' }}>
                      No public search queries recorded in this window
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Raw Analytics Events Stream */}
      <div className={styles.card}>
        <div className={styles.cardHeader}>
          <h3 className={styles.cardTitle}>Recent Verified Events Log</h3>
          <span style={{ fontSize: '0.8125rem', color: 'var(--color-text-tertiary)' }}>
            Last 25 verified telemetry events
          </span>
        </div>

        <div className={styles.tableContainer}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Event Type</th>
                <th>Target / Details</th>
                <th>Device</th>
                <th>Relative Time</th>
                <th>Date</th>
              </tr>
            </thead>
            <tbody>
              {data?.recentEvents && data.recentEvents.length > 0 ? (
                data.recentEvents.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <span
                        className={`badge ${
                          ev.type === 'DOWNLOAD'
                            ? 'badge-success'
                            : ev.type === 'SEARCH'
                            ? 'badge-warning'
                            : 'badge-info'
                        }`}
                      >
                        {ev.type}
                      </span>
                    </td>
                    <td style={{ fontWeight: 600 }}>
                      {ev.type === 'SEARCH' ? (
                        <span>
                          Searched &ldquo;{ev.searchQuery || '—'}&rdquo;{' '}
                          <span style={{ fontWeight: 400, color: 'var(--color-text-secondary)' }}>
                            ({ev.resultCount ?? 0} results)
                          </span>
                        </span>
                      ) : ev.app?.name ? (
                        <span>
                          <Link href={`/admin/store/apps/${ev.app.slug}/edit`}>{ev.app.name}</Link>
                          {ev.appVersion?.versionName && (
                            <span style={{ marginLeft: 6, fontWeight: 400, color: 'var(--color-text-secondary)' }}>
                              v{ev.appVersion.versionName}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--color-text-secondary)' }}>Deleted App</span>
                      )}
                    </td>
                    <td style={{ color: 'var(--color-text-secondary)', fontSize: '0.8125rem' }}>
                      {ev.device || '—'}
                    </td>
                    <td style={{ color: 'var(--color-text-secondary)' }}>
                      {formatRelativeTime(ev.createdAt)}
                    </td>
                    <td style={{ fontSize: '0.75rem', color: 'var(--color-text-tertiary)' }}>
                      {formatDate(ev.createdAt)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={5} style={{ textAlign: 'center', padding: '20px', color: 'var(--color-text-secondary)' }}>
                    No telemetry events recorded yet
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

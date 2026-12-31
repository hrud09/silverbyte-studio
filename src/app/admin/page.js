import Link from 'next/link';
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Download,
  Eye,
  HardDrive,
  Package,
  Plus,
  Rocket,
  Share2,
  Smartphone,
  Upload,
  Globe,
  FolderTree,
  User,
  Cloud,
  AlertTriangle,
  Layers,
} from 'lucide-react';
import prisma from '@/lib/db';
import { getSession } from '@/lib/auth';
import { PORTFOLIO_SETTING_KEY } from '@/lib/constants';
import { isCloudStorageConfigured, getActiveBackend } from '@/lib/storage';
import { getUtcWindowStart, buildUtcDailySeries } from '@/lib/telemetry';
import { formatCompactNumber, formatFileSize, formatRelativeTime, getAppIconUrl } from '@/lib/utils';
import { countByGroup } from '@/lib/packs';
import styles from './dashboard.module.css';

export const dynamic = 'force-dynamic';

async function loadDashboard(userId) {
  const since = getUtcWindowStart(14);
  const [
    apps,
    published,
    drafts,
    archived,
    versions,
    categories,
    sharesAgg,
    assetsAgg,
    portfolio,
    sums,
    versionStorage,
    events,
    recentApps,
    adminUser,
  ] = await Promise.all([
    prisma.app.count(),
    prisma.app.count({ where: { status: 'PUBLISHED' } }),
    prisma.app.count({ where: { status: 'DRAFT' } }),
    prisma.app.count({ where: { status: 'ARCHIVED' } }),
    prisma.appVersion.count(),
    prisma.category.count(),
    prisma.quickShare.aggregate({
      where: { isActive: true },
      _count: { _all: true },
      _sum: { fileSize: true, downloads: true },
    }),
    prisma.gameAsset.aggregate({
      _count: { _all: true },
      _sum: { fileSize: true, downloads: true },
    }),
    prisma.setting.findUnique({ where: { key: PORTFOLIO_SETTING_KEY }, select: { id: true } }),
    prisma.app.aggregate({ _sum: { downloads: true, pageViews: true } }),
    prisma.appVersion.aggregate({ _sum: { fileSize: true } }),
    prisma.analyticsEvent.findMany({
      where: { type: { in: ['DOWNLOAD', 'PAGE_VIEW'] }, createdAt: { gte: since } },
      select: { type: true, createdAt: true, metadata: true },
    }),
    prisma.app.findMany({
      take: 6,
      orderBy: { updatedAt: 'desc' },
      select: {
        name: true,
        slug: true,
        status: true,
        downloads: true,
        updatedAt: true,
        assets: { where: { type: 'ICON' }, take: 1, select: { type: true, url: true } },
      },
    }),
    userId
      ? prisma.user.findUnique({
          where: { id: userId },
          select: { name: true, email: true, updatedAt: true, createdAt: true },
        })
      : null,
  ]);

  // Strict 14-day UTC daily series matching /admin/store and /admin/store/analytics
  const dailySeries = buildUtcDailySeries(events, since);

  const releaseStorage = versionStorage._sum.fileSize || 0;
  const shareStorage = sharesAgg._sum.fileSize || 0;
  const assetStorage = assetsAgg._sum.fileSize || 0;
  const totalStorage = releaseStorage + shareStorage + assetStorage;

  const isDefaultSeedProfile =
    adminUser &&
    adminUser.name === 'Admin' &&
    adminUser.email === 'admin@silverbytestudios.com' &&
    Math.abs(new Date(adminUser.updatedAt).getTime() - new Date(adminUser.createdAt).getTime()) < 2000;

  return {
    apps,
    published,
    drafts,
    archived,
    versions,
    categories,
    shares: sharesAgg._count._all || 0,
    shareDownloads: sharesAgg._sum.downloads || 0,
    assets: assetsAgg._count._all || 0,
    assetDownloads: assetsAgg._sum.downloads || 0,
    hasPortfolio: Boolean(portfolio),
    appDownloads: sums._sum.downloads || 0,
    views: sums._sum.pageViews || 0,
    storage: totalStorage,
    dl: dailySeries.map((x) => x.downloads),
    pv: dailySeries.map((x) => x.views),
    recentApps,
    cloudStorage: isCloudStorageConfigured(),
    storageBackend: getActiveBackend(),
    profileCustomized: Boolean(adminUser && !isDefaultSeedProfile),
  };
}

function Sparkline({ data }) {
  const max = Math.max(1, ...data);
  const w = 120;
  const h = 32;
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * w},${h - (v / max) * (h - 4) - 2}`).join(' ');
  return (
    <svg className={styles.spark} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      <polyline points={`0,${h} ${pts} ${w},${h}`} className={styles.sparkFill} />
      <polyline points={pts} className={styles.sparkLine} />
    </svg>
  );
}

function trend(series) {
  const a = series.slice(0, 7).reduce((s, n) => s + n, 0);
  const b = series.slice(7).reduce((s, n) => s + n, 0);
  if (!a && !b) return null;
  if (!a) return { up: true, label: 'New' };
  const pct = Math.round(((b - a) / a) * 100);
  return { up: pct >= 0, label: `${pct >= 0 ? '+' : ''}${pct}%` };
}

const QUICK_ACTIONS = [
  { href: '/admin/store/apps/new', label: 'New app', desc: 'Create a store listing', icon: Smartphone },
  { href: '/admin/store/releases', label: 'Publish release', desc: 'Upload an APK or build', icon: Rocket },
  { href: '/admin/assets/bulk-import', label: 'Import assets', desc: 'ZIP, itch.io, bulk files', icon: Upload },
  { href: '/admin/store/share/new', label: 'Share a file', desc: 'Private download link', icon: Share2 },
  { href: '/admin/portfolio', label: 'Edit portfolio', desc: 'Homepage & featured', icon: Globe },
  { href: '/admin/packs', label: 'Asset packs', desc: 'Production progress', icon: Layers },
  { href: '/admin/assets', label: 'Manage assets', desc: 'Browse the asset store', icon: Package },
];

export default async function AdminDashboard() {
  const session = await getSession();
  const [d, packsWorking, packSheets] = await Promise.all([
    loadDashboard(session?.user?.id),
    prisma.pack.count({ where: { stage: 'PRODUCTION', removedAt: null } }),
    countByGroup(),
  ]);
  const firstName = (session?.user?.name || 'there').split(' ')[0];
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const storageLabel =
    d.storageBackend === 'r2'
      ? 'Connect file storage (R2 active)'
      : d.storageBackend === 'github'
      ? 'Connect file storage (GitHub Releases active)'
      : 'Connect file storage (R2 / GitHub)';

  const steps = [
    { done: d.profileCustomized, label: 'Personalize your admin profile', href: '/admin/profile', icon: User },
    { done: d.cloudStorage, label: storageLabel, href: '/admin/store/settings', icon: Cloud },
    { done: d.hasPortfolio, label: 'Set up the portfolio homepage', href: '/admin/portfolio', icon: Globe },
    { done: d.categories > 0, label: 'Create your first category', href: '/admin/store/categories', icon: FolderTree },
    { done: d.apps > 0, label: 'Add your first app', href: '/admin/store/apps/new', icon: Smartphone },
    { done: d.versions > 0, label: 'Publish a release', href: '/admin/store/releases', icon: Rocket },
    { done: d.assets > 0, label: 'Import game assets', href: '/admin/assets/bulk-import', icon: Package },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const pct = Math.round((doneCount / steps.length) * 100);
  const nextStep = steps.find((s) => !s.done);

  const dlTrend = trend(d.dl);
  const pvTrend = trend(d.pv);

  const extraDownloadsParts = [];
  if (d.shareDownloads > 0) extraDownloadsParts.push(`${formatCompactNumber(d.shareDownloads)} shares`);
  if (d.assetDownloads > 0) extraDownloadsParts.push(`${formatCompactNumber(d.assetDownloads)} assets`);

  const storageParts = [`${d.versions} releases`, `${d.shares} shares`];
  if (d.assets > 0) storageParts.push(`${d.assets} assets`);

  const kpis = [
    {
      label: 'Store downloads',
      value: formatCompactNumber(d.appDownloads),
      sub: extraDownloadsParts.length > 0 ? `+ ${extraDownloadsParts.join(' · ')}` : undefined,
      icon: Download,
      series: d.dl,
      trend: dlTrend,
      href: '/admin/store/analytics',
    },
    {
      label: 'Store page views',
      value: formatCompactNumber(d.views),
      icon: Eye,
      series: d.pv,
      trend: pvTrend,
      href: '/admin/store/analytics',
    },
    {
      label: 'Apps',
      value: d.apps,
      sub: `${d.published} live · ${d.drafts} draft${d.archived ? ` · ${d.archived} archived` : ''}`,
      icon: Smartphone,
      href: '/admin/store/apps',
    },
    {
      label: 'Storage tracked',
      value: formatFileSize(d.storage),
      sub: storageParts.join(' · '),
      icon: HardDrive,
      href: '/admin/store/settings',
    },
    {
      label: 'Sheets to review',
      value: packSheets.review,
      sub: `${packsWorking} ${packsWorking === 1 ? 'pack' : 'packs'} in production`,
      icon: Layers,
      href: '/admin/packs/review',
    },
  ];

  return (
    <div className={styles.dashboard}>
      <header className={styles.pageHeader}>
        <div>
          <h1 className={styles.title}>
            {greeting}, {firstName}
          </h1>
          <p className={styles.subtitle}>Live studio overview — verified store, release, share, and asset metrics.</p>
        </div>
        <div className={styles.headerActions}>
          <Link href="/" target="_blank" className="btn btn-secondary">
            View site <ArrowUpRight size={15} />
          </Link>
          <Link href="/admin/store/apps/new" className="btn btn-primary">
            <Plus size={16} /> New app
          </Link>
        </div>
      </header>

      {doneCount < steps.length && (
        <section className={styles.setup} aria-label="Setup checklist">
          <div className={styles.setupIntro}>
            <div className={styles.ring} style={{ '--p': pct }}>
              <span>{pct}%</span>
            </div>
            <div>
              <h2 className={styles.sectionTitle}>Finish setting up your studio</h2>
              <p className={styles.muted}>
                {doneCount} of {steps.length} steps complete
                {nextStep ? ` · Next: ${nextStep.label.toLowerCase()}` : ''}
              </p>
              {nextStep && (
                <Link href={nextStep.href} className={`btn btn-primary btn-sm ${styles.setupCta}`}>
                  Continue setup <ArrowRight size={14} />
                </Link>
              )}
            </div>
          </div>
          <ol className={styles.steps}>
            {steps.map(({ done, label, href, icon: Icon }) => (
              <li key={label}>
                <Link href={href} className={`${styles.step} ${done ? styles.stepDone : ''}`}>
                  <span className={styles.stepCheck}>{done ? <Check size={13} strokeWidth={3} /> : <Icon size={13} />}</span>
                  <span className={styles.stepLabel}>{label}</span>
                  {!done && <ArrowRight size={14} className={styles.stepArrow} />}
                </Link>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section className={styles.kpis}>
        {kpis.map(({ label, value, sub, icon: Icon, series, trend: t, href }) => (
          <Link key={label} href={href} className={styles.kpi}>
            <div className={styles.kpiTop}>
              <span className={styles.kpiLabel}>
                <Icon size={15} /> {label}
              </span>
              {t && <span className={`${styles.trend} ${t.up ? styles.up : styles.down}`}>{t.label}</span>}
            </div>
            <div className={styles.kpiValue}>{value}</div>
            {series ? (
              <>
                <Sparkline data={series} />
                {sub && <div className={styles.kpiSub}>{sub}</div>}
              </>
            ) : (
              <div className={styles.kpiSub}>{sub}</div>
            )}
          </Link>
        ))}
      </section>

      <div className={styles.grid}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.sectionTitle}>Quick actions</h2>
            <span className={styles.muted}>
              Press <kbd className={styles.kbd}>⌘K</kbd> anywhere
            </span>
          </div>
          <div className={styles.actions}>
            {QUICK_ACTIONS.map(({ href, label, desc, icon: Icon }) => (
              <Link key={href + label} href={href} className={styles.action}>
                <span className={styles.actionIcon}>
                  <Icon size={18} />
                </span>
                <span className={styles.actionText}>
                  <strong>{label}</strong>
                  <small>{desc}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.sectionTitle}>Recently updated</h2>
            <Link href="/admin/store/apps" className={styles.link}>
              View all
            </Link>
          </div>
          {d.recentApps.length === 0 ? (
            <div className={styles.empty}>
              <AlertTriangle size={18} />
              <p>No apps yet. Create your first one to see it here.</p>
              <Link href="/admin/store/apps/new" className="btn btn-secondary btn-sm">
                <Plus size={14} /> New app
              </Link>
            </div>
          ) : (
            <ul className={styles.recent}>
              {d.recentApps.map((a) => (
                <li key={a.slug}>
                  <Link href={`/admin/store/apps/${a.slug}/edit`} className={styles.recentRow}>
                    <img
                      src={getAppIconUrl(a)}
                      alt=""
                      className={styles.recentAvatar}
                      style={{ objectFit: 'cover' }}
                    />
                    <span className={styles.recentName}>{a.name}</span>
                    <span className={`${styles.status} ${styles[`s_${a.status}`] || ''}`}>{a.status.toLowerCase()}</span>
                    <span className={styles.recentTime}>{formatRelativeTime(a.updatedAt)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

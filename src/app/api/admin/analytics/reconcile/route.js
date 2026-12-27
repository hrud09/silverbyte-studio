import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { parseEventMetadata } from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

const BOT_OR_ADMIN_UA =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|facebot|twitterbot|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|curl\/|wget\//i;

function isPollutedEvent(ev) {
  const meta = parseEventMetadata(ev.metadata);
  const ref = String(meta.referer || meta.referrer || '');
  if (ref.includes('/admin')) return true;

  const ua = String(meta.userAgent || '');
  if (ua && BOT_OR_ADMIN_UA.test(ua)) return true;

  if (ev.type === 'SEARCH') {
    const q = String(meta.query || '').trim();
    if (q.length < 2) return true;
  }

  return false;
}

/**
 * Reconcile or Clean-Reset Analytics & Counters so the database is 100% internally consistent.
 *
 * Modes:
 * - "audit" (GET): Read-only diagnostic report showing any drift or polluted events.
 * - "reconcile" (POST { mode: "reconcile" }):
 *     1. Purges any AnalyticsEvent rows created by `/admin` edits, bots, or 1-char typing noise.
 *     2. Recomputes exact per-app `downloads`, `pageViews`, and per-version `downloads`
 *        strictly from verified `AnalyticsEvent` rows so lifetime KPIs and timelines match 100%.
 * - "reset" (POST { mode: "reset" }):
 *     Wipes all historical test AnalyticsEvent rows and resets all App, AppVersion, QuickShare,
 *     and GameAsset download/pageview counters to 0 for a clean production launch slate.
 */
async function buildAuditReport() {
  const [apps, versions, events] = await Promise.all([
    prisma.app.findMany({
      select: { id: true, slug: true, name: true, downloads: true, pageViews: true },
    }),
    prisma.appVersion.findMany({
      select: { id: true, appId: true, versionName: true, downloads: true },
    }),
    prisma.analyticsEvent.findMany({
      select: { id: true, type: true, appId: true, appVersionId: true, metadata: true },
    }),
  ]);

  const pollutedIds = [];
  const cleanAppDownloads = new Map();
  const cleanAppViews = new Map();
  const cleanVersionDownloads = new Map();
  let cleanSearches = 0;

  for (const ev of events) {
    if (isPollutedEvent(ev)) {
      pollutedIds.push(ev.id);
      continue;
    }
    if (ev.type === 'DOWNLOAD') {
      if (ev.appId) {
        cleanAppDownloads.set(ev.appId, (cleanAppDownloads.get(ev.appId) || 0) + 1);
      }
      if (ev.appVersionId) {
        cleanVersionDownloads.set(
          ev.appVersionId,
          (cleanVersionDownloads.get(ev.appVersionId) || 0) + 1
        );
      }
    } else if (ev.type === 'PAGE_VIEW') {
      if (ev.appId) {
        cleanAppViews.set(ev.appId, (cleanAppViews.get(ev.appId) || 0) + 1);
      }
    } else if (ev.type === 'SEARCH') {
      cleanSearches += 1;
    }
  }

  const appMismatches = [];
  for (const app of apps) {
    const expectedDl = cleanAppDownloads.get(app.id) || 0;
    const expectedPv = cleanAppViews.get(app.id) || 0;
    if ((app.downloads || 0) !== expectedDl || (app.pageViews || 0) !== expectedPv) {
      appMismatches.push({
        id: app.id,
        slug: app.slug,
        name: app.name,
        currentDownloads: app.downloads || 0,
        verifiedDownloads: expectedDl,
        currentViews: app.pageViews || 0,
        verifiedViews: expectedPv,
      });
    }
  }

  const versionMismatches = [];
  for (const ver of versions) {
    const expectedDl = cleanVersionDownloads.get(ver.id) || 0;
    if ((ver.downloads || 0) !== expectedDl) {
      versionMismatches.push({
        id: ver.id,
        appId: ver.appId,
        versionName: ver.versionName,
        currentDownloads: ver.downloads || 0,
        verifiedDownloads: expectedDl,
      });
    }
  }

  return {
    totalEvents: events.length,
    pollutedEventCount: pollutedIds.length,
    pollutedIds,
    cleanAppDownloads,
    cleanAppViews,
    cleanVersionDownloads,
    cleanSearches,
    appMismatches,
    versionMismatches,
    isClean:
      pollutedIds.length === 0 && appMismatches.length === 0 && versionMismatches.length === 0,
  };
}

export async function GET() {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const report = await buildAuditReport();
    return apiResponse({
      totalEvents: report.totalEvents,
      pollutedEventCount: report.pollutedEventCount,
      appMismatchCount: report.appMismatches.length,
      versionMismatchCount: report.versionMismatches.length,
      appMismatches: report.appMismatches,
      versionMismatches: report.versionMismatches,
      isClean: report.isClean,
    });
  } catch (error) {
    console.error('Analytics audit error:', error);
    return apiError(error.message || 'Failed to audit analytics', 500);
  }
}

export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    const mode = body.mode || 'reconcile';

    if (mode === 'reset') {
      const [deletedEvents] = await prisma.$transaction([
        prisma.analyticsEvent.deleteMany({}),
        prisma.app.updateMany({ data: { downloads: 0, pageViews: 0 } }),
        prisma.appVersion.updateMany({ data: { downloads: 0 } }),
        prisma.quickShare.updateMany({ data: { downloads: 0, lastDownloadAt: null } }),
        prisma.gameAsset.updateMany({ data: { downloads: 0 } }),
      ]);

      return apiResponse({
        mode: 'reset',
        deletedEvents: deletedEvents.count,
        message: 'All analytics events and download/view counters have been reset to 0.',
      });
    }

    // Default: "reconcile" — purge admin/bot noise and sync all App & AppVersion counters to verified events
    const report = await buildAuditReport();
    const ops = [];

    if (report.pollutedIds.length > 0) {
      ops.push(
        prisma.analyticsEvent.deleteMany({
          where: { id: { in: report.pollutedIds } },
        })
      );
    }

    for (const m of report.appMismatches) {
      ops.push(
        prisma.app.update({
          where: { id: m.id },
          data: {
            downloads: m.verifiedDownloads,
            pageViews: m.verifiedViews,
          },
        })
      );
    }

    for (const vm of report.versionMismatches) {
      ops.push(
        prisma.appVersion.update({
          where: { id: vm.id },
          data: {
            downloads: vm.verifiedDownloads,
          },
        })
      );
    }

    if (ops.length > 0) {
      await prisma.$transaction(ops);
    }

    return apiResponse({
      mode: 'reconcile',
      purgedPollutedEvents: report.pollutedIds.length,
      reconciledApps: report.appMismatches.length,
      reconciledVersions: report.versionMismatches.length,
      message:
        ops.length === 0
          ? 'All counters and events are already 100% synchronized and clean.'
          : `Cleaned ${report.pollutedIds.length} admin/bot events and synchronized ${report.appMismatches.length} app(s) and ${report.versionMismatches.length} release(s).`,
    });
  } catch (error) {
    console.error('Analytics reconcile error:', error);
    return apiError(error.message || 'Failed to reconcile analytics', 500);
  }
}

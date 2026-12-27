import prisma from '@/lib/db';
import { apiResponse, apiError, getAppIconUrl } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import {
  getUtcWindowStart,
  buildUtcDailySeries,
  computePercentDelta,
  parseEventMetadata,
} from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const { searchParams } = new URL(request.url);
    const rangeParam = searchParams.get('range') || '30d';
    const daysParam = searchParams.get('days');

    const isAllTime = rangeParam === 'all';
    let rangeDays = 30;
    if (rangeParam === '7d') rangeDays = 7;
    else if (rangeParam === '30d') rangeDays = 30;
    else if (rangeParam === '90d') rangeDays = 90;
    else if (!isAllTime && daysParam) {
      const parsed = parseInt(daysParam, 10);
      if (!isNaN(parsed) && parsed > 0) rangeDays = parsed;
    }

    // Determine exact UTC time window (and previous comparison window when not All Time)
    let startDate = null;
    let prevStartDate = null;

    if (isAllTime) {
      const [oldestEvent, oldestApp] = await Promise.all([
        prisma.analyticsEvent.findFirst({
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        }),
        prisma.app.findFirst({
          orderBy: { createdAt: 'asc' },
          select: { createdAt: true },
        }),
      ]);

      const candidates = [oldestEvent?.createdAt, oldestApp?.createdAt].filter(Boolean);
      if (candidates.length > 0) {
        const earliest = new Date(Math.min(...candidates.map((d) => new Date(d).getTime())));
        startDate = new Date(
          Date.UTC(earliest.getUTCFullYear(), earliest.getUTCMonth(), earliest.getUTCDate())
        );
      } else {
        startDate = getUtcWindowStart(30);
      }
    } else {
      startDate = getUtcWindowStart(rangeDays);
      prevStartDate = getUtcWindowStart(rangeDays * 2);
    }

    const querySince = prevStartDate || startDate;

    // 1. Fetch aggregate metrics, apps, categories, and verified telemetry events
    const [
      allApps,
      categoriesWithApps,
      windowEvents,
      searchEvents,
      rawRecentEventsList,
      quickSharesAgg,
      gameAssetsAgg,
      eventCountsByType,
    ] = await Promise.all([
      prisma.app.findMany({
        select: {
          id: true,
          slug: true,
          name: true,
          status: true,
          downloads: true,
          pageViews: true,
          category: { select: { id: true, name: true, color: true, slug: true } },
          assets: { where: { type: 'ICON' }, take: 1, select: { type: true, url: true } },
        },
      }),
      prisma.category.findMany({
        orderBy: { order: 'asc' },
        include: {
          apps: {
            select: {
              id: true,
              status: true,
              downloads: true,
              pageViews: true,
            },
          },
        },
      }),
      prisma.analyticsEvent.findMany({
        where: {
          type: { in: ['DOWNLOAD', 'PAGE_VIEW'] },
          ...(isAllTime ? {} : { createdAt: { gte: querySince } }),
        },
        select: {
          type: true,
          appId: true,
          appVersionId: true,
          metadata: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.analyticsEvent.findMany({
        where: {
          type: 'SEARCH',
          ...(isAllTime ? {} : { createdAt: { gte: startDate } }),
        },
        select: {
          metadata: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.analyticsEvent.findMany({
        orderBy: { createdAt: 'desc' },
        take: 25,
        include: {
          app: { select: { name: true, slug: true } },
          appVersion: { select: { versionName: true } },
        },
      }),
      prisma.quickShare.aggregate({
        _count: { _all: true },
        _sum: { downloads: true },
      }),
      prisma.gameAsset.aggregate({
        _count: { _all: true },
        _sum: { downloads: true },
      }),
      prisma.analyticsEvent.groupBy({
        by: ['type'],
        _count: { _all: true },
      }),
    ]);

    const totalApps = allApps.length;
    const publishedApps = allApps.filter((a) => a.status === 'PUBLISHED');
    const totalPublishedApps = publishedApps.length;

    const totalDownloads = allApps.reduce((sum, a) => sum + (a.downloads || 0), 0);
    const publishedDownloads = publishedApps.reduce((sum, a) => sum + (a.downloads || 0), 0);
    const totalViews = allApps.reduce((sum, a) => sum + (a.pageViews || 0), 0);

    // Split events into current period vs previous period
    const currentEvents = isAllTime
      ? windowEvents
      : windowEvents.filter((e) => e.createdAt >= startDate);
    const previousEvents = isAllTime
      ? []
      : windowEvents.filter((e) => e.createdAt >= prevStartDate && e.createdAt < startDate);

    let periodDownloads = 0;
    let periodViews = 0;
    const uniqueVisitorHashes = new Set();
    let viewsWithoutHash = 0;

    const appPeriodDownloadsMap = {};
    const appPeriodViewsMap = {};
    const deviceBreakdownMap = {};

    for (const evt of currentEvents) {
      const meta = parseEventMetadata(evt.metadata);
      if (meta.device) {
        deviceBreakdownMap[meta.device] = (deviceBreakdownMap[meta.device] || 0) + 1;
      }

      if (evt.type === 'DOWNLOAD') {
        periodDownloads += 1;
        if (evt.appId) {
          appPeriodDownloadsMap[evt.appId] = (appPeriodDownloadsMap[evt.appId] || 0) + 1;
        }
      } else if (evt.type === 'PAGE_VIEW') {
        periodViews += 1;
        if (evt.appId) {
          appPeriodViewsMap[evt.appId] = (appPeriodViewsMap[evt.appId] || 0) + 1;
        }
        if (meta.visitorHash) uniqueVisitorHashes.add(meta.visitorHash);
        else viewsWithoutHash += 1;
      }
    }

    // For "All Time", if historical counters exist without older event rows, reflect exact truth:
    // keep event-derived period metrics AND expose lifetime totals clearly.
    const periodUniqueVisitors = uniqueVisitorHashes.size + viewsWithoutHash;

    let prevDownloads = 0;
    let prevViews = 0;
    for (const evt of previousEvents) {
      if (evt.type === 'DOWNLOAD') prevDownloads += 1;
      else if (evt.type === 'PAGE_VIEW') prevViews += 1;
    }

    const conversionNum = periodViews > 0 ? (periodDownloads / periodViews) * 100 : 0;
    const prevConversionNum = prevViews > 0 ? (prevDownloads / prevViews) * 100 : 0;
    const lifetimeConversionNum = totalViews > 0 ? (totalDownloads / totalViews) * 100 : 0;

    const conversionRate = `${conversionNum.toFixed(1)}%`;
    const lifetimeConversionRate = `${lifetimeConversionNum.toFixed(1)}%`;

    const downloadsChange = isAllTime ? undefined : computePercentDelta(periodDownloads, prevDownloads);
    const viewsChange = isAllTime ? undefined : computePercentDelta(periodViews, prevViews);
    const conversionChangePts = isAllTime
      ? undefined
      : prevViews > 0
      ? Number((conversionNum - prevConversionNum).toFixed(1))
      : conversionNum > 0
      ? null
      : 0;

    // Build contiguous UTC daily series
    const timeline = buildUtcDailySeries(currentEvents, startDate);

    // Top apps ranked by period downloads (when > 0) then total downloads, including real iconUrl
    const topApps = allApps
      .filter((app) => app.status === 'PUBLISHED' || (app.downloads || 0) > 0 || (app.pageViews || 0) > 0)
      .map((app) => {
        const pDownloads = appPeriodDownloadsMap[app.id] || 0;
        const pViews = appPeriodViewsMap[app.id] || 0;
        const tDownloads = app.downloads || 0;
        const tViews = app.pageViews || 0;
        const appConversion = tViews > 0 ? ((tDownloads / tViews) * 100).toFixed(1) : '0.0';
        const periodConversion = pViews > 0 ? ((pDownloads / pViews) * 100).toFixed(1) : '0.0';

        return {
          id: app.id,
          slug: app.slug,
          name: app.name,
          status: app.status,
          iconUrl: getAppIconUrl(app),
          category: app.category?.name || 'Uncategorized',
          categoryColor: app.category?.color || '#757575',
          periodDownloads: pDownloads,
          periodViews: pViews,
          periodConversionRate: periodConversion,
          totalDownloads: tDownloads,
          totalViews: tViews,
          conversionRate: appConversion,
        };
      })
      .sort((a, b) => b.totalDownloads - a.totalDownloads || b.periodDownloads - a.periodDownloads)
      .slice(0, 15);

    // Category distribution breakdown (tracks both period and lifetime accurately)
    const categoryBreakdown = categoriesWithApps.map((cat) => {
      const publishedCatApps = cat.apps.filter((a) => a.status === 'PUBLISHED');
      const catDownloads = cat.apps.reduce((sum, a) => sum + (a.downloads || 0), 0);
      const catViews = cat.apps.reduce((sum, a) => sum + (a.pageViews || 0), 0);
      const catPeriodDownloads = cat.apps.reduce(
        (sum, a) => sum + (appPeriodDownloadsMap[a.id] || 0),
        0
      );
      const catPeriodViews = cat.apps.reduce((sum, a) => sum + (appPeriodViewsMap[a.id] || 0), 0);
      const catConversion = catViews > 0 ? ((catDownloads / catViews) * 100).toFixed(1) : '0.0';

      return {
        id: cat.id,
        name: cat.name,
        color: cat.color,
        slug: cat.slug,
        appCount: publishedCatApps.length,
        totalAppCount: cat.apps.length,
        periodDownloads: catPeriodDownloads,
        periodViews: catPeriodViews,
        downloads: catDownloads,
        pageViews: catViews,
        conversionRate: catConversion,
      };
    });

    // Aggregate top search queries in the selected window
    const searchCounts = new Map();
    for (const s of searchEvents) {
      const meta = parseEventMetadata(s.metadata);
      const q = String(meta.query || '').trim();
      if (!q) continue;
      const key = q.toLowerCase();
      const existing = searchCounts.get(key);
      if (existing) {
        existing.count += 1;
        existing.lastResultCount = meta.resultCount ?? existing.lastResultCount;
      } else {
        searchCounts.set(key, {
          query: q,
          count: 1,
          lastResultCount: meta.resultCount ?? 0,
        });
      }
    }
    const topSearches = Array.from(searchCounts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    // Format recent events with parsed metadata (search query, version, device, referrer)
    const recentEvents = rawRecentEventsList.map((ev) => {
      const meta = parseEventMetadata(ev.metadata);
      return {
        id: ev.id,
        type: ev.type,
        createdAt: ev.createdAt,
        app: ev.app,
        appVersion: ev.appVersion || (meta.versionName ? { versionName: meta.versionName } : null),
        searchQuery: ev.type === 'SEARCH' ? meta.query || '' : null,
        resultCount: ev.type === 'SEARCH' ? meta.resultCount ?? null : null,
        device: meta.device || null,
        source: meta.source || null,
        referrerHost: meta.referrerHost || null,
      };
    });

    // Integrity check: compare lifetime counters vs total recorded ledger events
    const ledgerTotals = { DOWNLOAD: 0, PAGE_VIEW: 0, SEARCH: 0 };
    for (const group of eventCountsByType) {
      ledgerTotals[group.type] = group._count._all;
    }

    return apiResponse({
      range: rangeParam,
      isAllTime,
      windowStartUtc: startDate.toISOString(),
      kpis: {
        periodDownloads,
        periodViews,
        periodUniqueVisitors,
        periodSearches: searchEvents.length,
        conversionRate,
        lifetimeConversionRate,
        downloadsChange,
        viewsChange,
        conversionChangePts,
        totalApps,
        publishedApps: totalPublishedApps,
        totalDownloads,
        publishedDownloads,
        totalViews,
        quickShareDownloads: quickSharesAgg._sum.downloads || 0,
        totalQuickShares: quickSharesAgg._count._all || 0,
        gameAssetDownloads: gameAssetsAgg._sum.downloads || 0,
        totalGameAssets: gameAssetsAgg._count._all || 0,
      },
      integrity: {
        counterDownloads: totalDownloads,
        ledgerDownloads: ledgerTotals.DOWNLOAD,
        counterViews: totalViews,
        ledgerViews: ledgerTotals.PAGE_VIEW,
        ledgerSearches: ledgerTotals.SEARCH,
        isSynced:
          totalDownloads === ledgerTotals.DOWNLOAD && totalViews === ledgerTotals.PAGE_VIEW,
      },
      summary: {
        totalApps,
        totalPublishedApps,
        totalDownloads,
        totalPageViews: totalViews,
      },
      timeline,
      topApps,
      categoryBreakdown,
      categoryStats: categoryBreakdown,
      topSearches,
      deviceBreakdown: deviceBreakdownMap,
      recentEvents,
    });
  } catch (error) {
    console.error('Error in analytics endpoint:', error);
    return apiError(error.message || 'Failed to fetch analytics', 500);
  }
}

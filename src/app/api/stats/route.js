import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { getUtcWindowStart, buildUtcDailySeries, parseEventMetadata } from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const [
      totalApps,
      publishedApps,
      draftApps,
      archivedApps,
      totalReleases,
      publishedReleases,
      apps,
      versions,
      recentReleases,
      rawRecentEvents,
      categories,
      quickSharesAgg,
      gameAssetsAgg,
    ] = await Promise.all([
      prisma.app.count(),
      prisma.app.count({ where: { status: 'PUBLISHED' } }),
      prisma.app.count({ where: { status: 'DRAFT' } }),
      prisma.app.count({ where: { status: 'ARCHIVED' } }),
      prisma.appVersion.count(),
      prisma.appVersion.count({ where: { status: 'PUBLISHED' } }),
      prisma.app.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          downloads: true,
          pageViews: true,
          status: true,
          categoryId: true,
          category: { select: { name: true, color: true } },
          assets: { where: { type: 'ICON' }, take: 1, select: { type: true, url: true } },
        },
      }),
      prisma.appVersion.findMany({
        select: { fileSize: true, downloads: true },
      }),
      prisma.appVersion.findMany({
        take: 5,
        orderBy: { createdAt: 'desc' },
        include: {
          app: {
            select: {
              id: true,
              name: true,
              slug: true,
              assets: { where: { type: 'ICON' }, take: 1, select: { type: true, url: true } },
            },
          },
        },
      }),
      prisma.analyticsEvent.findMany({
        take: 10,
        orderBy: { createdAt: 'desc' },
        include: {
          app: {
            select: {
              name: true,
              slug: true,
            },
          },
          appVersion: {
            select: {
              versionName: true,
            },
          },
        },
      }),
      prisma.category.findMany({
        include: {
          _count: { select: { apps: true } },
        },
      }),
      prisma.quickShare.aggregate({
        where: { isActive: true },
        _count: { _all: true },
        _sum: { downloads: true, fileSize: true },
      }),
      prisma.gameAsset.aggregate({
        _count: { _all: true },
        _sum: { downloads: true, fileSize: true },
      }),
    ]);

    // Aggregate downloads, views, & storage accurately
    const totalDownloads = apps.reduce((sum, a) => sum + (a.downloads || 0), 0);
    const publishedDownloads = apps
      .filter((a) => a.status === 'PUBLISHED')
      .reduce((sum, a) => sum + (a.downloads || 0), 0);
    const totalPageViews = apps.reduce((sum, a) => sum + (a.pageViews || 0), 0);
    const releaseStorageBytes = versions.reduce((sum, v) => sum + (v.fileSize || 0), 0);
    const quickShareStorageBytes = quickSharesAgg._sum.fileSize || 0;
    const gameAssetStorageBytes = gameAssetsAgg._sum.fileSize || 0;
    const totalStorageBytes = releaseStorageBytes;
    const studioTotalStorageBytes = releaseStorageBytes + quickShareStorageBytes + gameAssetStorageBytes;

    // Daily downloads & views for the last 180 UTC days.
    // The dashboard slices this into 7/30/90-day windows and compares each with the window before it.
    const TREND_DAYS = 180;
    const since = getUtcWindowStart(TREND_DAYS);

    const [trendEvents, draftAppList, appsWithoutRelease, releasesWithoutFile, draftReleaseCount] =
      await Promise.all([
        prisma.analyticsEvent.findMany({
          where: { type: { in: ['DOWNLOAD', 'PAGE_VIEW'] }, createdAt: { gte: since } },
          select: { type: true, createdAt: true, metadata: true },
        }),
        prisma.app.findMany({
          where: { status: 'DRAFT' },
          orderBy: { updatedAt: 'desc' },
          take: 5,
          select: { id: true, name: true, slug: true, updatedAt: true },
        }),
        prisma.app.findMany({
          where: { status: 'PUBLISHED', versions: { none: { status: 'PUBLISHED' } } },
          take: 5,
          select: { id: true, name: true, slug: true },
        }),
        prisma.appVersion.findMany({
          where: {
            status: 'PUBLISHED',
            platform: { not: 'Web' },
            OR: [{ filePath: null }, { filePath: '' }],
          },
          take: 5,
          select: { id: true, versionName: true, app: { select: { name: true, slug: true } } },
        }),
        prisma.appVersion.count({ where: { status: 'DRAFT' } }),
      ]);

    const dailyTrend = buildUtcDailySeries(trendEvents, since);

    const attention = {
      draftApps: draftAppList,
      draftAppCount: draftApps,
      appsWithoutRelease,
      releasesWithoutFile,
      draftReleaseCount,
    };

    const recentEvents = rawRecentEvents.map((ev) => {
      const meta = parseEventMetadata(ev.metadata);
      return {
        id: ev.id,
        type: ev.type,
        createdAt: ev.createdAt,
        app: ev.app,
        appVersion: ev.appVersion,
        searchQuery: ev.type === 'SEARCH' ? meta.query || '' : null,
        resultCount: ev.type === 'SEARCH' ? meta.resultCount ?? null : null,
        device: meta.device || null,
      };
    });

    // Top apps by download
    const topApps = [...apps].sort((a, b) => (b.downloads || 0) - (a.downloads || 0)).slice(0, 6);

    return apiResponse({
      stats: {
        totalApps,
        publishedApps,
        draftApps,
        archivedApps,
        totalDownloads,
        publishedDownloads,
        totalPageViews,
        totalReleases,
        publishedReleases,
        totalStorageBytes,
        studioTotalStorageBytes,
        activeQuickShares: quickSharesAgg._count._all || 0,
        quickShareDownloads: quickSharesAgg._sum.downloads || 0,
        totalGameAssets: gameAssetsAgg._count._all || 0,
        gameAssetDownloads: gameAssetsAgg._sum.downloads || 0,
      },
      dailyTrend,
      attention,
      generatedAt: new Date().toISOString(),
      topApps,
      recentReleases,
      recentEvents,
      categories,
    });
  } catch (error) {
    console.error('Error fetching admin stats:', error);
    return apiError(error.message || 'Failed to fetch stats', 500);
  }
}

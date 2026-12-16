import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';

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
      recentEvents,
      categories,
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
          assets: { where: { type: 'ICON' }, take: 1 },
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
              assets: { where: { type: 'ICON' }, take: 1 },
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
        },
      }),
      prisma.category.findMany({
        include: {
          _count: { select: { apps: true } },
        },
      }),
    ]);

    // Aggregate downloads & storage
    const totalDownloads = apps.reduce((sum, a) => sum + (a.downloads || 0), 0);
    const totalPageViews = apps.reduce((sum, a) => sum + (a.pageViews || 0), 0);
    const totalStorageBytes = versions.reduce((sum, v) => sum + (v.fileSize || 0), 0);

    // Daily downloads & views for the last 180 days. The dashboard slices this into
    // 7/30/90-day windows and compares each with the window before it.
    const TREND_DAYS = 180;
    const since = new Date();
    since.setUTCHours(0, 0, 0, 0);
    since.setUTCDate(since.getUTCDate() - (TREND_DAYS - 1));

    const [trendEvents, draftAppList, appsWithoutRelease, releasesWithoutFile, draftReleaseCount] = await Promise.all([
      prisma.analyticsEvent.findMany({
        where: { type: { in: ['DOWNLOAD', 'PAGE_VIEW'] }, createdAt: { gte: since } },
        select: { type: true, createdAt: true },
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
        where: { status: 'PUBLISHED', platform: { not: 'Web' }, OR: [{ filePath: null }, { filePath: '' }] },
        take: 5,
        select: { id: true, versionName: true, app: { select: { name: true, slug: true } } },
      }),
      prisma.appVersion.count({ where: { status: 'DRAFT' } }),
    ]);

    const dailyDataMap = {};
    for (let i = 0; i < TREND_DAYS; i++) {
      const d = new Date(since);
      d.setUTCDate(since.getUTCDate() + i);
      const dateKey = d.toISOString().split('T')[0];
      const label = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      dailyDataMap[dateKey] = { date: dateKey, label, downloads: 0, views: 0 };
    }
    trendEvents.forEach((ev) => {
      const bucket = dailyDataMap[ev.createdAt.toISOString().split('T')[0]];
      if (!bucket) return;
      if (ev.type === 'DOWNLOAD') bucket.downloads += 1;
      else bucket.views += 1;
    });
    const dailyTrend = Object.values(dailyDataMap);

    const attention = {
      draftApps: draftAppList,
      draftAppCount: draftApps,
      appsWithoutRelease,
      releasesWithoutFile,
      draftReleaseCount,
    };

    // Top apps by download
    const topApps = [...apps]
      .sort((a, b) => b.downloads - a.downloads)
      .slice(0, 6);

    return apiResponse({
      stats: {
        totalApps,
        publishedApps,
        draftApps,
        archivedApps,
        totalDownloads,
        totalPageViews,
        totalReleases,
        publishedReleases,
        totalStorageBytes,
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

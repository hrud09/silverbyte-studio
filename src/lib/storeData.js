import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import prisma from '@/lib/db';
import { serializeGameAsset, normalizeGalleryInput, normalizeItchMetaInput } from '@/lib/gameAssets';

/**
 * Shared cached & lean database accessors for the App Store and Assets Store.
 * Combines Next.js Data Cache (unstable_cache with tag revalidation) with
 * React.cache() for per-request deduplication between generateMetadata & pages.
 */

const _getPopulatedCategories = unstable_cache(
  async () => {
    const rawCategories = await prisma.category.findMany({
      orderBy: { order: 'asc' },
      include: {
        _count: {
          select: {
            apps: { where: { status: 'PUBLISHED' } },
          },
        },
      },
    });
    return rawCategories.filter((cat) => (cat._count?.apps || 0) > 0);
  },
  ['store-populated-categories-v1'],
  { tags: ['store-categories', 'store-apps'], revalidate: 120 }
);

export const getPopulatedCategories = cache(async () => {
  try {
    return await _getPopulatedCategories();
  } catch (err) {
    console.error('Error fetching populated categories:', err);
    return [];
  }
});

const _getPublishedStoreApps = unstable_cache(
  async () => {
    const apps = await prisma.app.findMany({
      where: { status: 'PUBLISHED' },
      select: {
        id: true,
        slug: true,
        name: true,
        shortDescription: true,
        developerType: true,
        developerName: true,
        appType: true,
        featured: true,
        featuredOrder: true,
        isTesting: true,
        testingTrack: true,
        playStoreUrl: true,
        playStoreWebUrl: true,
        webAppUrl: true,
        downloads: true,
        updatedAt: true,
        createdAt: true,
        category: {
          select: { id: true, slug: true, name: true, icon: true, color: true },
        },
        versions: {
          where: { status: 'PUBLISHED' },
          orderBy: { versionCode: 'desc' },
          take: 1,
          select: {
            id: true,
            versionName: true,
            versionCode: true,
            fileSize: true,
            filePath: true,
            platform: true,
            createdAt: true,
          },
        },
        assets: {
          where: { type: { in: ['ICON', 'FEATURE'] } },
          orderBy: { order: 'asc' },
          select: { id: true, type: true, url: true, order: true },
        },
      },
      orderBy: [
        { featured: 'desc' },
        { featuredOrder: 'asc' },
        { downloads: 'desc' },
      ],
    });

    return apps.map((app) => ({
      ...app,
      latestVersion: app.versions[0] || null,
    }));
  },
  ['store-published-apps-v1'],
  { tags: ['store-apps'], revalidate: 60 }
);

export const getPublishedStoreApps = cache(async () => {
  try {
    return await _getPublishedStoreApps();
  } catch (err) {
    console.error('Error fetching published store apps:', err);
    return [];
  }
});

export const getPublishedAppBySlug = cache(async (slug) => {
  const fetcher = unstable_cache(
    async (s) => {
      return prisma.app.findUnique({
        where: { slug: s },
        include: {
          category: true,
          versions: {
            where: { status: 'PUBLISHED' },
            orderBy: { versionCode: 'desc' },
          },
          assets: {
            orderBy: { order: 'asc' },
          },
        },
      });
    },
    ['store-app-by-slug-v1', slug],
    { tags: ['store-apps', `app-${slug}`], revalidate: 60 }
  );
  try {
    return await fetcher(slug);
  } catch (err) {
    console.error(`Error fetching app "${slug}":`, err);
    return null;
  }
});

export const getMoreStoreApps = cache(async (excludeId, isSilverByte) => {
  const fetcher = unstable_cache(
    async (id, sb) => {
      const apps = await prisma.app.findMany({
        where: {
          status: 'PUBLISHED',
          id: { not: id },
          developerType: sb ? 'SILVER_BYTE' : 'OTHER',
        },
        select: {
          id: true,
          slug: true,
          name: true,
          shortDescription: true,
          developerType: true,
          developerName: true,
          appType: true,
          featured: true,
          isTesting: true,
          testingTrack: true,
          playStoreUrl: true,
          playStoreWebUrl: true,
          webAppUrl: true,
          downloads: true,
          updatedAt: true,
          category: { select: { id: true, slug: true, name: true } },
          versions: {
            where: { status: 'PUBLISHED' },
            orderBy: { versionCode: 'desc' },
            take: 1,
            select: {
              id: true,
              versionName: true,
              fileSize: true,
              filePath: true,
              createdAt: true,
            },
          },
          assets: {
            where: { type: 'ICON' },
            orderBy: { order: 'asc' },
            take: 1,
            select: { id: true, type: true, url: true },
          },
        },
        orderBy: [{ downloads: 'desc' }],
        take: 6,
      });
      return apps.map((a) => ({ ...a, latestVersion: a.versions[0] || null }));
    },
    ['store-more-apps-v1', excludeId, String(isSilverByte)],
    { tags: ['store-apps'], revalidate: 120 }
  );
  try {
    return await fetcher(excludeId, isSilverByte);
  } catch {
    return [];
  }
});

export const getCategoryBySlug = cache(async (slug) => {
  const fetcher = unstable_cache(
    async (s) => prisma.category.findUnique({ where: { slug: s } }),
    ['store-category-by-slug-v1', slug],
    { tags: ['store-categories'], revalidate: 120 }
  );
  try {
    return await fetcher(slug);
  } catch {
    return null;
  }
});

/**
 * Slim list serializer for /assets-store grid — omits heavy richHtml, details,
 * and full itchMetaJson blobs to keep SSR HTML & API payloads tiny.
 */
export function serializeGameAssetSummary(asset) {
  if (!asset) return null;
  const base = serializeGameAsset(asset);
  const gallery = normalizeGalleryInput(asset.galleryJson);
  const itchMeta = normalizeItchMetaInput(asset.itchMetaJson);
  return {
    id: base.id,
    slug: base.slug,
    title: base.title,
    category: base.category,
    pricing: base.pricing,
    priceLabel: base.priceLabel,
    summary: base.summary,
    tags: base.tags,
    version: base.version,
    license: base.license,
    thumbnailUrl: base.thumbnailUrl,
    deliveryType: base.deliveryType,
    fileSize: base.fileSize,
    downloadUrl: base.downloadUrl,
    externalUrl: base.externalUrl,
    pageUrl: base.pageUrl,
    galleryCount: gallery.length,
    ratingValue: itchMeta?.ratingValue || null,
    createdAt: base.createdAt,
  };
}

const _getPublishedGameAssets = unstable_cache(
  async () => {
    const assets = await prisma.gameAsset.findMany({
      where: { status: 'PUBLISHED' },
      select: {
        id: true,
        slug: true,
        title: true,
        category: true,
        pricing: true,
        priceLabel: true,
        summary: true,
        tags: true,
        version: true,
        license: true,
        thumbnailUrl: true,
        galleryJson: true,
        itchMetaJson: true,
        deliveryType: true,
        filePath: true,
        fileSize: true,
        externalUrl: true,
        status: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }],
    });
    return assets.map(serializeGameAssetSummary);
  },
  ['assets-store-published-list-v1'],
  { tags: ['assets-store'], revalidate: 60 }
);

export const getPublishedGameAssets = cache(async () => {
  try {
    return await _getPublishedGameAssets();
  } catch (err) {
    if (err?.code === 'P2021') return [];
    console.error('Error fetching published game assets:', err);
    return [];
  }
});

export const getGameAssetBySlug = cache(async (slug) => {
  const fetcher = unstable_cache(
    async (s) => prisma.gameAsset.findUnique({ where: { slug: s } }),
    ['assets-store-by-slug-v1', slug],
    { tags: ['assets-store', `asset-${slug}`], revalidate: 60 }
  );
  try {
    return await fetcher(slug);
  } catch {
    return null;
  }
});

export const getRelatedGameAssets = cache(async (excludeId) => {
  const fetcher = unstable_cache(
    async (id) => {
      const raw = await prisma.gameAsset.findMany({
        where: { status: 'PUBLISHED', id: { not: id } },
        select: {
          id: true,
          slug: true,
          title: true,
          category: true,
          pricing: true,
          priceLabel: true,
          thumbnailUrl: true,
          deliveryType: true,
          filePath: true,
          externalUrl: true,
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 4,
      });
      return raw.map(serializeGameAsset);
    },
    ['assets-store-related-v1', excludeId],
    { tags: ['assets-store'], revalidate: 120 }
  );
  try {
    return await fetcher(excludeId);
  } catch {
    return [];
  }
});

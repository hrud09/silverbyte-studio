import prisma from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import { scrapeItchPage } from '@/lib/itchScraper';
import {
  VALID_ASSET_CATEGORIES,
  slugifyAsset,
  serializeGameAsset,
  normalizeGalleryInput,
  normalizeItchMetaInput,
} from '@/lib/gameAssets';

export const dynamic = 'force-dynamic';

async function generateUniqueSlug(title, excludeId = null) {
  const baseSlug = slugifyAsset(title) || `asset-${Date.now()}`;
  let slug = baseSlug;
  let suffix = 2;
  while (true) {
    const existing = await prisma.gameAsset.findUnique({
      where: { slug },
      select: { id: true },
    });
    if (!existing || (excludeId && existing.id === excludeId)) {
      return slug;
    }
    slug = `${baseSlug}-${suffix++}`;
  }
}

async function saveScrapedAsset(scraped, { status = 'PUBLISHED', categoryOverride, assetId } = {}) {
  const category =
    categoryOverride && VALID_ASSET_CATEGORIES.has(categoryOverride)
      ? categoryOverride
      : VALID_ASSET_CATEGORIES.has(scraped.category)
      ? scraped.category
      : '2D';

  const gallery = normalizeGalleryInput(scraped.gallery);
  const itchMeta = normalizeItchMetaInput(scraped.itchMeta);

  const data = {
    title: scraped.title,
    category,
    pricing: scraped.pricing === 'PAID' ? 'PAID' : 'FREE',
    priceLabel: scraped.priceLabel || (scraped.pricing === 'PAID' ? 'Paid' : 'Free'),
    summary: scraped.summary || '',
    details: scraped.details || '',
    richHtml: scraped.richHtml || '',
    tags: scraped.tags || '',
    version: scraped.version || '1.0',
    license: scraped.license || '',
    thumbnailUrl: scraped.thumbnailUrl || '',
    bannerUrl: scraped.bannerUrl || '',
    galleryJson: JSON.stringify(gallery),
    itchMetaJson: JSON.stringify(itchMeta),
    deliveryType: 'EXTERNAL_URL',
    externalUrl: scraped.externalUrl,
  };

  if (assetId) {
    const updated = await prisma.gameAsset.update({
      where: { id: assetId },
      data,
    });
    return serializeGameAsset(updated);
  }

  const slug = await generateUniqueSlug(scraped.title);
  const created = await prisma.gameAsset.create({
    data: {
      ...data,
      slug,
      status: status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED',
    },
  });
  return serializeGameAsset(created);
}

export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const body = await request.json();

    // Batch import mode: { urls: string[], save: true, status?: 'PUBLISHED' | 'DRAFT' }
    if (Array.isArray(body.urls)) {
      const urls = body.urls
        .map((u) => String(u || '').trim())
        .filter(Boolean)
        .slice(0, 20);
      if (urls.length === 0) {
        return apiError('Please provide at least one itch.io URL.', 400);
      }

      const imported = [];
      const failed = [];

      for (const url of urls) {
        try {
          const scraped = await scrapeItchPage(url);
          if (body.save) {
            const saved = await saveScrapedAsset(scraped, {
              status: body.status || 'PUBLISHED',
              categoryOverride: body.category,
            });
            imported.push(saved);
          } else {
            imported.push(scraped);
          }
        } catch (err) {
          failed.push({ url, error: err.message || 'Failed to fetch itch.io page' });
        }
      }

      return apiResponse({ imported, failed });
    }

    // Single URL mode: preview, one-click save, or re-sync existing assetId
    const url = String(body.url || '').trim();
    if (!url) {
      return apiError('Please provide an itch.io URL.', 400);
    }

    const scraped = await scrapeItchPage(url);

    if (body.save || body.assetId) {
      const saved = await saveScrapedAsset(scraped, {
        status: body.status || 'PUBLISHED',
        categoryOverride: body.category,
        assetId: body.assetId || null,
      });
      return apiResponse(saved, body.assetId ? 200 : 201);
    }

    return apiResponse(scraped);
  } catch (error) {
    console.error('POST /api/assets-store/import-itch error:', error);
    return apiError(error.message || 'Failed to import from itch.io', 400);
  }
}

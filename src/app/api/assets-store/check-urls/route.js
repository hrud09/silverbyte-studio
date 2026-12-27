import prisma from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import { normalizeItchUrl } from '@/lib/itchScraper';

export const dynamic = 'force-dynamic';

/**
 * POST /api/assets-store/check-urls
 * Checks which itch.io URLs already exist in GameAsset so the bulk importer
 * can mark them as "Already in Store" and offer Skip vs Re-sync.
 */
export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const body = await request.json();
    const rawUrls = Array.isArray(body.urls) ? body.urls : [];
    const normalizedMap = new Map();

    for (const raw of rawUrls.slice(0, 150)) {
      try {
        const clean = normalizeItchUrl(raw);
        normalizedMap.set(clean.toLowerCase(), clean);
      } catch {
        // ignore invalid
      }
    }

    if (normalizedMap.size === 0) {
      return apiResponse({ existing: {} });
    }

    // Fetch existing external assets and match case-insensitively on normalized URL
    const existingRows = await prisma.gameAsset.findMany({
      where: {
        externalUrl: { not: null },
      },
      select: {
        id: true,
        slug: true,
        title: true,
        status: true,
        category: true,
        externalUrl: true,
      },
    });

    const existing = {};
    for (const row of existingRows) {
      if (!row.externalUrl) continue;
      let key;
      try {
        key = normalizeItchUrl(row.externalUrl).toLowerCase();
      } catch {
        key = row.externalUrl.trim().replace(/\/+$/, '').toLowerCase();
      }
      if (normalizedMap.has(key)) {
        const canonical = normalizedMap.get(key);
        existing[canonical] = {
          id: row.id,
          slug: row.slug,
          title: row.title,
          status: row.status,
          category: row.category,
          pageUrl: `/assets-store/${row.slug}`,
        };
      }
    }

    return apiResponse({ existing });
  } catch (error) {
    console.error('POST /api/assets-store/check-urls error:', error);
    return apiError('Failed to check existing URLs', 500);
  }
}

import prisma from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import {
  VALID_ASSET_CATEGORIES,
  slugifyAsset,
  serializeGameAsset,
  normalizeGalleryInput,
  normalizeItchMetaInput,
} from '@/lib/gameAssets';
import { serializeGameAssetSummary } from '@/lib/storeData';
import { revalidateAssetsStore } from '@/lib/revalidate';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const includeAll = searchParams.get('all') === '1';
    const category = searchParams.get('category');
    const pricing = searchParams.get('pricing');
    const q = (searchParams.get('q') || '').trim();

    let isAdmin = false;
    if (includeAll) {
      const session = await requireAuth();
      isAdmin = Boolean(session);
    }

    const where = {};
    if (!isAdmin) {
      where.status = 'PUBLISHED';
    }
    if (category && category !== 'ALL') {
      where.category = category;
    }
    if (pricing && (pricing === 'FREE' || pricing === 'PAID')) {
      where.pricing = pricing;
    }
    if (q) {
      where.OR = [
        { title: { contains: q, mode: 'insensitive' } },
        { summary: { contains: q, mode: 'insensitive' } },
        { details: { contains: q, mode: 'insensitive' } },
        { tags: { contains: q, mode: 'insensitive' } },
      ];
    }

    if (!isAdmin) {
      const assets = await prisma.gameAsset.findMany({
        where,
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

      return Response.json(
        { success: true, data: assets.map(serializeGameAssetSummary) },
        {
          status: 200,
          headers: {
            'Cache-Control': 'public, max-age=0, s-maxage=60, stale-while-revalidate=600',
          },
        }
      );
    }

    const assets = await prisma.gameAsset.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
    });

    return apiResponse(assets.map(serializeGameAsset));
  } catch (error) {
    console.error('GET /api/assets-store error:', error);
    if (error?.code === 'P2021') {
      return apiResponse([]);
    }
    return apiError('Failed to load assets', 500);
  }
}

export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const body = await request.json();
    const title = String(body.title || '').trim();
    if (!title) {
      return apiError('Asset title is required', 400);
    }

    const category = VALID_ASSET_CATEGORIES.has(body.category) ? body.category : '2D';
    const pricing = body.pricing === 'PAID' ? 'PAID' : 'FREE';
    const priceLabel =
      String(body.priceLabel || '').trim() || (pricing === 'FREE' ? 'Free' : 'Paid');
    const deliveryType = body.deliveryType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'R2_UPLOAD';
    const status = body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';

    const filePath = body.filePath ? String(body.filePath).trim() : null;
    const fileName = body.fileName ? String(body.fileName).trim() : null;
    const fileSize = Number.isFinite(Number(body.fileSize))
      ? Math.max(0, Math.round(Number(body.fileSize)))
      : 0;
    const externalUrl = body.externalUrl ? String(body.externalUrl).trim() : null;

    if (deliveryType === 'EXTERNAL_URL' && !externalUrl) {
      return apiError('External URL (e.g. itch.io link) is required for URL delivery', 400);
    }
    if (deliveryType === 'R2_UPLOAD' && !filePath && !externalUrl) {
      return apiError('Please upload an asset file or provide a file URL', 400);
    }

    const gallery = normalizeGalleryInput(body.gallery ?? body.galleryJson);
    const itchMeta = normalizeItchMetaInput(body.itchMeta ?? body.itchMetaJson);

    let baseSlug = slugifyAsset(body.slug || title) || `asset-${Date.now()}`;
    let slug = baseSlug;
    let suffix = 2;
    while (await prisma.gameAsset.findUnique({ where: { slug }, select: { id: true } })) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const created = await prisma.gameAsset.create({
      data: {
        slug,
        title,
        category,
        pricing,
        priceLabel,
        summary: String(body.summary || '').trim(),
        details: String(body.details || '').trim(),
        richHtml: String(body.richHtml || '').trim(),
        tags: String(body.tags || '').trim(),
        version: String(body.version || '1.0').trim() || '1.0',
        license: String(body.license || '').trim(),
        thumbnailUrl: String(body.thumbnailUrl || '').trim(),
        bannerUrl: String(body.bannerUrl || '').trim(),
        galleryJson: JSON.stringify(gallery),
        itchMetaJson: JSON.stringify(itchMeta),
        deliveryType,
        filePath,
        fileName,
        fileSize,
        externalUrl,
        status,
      },
    });

    revalidateAssetsStore(created.slug);
    return apiResponse(serializeGameAsset(created), 201);
  } catch (error) {
    console.error('POST /api/assets-store error:', error);
    return apiError(error.message || 'Failed to create asset', 500);
  }
}

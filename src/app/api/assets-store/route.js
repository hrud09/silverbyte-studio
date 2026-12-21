import prisma from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import { isR2StorageConfigured, publicUrlFor, toR2Key } from '@/lib/r2Storage';

export const dynamic = 'force-dynamic';

const VALID_CATEGORIES = new Set([
  '2D',
  '3D',
  'UI',
  'Plugins',
  'AI Agent Skills',
  'Game Templates',
  'Audio',
  'Shaders',
  'Other',
]);

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function serializeAsset(asset) {
  let downloadUrl = asset.externalUrl || '';
  if (asset.deliveryType === 'R2_UPLOAD' && asset.filePath) {
    if (/^https?:\/\//i.test(asset.filePath)) {
      downloadUrl = asset.filePath;
    } else if (isR2StorageConfigured()) {
      const key = toR2Key(asset.filePath) || asset.filePath;
      downloadUrl = publicUrlFor(key);
    } else {
      downloadUrl = asset.filePath;
    }
  }

  return {
    ...asset,
    downloadUrl,
  };
}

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

    const assets = await prisma.gameAsset.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
    });

    return apiResponse(assets.map(serializeAsset));
  } catch (error) {
    console.error('GET /api/assets-store error:', error);
    // If table doesn't exist yet before migration, return empty list gracefully on public view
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

    const category = VALID_CATEGORIES.has(body.category) ? body.category : '2D';
    const pricing = body.pricing === 'PAID' ? 'PAID' : 'FREE';
    const priceLabel =
      String(body.priceLabel || '').trim() || (pricing === 'FREE' ? 'Free' : 'Paid');
    const deliveryType = body.deliveryType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'R2_UPLOAD';
    const status = body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';

    const filePath = body.filePath ? String(body.filePath).trim() : null;
    const fileName = body.fileName ? String(body.fileName).trim() : null;
    const fileSize = Number.isFinite(Number(body.fileSize)) ? Math.max(0, Math.round(Number(body.fileSize))) : 0;
    const externalUrl = body.externalUrl ? String(body.externalUrl).trim() : null;

    if (deliveryType === 'EXTERNAL_URL' && !externalUrl) {
      return apiError('External URL (e.g. itch.io link) is required for URL delivery', 400);
    }
    if (deliveryType === 'R2_UPLOAD' && !filePath && !externalUrl) {
      return apiError('Please upload an asset file or provide a file URL', 400);
    }

    let baseSlug = slugify(body.slug || title) || `asset-${Date.now()}`;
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
        tags: String(body.tags || '').trim(),
        version: String(body.version || '1.0').trim() || '1.0',
        license: String(body.license || '').trim(),
        thumbnailUrl: String(body.thumbnailUrl || '').trim(),
        deliveryType,
        filePath,
        fileName,
        fileSize,
        externalUrl,
        status,
      },
    });

    return apiResponse(serializeAsset(created), 201);
  } catch (error) {
    console.error('POST /api/assets-store error:', error);
    return apiError(error.message || 'Failed to create asset', 500);
  }
}

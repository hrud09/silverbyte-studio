import prisma from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import { isR2StorageConfigured, deleteObject } from '@/lib/r2Storage';
import {
  serializeGameAsset,
  normalizeGalleryInput,
  normalizeItchMetaInput,
} from '@/lib/gameAssets';
import { revalidateAssetsStore } from '@/lib/revalidate';
import { isBotOrPrefetchRequest, isAdminTraffic } from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const asset = await prisma.gameAsset.findFirst({
      where: { OR: [{ id }, { slug: id }] },
    });
    if (!asset) {
      return apiError('Asset not found', 404);
    }
    if (asset.status !== 'PUBLISHED') {
      const session = await requireAuth();
      if (!session) return apiError('Asset not found', 404);
    }
    return apiResponse(serializeGameAsset(asset));
  } catch (error) {
    console.error('GET /api/assets-store/[id] error:', error);
    return apiError('Failed to load asset', 500);
  }
}

export async function PATCH(request, { params }) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const { id } = await params;
    const existing = await prisma.gameAsset.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Asset not found', 404);
    }

    const body = await request.json();
    const data = {};

    if (body.title !== undefined) data.title = String(body.title).trim();
    if (body.category !== undefined) data.category = String(body.category).trim();
    if (body.pricing !== undefined) data.pricing = body.pricing === 'PAID' ? 'PAID' : 'FREE';
    if (body.priceLabel !== undefined) data.priceLabel = String(body.priceLabel).trim();
    if (body.summary !== undefined) data.summary = String(body.summary).trim();
    if (body.details !== undefined) data.details = String(body.details).trim();
    if (body.richHtml !== undefined) data.richHtml = String(body.richHtml).trim();
    if (body.tags !== undefined) data.tags = String(body.tags).trim();
    if (body.version !== undefined) data.version = String(body.version).trim() || '1.0';
    if (body.license !== undefined) data.license = String(body.license).trim();
    if (body.thumbnailUrl !== undefined) data.thumbnailUrl = String(body.thumbnailUrl).trim();
    if (body.bannerUrl !== undefined) data.bannerUrl = String(body.bannerUrl).trim();
    if (body.gallery !== undefined || body.galleryJson !== undefined) {
      const gallery = normalizeGalleryInput(body.gallery ?? body.galleryJson);
      data.galleryJson = JSON.stringify(gallery);
    }
    if (body.itchMeta !== undefined || body.itchMetaJson !== undefined) {
      const itchMeta = normalizeItchMetaInput(body.itchMeta ?? body.itchMetaJson);
      data.itchMetaJson = JSON.stringify(itchMeta);
    }
    if (body.deliveryType !== undefined) {
      data.deliveryType = body.deliveryType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'R2_UPLOAD';
    }
    if (body.filePath !== undefined) data.filePath = body.filePath ? String(body.filePath).trim() : null;
    if (body.fileName !== undefined) data.fileName = body.fileName ? String(body.fileName).trim() : null;
    if (body.fileSize !== undefined) {
      data.fileSize = Number.isFinite(Number(body.fileSize))
        ? Math.max(0, Math.round(Number(body.fileSize)))
        : 0;
    }
    if (body.externalUrl !== undefined) {
      data.externalUrl = body.externalUrl ? String(body.externalUrl).trim() : null;
    }
    if (body.status !== undefined) data.status = body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';

    const updated = await prisma.gameAsset.update({
      where: { id },
      data,
    });

    revalidateAssetsStore(updated.slug);
    return apiResponse(serializeGameAsset(updated));
  } catch (error) {
    console.error('PATCH /api/assets-store/[id] error:', error);
    return apiError(error.message || 'Failed to update asset', 500);
  }
}

export async function DELETE(request, { params }) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const { id } = await params;
    const existing = await prisma.gameAsset.findUnique({ where: { id } });
    if (!existing) {
      return apiError('Asset not found', 404);
    }

    await prisma.gameAsset.delete({ where: { id } });

    // Best-effort cleanup of uploaded R2 object if present
    if (existing.deliveryType === 'R2_UPLOAD' && existing.filePath && isR2StorageConfigured()) {
      try {
        await deleteObject(existing.filePath);
      } catch (err) {
        console.warn('Could not delete R2 object for deleted asset:', err?.message || err);
      }
    }

    revalidateAssetsStore(existing.slug);
    return apiResponse({ deleted: true, id });
  } catch (error) {
    console.error('DELETE /api/assets-store/[id] error:', error);
    return apiError(error.message || 'Failed to delete asset', 500);
  }
}

/** Public click/download counter increment (excludes bots and signed-in admin clicks) */
export async function POST(request, { params }) {
  try {
    if (isBotOrPrefetchRequest(request.headers) || (await isAdminTraffic(request.headers))) {
      return apiResponse({ tracked: false, reason: 'excluded' });
    }
    const { id } = await params;
    await prisma.gameAsset.update({
      where: { id },
      data: { downloads: { increment: 1 } },
    });
    return apiResponse({ tracked: true });
  } catch {
    return apiResponse({ tracked: false });
  }
}

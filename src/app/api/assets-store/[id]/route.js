import prisma from '@/lib/db';
import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import { isR2StorageConfigured, publicUrlFor, toR2Key, deleteObject } from '@/lib/r2Storage';

export const dynamic = 'force-dynamic';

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
  return { ...asset, downloadUrl };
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
    if (body.tags !== undefined) data.tags = String(body.tags).trim();
    if (body.version !== undefined) data.version = String(body.version).trim() || '1.0';
    if (body.license !== undefined) data.license = String(body.license).trim();
    if (body.thumbnailUrl !== undefined) data.thumbnailUrl = String(body.thumbnailUrl).trim();
    if (body.deliveryType !== undefined) {
      data.deliveryType = body.deliveryType === 'EXTERNAL_URL' ? 'EXTERNAL_URL' : 'R2_UPLOAD';
    }
    if (body.filePath !== undefined) data.filePath = body.filePath ? String(body.filePath).trim() : null;
    if (body.fileName !== undefined) data.fileName = body.fileName ? String(body.fileName).trim() : null;
    if (body.fileSize !== undefined) {
      data.fileSize = Number.isFinite(Number(body.fileSize)) ? Math.max(0, Math.round(Number(body.fileSize))) : 0;
    }
    if (body.externalUrl !== undefined) {
      data.externalUrl = body.externalUrl ? String(body.externalUrl).trim() : null;
    }
    if (body.status !== undefined) data.status = body.status === 'DRAFT' ? 'DRAFT' : 'PUBLISHED';

    const updated = await prisma.gameAsset.update({
      where: { id },
      data,
    });

    return apiResponse(serializeAsset(updated));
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

    return apiResponse({ deleted: true, id });
  } catch (error) {
    console.error('DELETE /api/assets-store/[id] error:', error);
    return apiError(error.message || 'Failed to delete asset', 500);
  }
}

/** Public click/download counter increment */
export async function POST(request, { params }) {
  try {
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

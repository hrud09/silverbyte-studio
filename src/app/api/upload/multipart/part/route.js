import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { isR2StorageConfigured, uploadMultipartPart } from '@/lib/r2Storage';
import { ALLOWED_FOLDERS } from '@/lib/storageKeys';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 300;

/**
 * Server-proxied multipart part upload to R2.
 *
 * Used automatically when direct browser-to-R2 requests are blocked (e.g., strict
 * corporate firewall, browser extension blocking *.r2.cloudflarestorage.com, or an
 * R2 API token without PutBucketCors permission on a host that accepts >= 5 MiB bodies).
 */
export async function PUT(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    if (!isR2StorageConfigured()) {
      return apiError('Cloudflare R2 storage is not configured', 503);
    }

    const { searchParams } = new URL(request.url);
    const key = searchParams.get('key');
    const uploadId = searchParams.get('uploadId');
    const partNumber = Number(searchParams.get('partNumber'));

    if (!key || !uploadId || !Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
      return apiError('key, uploadId, and a valid partNumber query parameter are required', 400);
    }

    const folder = key.split('/')[0];
    if (!ALLOWED_FOLDERS.has(folder)) {
      return apiError(`Unsupported folder "${folder}"`, 400);
    }

    const arrayBuffer = await request.arrayBuffer();
    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return apiError('Chunk body is empty', 400);
    }

    const buffer = Buffer.from(arrayBuffer);
    const result = await uploadMultipartPart({
      key,
      uploadId,
      partNumber,
      body: buffer,
      size: buffer.length,
    });

    return apiResponse(result);
  } catch (error) {
    console.error('Multipart chunk proxy upload error:', error);
    return apiError(error.message || 'Failed to upload chunk', 500);
  }
}

import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import {
  isR2StorageConfigured,
  createMultipartUpload,
  createMultipartPartUrl,
  completeMultipartUpload,
  abortMultipartUpload,
} from '@/lib/r2Storage';
import { ALLOWED_FOLDERS } from '@/lib/storageKeys';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
export const maxDuration = 120;

/**
 * Manage S3-compatible multipart uploads on Cloudflare R2:
 *   action: "create"   -> initialize a new multipart upload & return uploadId + partUrls
 *   action: "signPart" -> presign a single partNumber URL on demand (e.g. after URL expiry)
 *   action: "complete" -> assemble all uploaded parts ({ partNumber, etag }[]) into the final object
 *   action: "abort"    -> clean up an aborted or failed multipart upload so partial chunks don't leak
 */
export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    if (!isR2StorageConfigured()) {
      return apiError('Cloudflare R2 storage is not configured', 503);
    }

    const body = await request.json();
    const { action, key, uploadId } = body;

    if (!key || typeof key !== 'string') {
      return apiError('A valid storage key is required', 400);
    }

    const folder = key.split('/')[0];
    if (!ALLOWED_FOLDERS.has(folder)) {
      return apiError(`Unsupported storage folder "${folder}"`, 400);
    }

    if (action === 'create') {
      const {
        contentType = 'application/octet-stream',
        fileSize = 0,
        partSize,
        presignParts = true,
      } = body;
      const created = await createMultipartUpload({
        key,
        contentType,
        fileSize: Number(fileSize) || 0,
        ...(partSize ? { partSize: Number(partSize) } : {}),
        presignParts: Boolean(presignParts),
      });
      return apiResponse(created);
    }

    if (!uploadId || typeof uploadId !== 'string') {
      return apiError('uploadId is required', 400);
    }

    if (action === 'signPart') {
      const partNumber = Number(body.partNumber);
      if (!Number.isInteger(partNumber) || partNumber < 1 || partNumber > 10000) {
        return apiError('partNumber must be an integer between 1 and 10000', 400);
      }
      const signed = await createMultipartPartUrl({ key, uploadId, partNumber });
      return apiResponse(signed);
    }

    if (action === 'complete') {
      const completed = await completeMultipartUpload({
        key,
        uploadId,
        parts: body.parts,
      });
      return apiResponse(completed);
    }

    if (action === 'abort') {
      const aborted = await abortMultipartUpload({ key, uploadId });
      return apiResponse({ aborted });
    }

    return apiError(`Unsupported multipart action "${action}"`, 400);
  } catch (error) {
    console.error('Multipart upload control error:', error);
    return apiError(error.message || 'Multipart upload operation failed', 500);
  }
}

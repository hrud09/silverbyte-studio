import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { isGitHubStorageConfigured, uploadAsset } from '@/lib/githubStorage';
import { isR2StorageConfigured, uploadObject } from '@/lib/r2Storage';
import { ALLOWED_FOLDERS, buildStorageName } from '@/lib/storageKeys';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';
// Large builds on a slow connection need room; this is a single-admin upload path.
// 300 s is the most Vercel allows; with R2 configured this route is only used as a
// fallback for small files when direct browser-to-R2 access is blocked.
export const maxDuration = 300;

/**
 * Stream an upload straight through to cloud storage (Cloudflare R2 fallback or GitHub Releases).
 */
export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    if (!isR2StorageConfigured() && !isGitHubStorageConfigured()) {
      return apiError('Cloud storage is not configured', 503);
    }

    const { searchParams } = new URL(request.url);
    const rawFileName = searchParams.get('fileName');
    const folder = searchParams.get('folder') || 'uploads';

    if (!rawFileName) {
      return apiError('fileName query parameter is required', 400);
    }
    if (!ALLOWED_FOLDERS.has(folder)) {
      return apiError(`Unsupported folder "${folder}"`, 400);
    }

    const contentType = request.headers.get('content-type') || 'application/octet-stream';
    const key = `${folder}/${buildStorageName(rawFileName, searchParams.get('baseName'))}`;

    // If R2 is active, accept the body and put it directly into R2 (same-origin fallback
    // for icons, screenshots, and small builds when direct browser-to-R2 PUT is blocked).
    if (isR2StorageConfigured()) {
      const arrayBuffer = await request.arrayBuffer();
      if (!arrayBuffer || arrayBuffer.byteLength === 0) {
        return apiError('Request body is empty', 400);
      }
      const buffer = Buffer.from(arrayBuffer);
      const { url } = await uploadObject({
        body: buffer,
        size: buffer.length,
        key,
        contentType,
      });

      return apiResponse({
        url,
        key,
        fileName: rawFileName,
        size: buffer.length,
        mimeType: contentType,
        storage: 'r2',
      });
    }

    // GitHub needs an exact Content-Length up front; it cannot accept a chunked body.
    const size = Number(request.headers.get('content-length'));
    if (!Number.isFinite(size) || size <= 0) {
      return apiError('A valid Content-Length header is required for streaming uploads', 411);
    }

    if (!request.body) {
      return apiError('Request body is empty', 400);
    }

    const { url } = await uploadAsset({
      body: request.body,
      size,
      key,
      contentType,
    });

    return apiResponse({
      url,
      key,
      fileName: rawFileName,
      size,
      mimeType: contentType,
      storage: 'github',
    });
  } catch (error) {
    console.error('Streaming upload error:', error);
    return apiError(error.message || 'Failed to upload file', 500);
  }
}

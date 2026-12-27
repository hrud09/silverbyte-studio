import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { isGitHubStorageConfigured } from '@/lib/githubStorage';
import {
  isR2StorageConfigured,
  ensureR2BucketCors,
  createUploadUrl,
  createMultipartUpload,
  DIRECT_MULTIPART_THRESHOLD_BYTES,
  DIRECT_MULTIPART_PART_BYTES,
} from '@/lib/r2Storage';
import { ALLOWED_FOLDERS, buildStorageName } from '@/lib/storageKeys';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const body = await request.json();
    const {
      fileName,
      folder = 'uploads',
      contentType = 'application/octet-stream',
      fileSize = 0,
      baseName,
      forceCorsSync = false,
      preferProxy = false,
    } = body;

    if (!fileName) {
      return apiError('fileName is required', 400);
    }

    if (!ALLOWED_FOLDERS.has(folder)) {
      return apiError(`Unsupported folder "${folder}"`, 400);
    }

    // R2: hand the browser either a presigned single-part PUT URL (small files) or a
    // presigned chunked multipart plan (large builds >= 16 MiB), while automatically
    // ensuring the R2 bucket CORS policy permits the active browser origin & headers.
    if (isR2StorageConfigured()) {
      const key = `${folder}/${buildStorageName(fileName, baseName)}`;
      const numericSize = Number(fileSize) || 0;
      const cors = await ensureR2BucketCors(request, { force: Boolean(forceCorsSync) });

      // Caller explicitly requested server-proxied upload (e.g. after direct browser-to-R2
      // connection was blocked by firewall/ad-blocker or unmodifiable CORS).
      if (preferProxy) {
        if (numericSize > 4 * 1024 * 1024) {
          // Note: S3/R2 requires >= 5 MiB per non-final multipart part. If the host caps
          // request bodies at ~4.5 MB (Vercel), we warn the client if chunks fail with 413.
          const mp = await createMultipartUpload({
            key,
            contentType,
            fileSize: numericSize,
            partSize: 5 * 1024 * 1024,
            presignParts: false,
          });
          return apiResponse({
            mode: 'r2-proxy-multipart',
            directUpload: false,
            uploadId: mp.uploadId,
            partSize: mp.partSize,
            totalParts: mp.totalParts,
            url: mp.url,
            key: mp.key,
            corsOk: cors.ok,
          });
        }

        const streamQuery = new URLSearchParams({ fileName, folder });
        if (baseName) streamQuery.set('baseName', baseName);
        return apiResponse({
          mode: 'stream',
          directUpload: false,
          streamUrl: `/api/upload/stream?${streamQuery}`,
          corsOk: cors.ok,
        });
      }

      // Large files (>= 16 MiB): presigned S3 multipart upload (10 MiB parts) so transient
      // network drops only retry a single 10 MiB chunk rather than restarting a 150-500 MB APK.
      if (numericSize >= DIRECT_MULTIPART_THRESHOLD_BYTES) {
        const mp = await createMultipartUpload({
          key,
          contentType,
          fileSize: numericSize,
          partSize: DIRECT_MULTIPART_PART_BYTES,
          presignParts: true,
        });

        return apiResponse({
          mode: 'multipart',
          directUpload: true,
          uploadId: mp.uploadId,
          partSize: mp.partSize,
          totalParts: mp.totalParts,
          partUrls: mp.partUrls,
          url: mp.url,
          key: mp.key,
          corsOk: cors.ok,
        });
      }

      const { uploadUrl, headers, url } = await createUploadUrl({ key, contentType });

      return apiResponse({
        mode: 'direct',
        directUpload: true,
        uploadUrl,
        headers,
        url,
        key,
        corsOk: cors.ok,
      });
    }

    // GitHub Releases: stream directly through server endpoint to avoid buffering
    if (isGitHubStorageConfigured()) {
      const streamQuery = new URLSearchParams({ fileName, folder });
      if (baseName) streamQuery.set('baseName', baseName);

      return apiResponse({
        mode: 'stream',
        directUpload: false,
        streamUrl: `/api/upload/stream?${streamQuery}`,
      });
    }

    return apiError(
      'Cloud storage is not configured. Configure Cloudflare R2 or GitHub Releases environment variables to upload files.',
      503
    );
  } catch (error) {
    console.error('Presign upload error:', error);
    return apiError(error.message || 'Failed to determine upload mode', 500);
  }
}

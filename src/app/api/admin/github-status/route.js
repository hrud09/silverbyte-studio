import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { checkGitHubStorage } from '@/lib/githubStorage';
import { isR2StorageConfigured, checkR2Storage, ensureR2BucketCors } from '@/lib/r2Storage';
import { getActiveBackend } from '@/lib/storage';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    // Report on whichever backend receives uploads. When R2 is active, GitHub is
    // only consulted for files uploaded before the move, so it is not what to test.
    const result = isR2StorageConfigured() ? await checkR2Storage(request) : await checkGitHubStorage();

    return apiResponse({
      ...result,
      activeBackend: getActiveBackend(),
    });
  } catch (error) {
    console.error('Storage status error:', error);
    return apiResponse({ connected: false, status: 'Connection Error', message: error.message }, 200);
  }
}

/**
 * Repair / synchronize the R2 bucket CORS configuration for direct browser uploads.
 */
export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    if (!isR2StorageConfigured()) {
      return apiError('Cloudflare R2 storage is not configured', 400);
    }

    const syncResult = await ensureR2BucketCors(request, { force: true });
    const status = await checkR2Storage(request);

    if (!syncResult.ok) {
      return apiError(
        syncResult.error ||
          'Could not apply CORS rules automatically (your R2 API token may only have Object Read & Write permissions). Apply CORS in the Cloudflare R2 dashboard or run `npm run r2:cors` with an Admin R2 token.',
        403
      );
    }

    return apiResponse({
      ...status,
      activeBackend: getActiveBackend(),
      corsSynced: true,
      allowedOrigins: syncResult.allowedOrigins,
    });
  } catch (error) {
    console.error('R2 CORS sync error:', error);
    return apiError(error.message || 'Failed to sync R2 CORS policy', 500);
  }
}

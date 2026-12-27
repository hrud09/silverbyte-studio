import { requireAuth } from '@/lib/auth';
import { apiResponse, apiError } from '@/lib/utils';
import { discoverItchLinksFromPage } from '@/lib/itchScraper';

export const dynamic = 'force-dynamic';

/**
 * POST /api/assets-store/discover-itch
 * Fetches a public itch.io creator homepage or collection URL and returns
 * all discovered asset pack links ready to load into the Bulk Importer queue.
 */
export async function POST(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const body = await request.json();
    const url = String(body.url || '').trim();
    if (!url) {
      return apiError('Please enter an itch.io creator profile or collection URL.', 400);
    }

    const result = await discoverItchLinksFromPage(url);
    return apiResponse(result);
  } catch (error) {
    console.error('POST /api/assets-store/discover-itch error:', error);
    return apiError(error.message || 'Could not discover links from that itch.io page', 400);
  }
}

import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { countByGroup } from '@/lib/packs';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  try {
    return apiResponse({ review: (await countByGroup()).review });
  } catch (error) {
    console.error('Pack summary failed:', error);
    return apiError('Could not load packs', 500);
  }
}

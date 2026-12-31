import { apiResponse, apiError } from '@/lib/utils';
import { requireDevice, readSnapshot, saveSnapshot, InvalidSync } from '@/lib/packs';

export const dynamic = 'force-dynamic';

/** Replace the website's copy of one pack. Sending the same snapshot twice is harmless. */
export async function POST(request) {
  try {
    if (!(await requireDevice(request))) return apiError('This Mac is not connected', 401);
    await saveSnapshot(readSnapshot(await request.json()));
    return apiResponse({});
  } catch (error) {
    if (error instanceof InvalidSync || error instanceof SyntaxError) return apiError(error.message, 400);
    console.error('Pack sync failed:', error);
    return apiError('Pack sync failed', 500);
  }
}

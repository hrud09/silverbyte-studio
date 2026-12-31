import { apiResponse, apiError } from '@/lib/utils';
import { deviceDigest, requireDevice } from '@/lib/packs';
import { waitingCommands } from '@/lib/commandCache';
import { claimCommand, finishCommand } from '@/lib/packCommands';
import { StudioError } from '@/lib/studioError';

export const dynamic = 'force-dynamic';

/** Decisions waiting for the Mac. Cached, so frequent checks do not wake the database. */
export async function GET(request) {
  try {
    const digest = deviceDigest(request);
    const waiting = digest && (await waitingCommands(digest));
    return waiting ? apiResponse({ commands: waiting }) : apiError('This Mac is not connected', 401);
  } catch (error) {
    console.error('Listing decisions failed:', error);
    return apiError('Could not list decisions', 500);
  }
}

export async function POST(request) {
  try {
    if (!(await requireDevice(request))) return apiError('This Mac is not connected', 401);
    const body = await request.json();
    const id = String(body?.id || '');
    if (body?.action === 'claim') return apiResponse(await claimCommand(id));
    if (body?.action === 'finish') {
      await finishCommand(id, body.ok === true, body.result);
      return apiResponse({});
    }
    return apiError('Unknown action', 400);
  } catch (error) {
    if (error instanceof StudioError) return apiError(error.message, error.status);
    if (error instanceof SyntaxError) return apiError('Invalid request', 400);
    console.error('Decision update failed:', error);
    return apiError('Could not update the decision', 500);
  }
}

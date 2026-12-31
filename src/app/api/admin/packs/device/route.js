import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { connectDevice, disconnectDevice } from '@/lib/packs';

export const dynamic = 'force-dynamic';

export async function POST() {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  try {
    return apiResponse({ token: await connectDevice() });
  } catch (error) {
    console.error('Creating a Mac key failed:', error);
    return apiError('Could not create the key', 500);
  }
}

export async function DELETE() {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  try {
    await disconnectDevice();
    return apiResponse({});
  } catch (error) {
    console.error('Disconnecting the Mac failed:', error);
    return apiError('Could not disconnect the Mac', 500);
  }
}

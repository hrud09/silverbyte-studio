import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireDevice, packId, InvalidSync, SYNC_FORMAT } from '@/lib/packs';
import { sendReminders } from '@/lib/tasks';
import { isPackStorageConfigured } from '@/lib/packStorage';

export const dynamic = 'force-dynamic';

/** Check-in from the Mac: which packs exist, and what PACKS.md lists as on hold. */
export async function POST(request) {
  try {
    const device = await requireDevice(request);
    if (!device) return apiError('This Mac is not connected', 401);
    const body = await request.json();
    if (!Array.isArray(body?.packs) || !body.packs.length) throw new InvalidSync('No packs sent');
    const ids = body.packs.map(packId);
    const onHold = (Array.isArray(body.onHold) ? body.onHold : []).slice(0, 100).map((h) => ({
      name: String(h?.name || '').slice(0, 120),
      sprites: String(h?.sprites || '').slice(0, 40),
      before: String(h?.before || '').slice(0, 1000),
    }));
    await prisma.$transaction([
      prisma.studioDevice.update({ where: { id: device.id }, data: { lastSeenAt: new Date(), onHold } }),
      prisma.pack.updateMany({ where: { id: { notIn: ids }, removedAt: null, stage: { not: 'NEW' } }, data: { removedAt: new Date() } }),
    ]);
    await sendReminders();
    return apiResponse({ previews: isPackStorageConfigured(), format: SYNC_FORMAT });
  } catch (error) {
    if (error instanceof InvalidSync || error instanceof SyntaxError) return apiError(error.message, 400);
    console.error('Studio check-in failed:', error);
    return apiError('Check-in failed', 500);
  }
}

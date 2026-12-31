import { revalidateTag, unstable_cache } from 'next/cache';
import prisma from '@/lib/db';

const TAG = 'studio-commands';

/** Call after anything that changes what the Mac should do, or which Mac may ask. */
export function commandsChanged() {
  revalidateTag(TAG, { expire: 0 });
}

/**
 * Decisions waiting for the Mac, or null when the key is not valid.
 * The Mac asks every few seconds, so the answer is cached until a decision is made. Otherwise the
 * database could never sleep. Claiming a decision always checks the database again.
 */
export function waitingCommands(digest) {
  return unstable_cache(
    async () => {
      const device = await prisma.studioDevice.findUnique({ where: { digest } });
      if (!device || device.revokedAt) return null;
      return prisma.packCommand.findMany({
        where: { state: { in: ['PENDING', 'RUNNING'] } },
        orderBy: { createdAt: 'asc' },
        select: { id: true, type: true, packId: true, sheetId: true, state: true },
        take: 50,
      });
    },
    ['studio-commands', digest],
    { tags: [TAG], revalidate: 1800 }
  )();
}

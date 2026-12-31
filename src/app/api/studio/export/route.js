import prisma from '@/lib/db';
import { apiError } from '@/lib/utils';
import { currentArtist } from '@/lib/artistAuth';

export const dynamic = 'force-dynamic';

/** Everything the studio stores about the signed-in freelancer that they provided or can see. */
export async function GET() {
  const artist = await currentArtist();
  if (!artist) return apiError('Sign in again', 401);
  const profile = Object.fromEntries(Object.entries(artist).filter(([k]) => !['passwordHash', 'sessionDigest', 'notes', 'defaultFee', 'failedLogins', 'lockedUntil'].includes(k)));
  const [tasks, payments, activity] = await Promise.all([
    prisma.packTask.findMany({
      where: { artistId: artist.id },
      select: {
        packId: true, sheetId: true, title: true, status: true, fee: true, due: true, feedback: true, createdAt: true, finishedAt: true,
        submissions: { select: { number: true, width: true, height: true, createdAt: true } },
        messages: { select: { sender: true, text: true, createdAt: true } },
      },
    }),
    prisma.artistPayment.findMany({ where: { artistId: artist.id }, select: { amount: true, method: true, reference: true, paidOn: true, problem: true } }),
    prisma.studioAudit.findMany({ where: { artistId: artist.id }, select: { text: true, createdAt: true } }),
  ]);
  return new Response(JSON.stringify({ profile, tasks, payments, activity }, null, 2), {
    headers: { 'Content-Type': 'application/json', 'Content-Disposition': 'attachment; filename="silver-byte-studio-data.json"', 'Cache-Control': 'private, no-store' },
  });
}

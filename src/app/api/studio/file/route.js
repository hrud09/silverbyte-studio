import prisma from '@/lib/db';
import { apiError } from '@/lib/utils';
import { currentArtist } from '@/lib/artistAuth';
import { isPackStorageConfigured, privateRedirect } from '@/lib/packStorage';

export const dynamic = 'force-dynamic';

/** A freelancer's own upload, or a reference image from one of their own tasks. */
export async function GET(request) {
  const artist = await currentArtist();
  if (!artist) return apiError('Sign in again', 401);
  if (artist.status !== 'ACTIVE' || !isPackStorageConfigured()) return apiError('File not found', 404);
  const query = request.nextUrl.searchParams;
  if (query.has('upload')) {
    const upload = await prisma.packSubmission.findFirst({ where: { id: query.get('upload'), task: { artistId: artist.id } } });
    return upload ? privateRedirect(upload.key) : apiError('File not found', 404);
  }
  const task = await prisma.packTask.findFirst({ where: { id: query.get('task') || '', artistId: artist.id, status: { notIn: ['DECLINED', 'CANCELLED'] } } });
  const key = /^\d{1,2}$/.test(query.get('ref') || '') && task?.refs[Number(query.get('ref'))];
  return key ? privateRedirect(key) : apiError('File not found', 404);
}

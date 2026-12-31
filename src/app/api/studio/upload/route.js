import { createHash } from 'node:crypto';
import prisma from '@/lib/db';
import { apiError, apiResponse } from '@/lib/utils';
import { currentArtist } from '@/lib/artistAuth';
import { deletePrivate, isPackStorageConfigured, putPrivate, readPrivate } from '@/lib/packStorage';
import { checkPng, MAX_PNG } from '@/lib/png';
import { StudioError } from '@/lib/studioError';
import { ARTIST_WORKING } from '@/lib/taskRules';
import { getTask, recordSubmission } from '@/lib/tasks';

export const dynamic = 'force-dynamic';

/** The host accepts about 4.5 MB per request, so the browser sends the PNG in parts of this size. */
const PART = 3_000_000;

export async function POST(request) {
  try {
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') return apiError('Request refused', 403);
    const artist = await currentArtist();
    if (!artist) return apiError('Sign in again', 401);
    if (artist.status !== 'ACTIVE') return apiError('Your account is waiting for approval', 403);
    if (!isPackStorageConfigured()) return apiError('Uploads are not ready yet. Contact the studio', 503);
    const query = request.nextUrl.searchParams;
    const task = await getTask(query.get('task'), { artistId: artist.id });
    if (!ARTIST_WORKING.includes(task.status)) return apiError('This task is not open for uploads', 409);
    const upload = query.get('upload') || '';
    const part = Number(query.get('part'));
    const parts = Number(query.get('parts'));
    if (!/^[0-9a-f-]{36}$/.test(upload) || !Number.isInteger(parts) || parts < 1 || parts > Math.ceil(MAX_PNG / PART) || !Number.isInteger(part) || part < 0 || part >= parts) {
      return apiError('Invalid upload', 400);
    }
    if (Number(request.headers.get('content-length')) > PART) return apiError('Invalid upload', 413);
    const body = Buffer.from(await request.arrayBuffer());
    if (!body.length || body.length > PART) return apiError('Invalid upload', 413);
    const partKey = (n) => `uploads/${task.id}/parts/${upload}/${n}`;
    if (part < parts - 1) {
      await putPrivate(partKey(part), body);
      return apiResponse({ done: false });
    }

    const earlier = [...Array(parts - 1).keys()].map(partKey);
    const data = Buffer.concat([...(await Promise.all(earlier.map(readPrivate))), body]);
    await Promise.all(earlier.map((key) => deletePrivate(key).catch(() => {})));
    const facts = checkPng(data);
    const sha = createHash('sha256').update(data).digest('hex');
    if (await prisma.packSubmission.findUnique({ where: { sha } })) throw new StudioError('This exact image was already submitted', 409);
    const key = `uploads/${task.id}/${sha}.png`;
    await putPrivate(key, data, 'image/png');
    await recordSubmission(task, { key, sha, size: data.length, ...facts });
    return apiResponse({ done: true });
  } catch (error) {
    if (error instanceof StudioError) return apiError(error.message, error.status);
    if (error?.code === 'P2002') return apiError('This exact image was already submitted', 409);
    console.error('Freelancer upload failed:', error);
    return apiError('The upload failed. Try again', 500);
  }
}

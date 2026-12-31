import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { apiError, apiResponse } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { fileUpload, getPack, getUploadSheet } from '@/lib/packPlans';
import { isPackStorageConfigured, putPrivate } from '@/lib/packStorage';
import { receivePart } from '@/lib/partUpload';
import { checkPng } from '@/lib/png';
import { StudioError } from '@/lib/studioError';

export const dynamic = 'force-dynamic';

/** References may be any common still image. They are stored as PNG, the only type prompts can attach. */
async function asPng(data) {
  try {
    return await sharp(data, { limitInputPixels: 40_000_000 }).rotate().resize(3000, 3000, { fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  } catch {
    throw new StudioError('This is not an image the studio can read. Use PNG, JPG or WebP');
  }
}

/** Art or a reference the owner adds, for the Mac to file. A request without a sheet is a reference. */
export async function POST(request) {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  try {
    const site = request.headers.get('sec-fetch-site');
    if (site && site !== 'same-origin') return apiError('Request refused', 403);
    if (!isPackStorageConfigured()) return apiError('Private preview storage is not set up', 503);
    const query = request.nextUrl.searchParams;
    const pack = await getPack(query.get('pack'));
    const sheetId = query.get('sheet') || '';
    if (sheetId) await getUploadSheet(pack.id, sheetId);
    const { data, waiting, refused } = await receivePart(request, `uploads/owner/${pack.id}`);
    if (refused) return refused;
    if (waiting) return apiResponse({ done: false });
    if (sheetId) checkPng(data);
    const file = sheetId ? data : await asPng(data);
    if (file.length > 20_000_000) throw new StudioError('This image is too large. Use a smaller one');
    const sha = createHash('sha256').update(file).digest('hex');
    const key = `uploads/owner/${pack.id}/${sha}.png`;
    await putPrivate(key, file, 'image/png');
    await fileUpload({ packId: pack.id, sheetId, key, sha, name: query.get('name') || '' });
    return apiResponse({ done: true });
  } catch (error) {
    if (error instanceof StudioError) return apiError(error.message, error.status);
    if (error?.code === 'P2002') return apiError('Your Mac is still working on the last decision', 409);
    console.error('Pack upload failed:', error);
    return apiError('The upload failed. Try again', 500);
  }
}

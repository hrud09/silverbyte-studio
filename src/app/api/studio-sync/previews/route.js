import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireDevice, packId, missingPreviews, InvalidSync } from '@/lib/packs';
import { isPackStorageConfigured, previewExists, previewUploadUrl } from '@/lib/packStorage';

export const dynamic = 'force-dynamic';

const BATCH = 10;

/** Confirm finished uploads, then hand out short-lived upload links for the next few previews. */
export async function POST(request) {
  try {
    if (!(await requireDevice(request))) return apiError('This Mac is not connected', 401);
    if (!isPackStorageConfigured()) return apiError('Private preview storage is not set up', 503);
    const body = await request.json();
    const id = packId(body?.pack);
    let missing = await missingPreviews(id);

    const sent = new Set((Array.isArray(body.done) ? body.done : []).slice(0, BATCH));
    const claimed = missing.filter((key) => sent.has(key));
    const present = (await Promise.all(claimed.map(async (key) => ((await previewExists(key)) ? key : null)))).filter(Boolean);
    if (present.length) {
      await prisma.packPreview.createMany({ data: present.map((key) => ({ key, packId: id })), skipDuplicates: true });
      missing = missing.filter((key) => !present.includes(key));
    }

    const uploads = await Promise.all(
      missing.slice(0, BATCH).map(async (key) => ({ key, url: await previewUploadUrl(key) }))
    );
    return apiResponse({ left: missing.length, uploads });
  } catch (error) {
    if (error instanceof InvalidSync || error instanceof SyntaxError) return apiError(error.message, 400);
    console.error('Preview sync failed:', error);
    return apiError('Preview sync failed', 500);
  }
}

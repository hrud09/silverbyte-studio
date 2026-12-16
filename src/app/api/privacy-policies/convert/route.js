import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { convertPolicyFile, MAX_POLICY_FILE_BYTES } from '@/lib/privacyConvert.server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

/**
 * POST multipart/form-data { file } -> { content, format, warnings, fileName }
 *
 * Converts only; nothing is stored. The admin reviews the result in the app form,
 * and saving the app publishes it.
 */
export async function POST(request) {
  const session = await requireAuth();
  if (!session) return apiError('Unauthorized: Admin login required', 401);

  let file;
  try {
    file = (await request.formData()).get('file');
  } catch {
    return apiError('Send the document as multipart/form-data in a "file" field', 400);
  }
  if (!file || typeof file === 'string') return apiError('No file uploaded', 400);
  if (file.size > MAX_POLICY_FILE_BYTES) {
    return apiError(`File is too large (max ${MAX_POLICY_FILE_BYTES / 1024 / 1024} MB)`, 413);
  }

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await convertPolicyFile(buffer, file.name);
    if (!result.content.trim()) return apiError('No text could be read from this file', 422);
    return apiResponse({ ...result, fileName: file.name });
  } catch (err) {
    console.error('[privacy-convert]', err);
    return apiError(err.message || 'Could not read this document', 422);
  }
}

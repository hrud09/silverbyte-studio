import prisma from '@/lib/db';
import { apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { isPackStorageConfigured, previewViewUrl } from '@/lib/packStorage';

export const dynamic = 'force-dynamic';

/** Send a signed-in admin to a link that expires in minutes. */
export async function GET(request) {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  try {
    const key = request.nextUrl.searchParams.get('key') || '';
    const known = isPackStorageConfigured() && (await prisma.packPreview.findUnique({ where: { key } }));
    if (!known) return apiError('Preview not found', 404);
    return new Response(null, {
      status: 302,
      headers: { Location: await previewViewUrl(key), 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer' },
    });
  } catch (error) {
    console.error('Opening a preview failed:', error);
    return apiError('Could not open the preview', 500);
  }
}

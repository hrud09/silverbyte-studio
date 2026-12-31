import prisma from '@/lib/db';
import { apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { privateRedirect } from '@/lib/packStorage';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  const upload = await prisma.packSubmission.findUnique({ where: { id: request.nextUrl.searchParams.get('id') || '' } });
  return upload ? privateRedirect(upload.key) : apiError('Upload not found', 404);
}

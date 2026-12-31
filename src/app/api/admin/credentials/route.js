import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import {
  DEFAULT_ADMIN_ID,
  DEFAULT_ADMIN_PASSWORD,
  hashPassword,
  validateAdminId,
  verifyPassword,
} from '@/lib/password.mjs';

export const dynamic = 'force-dynamic';

export async function PUT(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized: Admin login required', 401);
    }

    const body = await request.json();
    const { currentPassword, newUsername, newPassword } = body || {};

    if (!currentPassword || typeof currentPassword !== 'string') {
      return apiError('Current password is required to update sign-in credentials.', 400);
    }

    const user = await prisma.user.findUnique({
      where: { id: session.user.id },
    });

    if (!user) {
      return apiError('Admin account not found.', 404);
    }

    if (!user.passwordHash || !verifyPassword(currentPassword, user.passwordHash)) {
      return apiError('Current password is incorrect.', 400);
    }

    const updateData = {};

    if (typeof newUsername === 'string' && newUsername.trim() !== '') {
      const validation = validateAdminId(newUsername);
      if (!validation.valid) {
        return apiError(validation.error, 400);
      }

      if (validation.value !== (user.username || '').toLowerCase()) {
        const conflict = await prisma.user.findFirst({
          where: {
            username: { equals: validation.value, mode: 'insensitive' },
            NOT: { id: user.id },
          },
        });
        if (conflict) {
          return apiError('That Admin ID is already in use.', 409);
        }
        updateData.username = validation.value;
      }
    }

    if (typeof newPassword === 'string' && newPassword.length > 0) {
      if (newPassword.length < 12) {
        return apiError('New password must be at least 12 characters long.', 400);
      }
      if (newPassword.length > 128) {
        return apiError('New password must be 128 characters or fewer.', 400);
      }
      updateData.passwordHash = hashPassword(newPassword);
    }

    if (Object.keys(updateData).length === 0) {
      return apiError('Provide a new Admin ID or a new password to update.', 400);
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: updateData,
      select: {
        id: true,
        username: true,
        email: true,
        name: true,
        role: true,
        passwordHash: true,
        updatedAt: true,
      },
    });

    const isDefaultCredentials =
      (updated.username || '').toLowerCase() === DEFAULT_ADMIN_ID &&
      verifyPassword(DEFAULT_ADMIN_PASSWORD, updated.passwordHash);

    return apiResponse({
      id: updated.id,
      username: updated.username,
      email: updated.email,
      name: updated.name,
      role: updated.role,
      isDefaultCredentials,
      updatedAt: updated.updatedAt,
    });
  } catch (error) {
    console.error('Error updating admin credentials:', error);
    return apiError(error.message || 'Failed to update credentials', 500);
  }
}

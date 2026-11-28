import prisma from '@/lib/db';
import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import {
  DEFAULT_ADMIN_ID,
  DEFAULT_ADMIN_PASSWORD,
  verifyPassword,
} from '@/lib/password.mjs';

export const dynamic = 'force-dynamic';

function serializeProfile(user) {
  const isDefaultCredentials =
    (user.username || '').toLowerCase() === DEFAULT_ADMIN_ID &&
    verifyPassword(DEFAULT_ADMIN_PASSWORD, user.passwordHash);

  return {
    id: user.id,
    username: user.username || DEFAULT_ADMIN_ID,
    name: user.name,
    email: user.email,
    role: user.role,
    avatar: user.avatar,
    createdAt: user.createdAt,
    isDefaultCredentials,
  };
}

export async function GET() {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized', 401);
    }

    let user = null;
    if (session.user.id) {
      user = await prisma.user.findUnique({
        where: { id: session.user.id },
      });
    }

    if (!user && session.user.email) {
      user = await prisma.user.findUnique({
        where: { email: session.user.email },
      });
    }

    if (!user) {
      user = await prisma.user.findFirst({
        where: { role: 'ADMIN' },
      });
    }

    if (!user) {
      return apiResponse({
        id: session.user.id || '1',
        username: session.user.username || DEFAULT_ADMIN_ID,
        name: session.user.name || 'Administrator',
        email: session.user.email || 'admin@silverbytestudios.com',
        role: 'ADMIN',
        avatar: null,
        isDefaultCredentials: false,
      });
    }

    return apiResponse(serializeProfile(user));
  } catch (error) {
    console.error('Error fetching user profile:', error);
    return apiError(error.message || 'Failed to fetch profile', 500);
  }
}

export async function PUT(request) {
  try {
    const session = await requireAuth();
    if (!session) {
      return apiError('Unauthorized', 401);
    }

    const body = await request.json();
    const { name, email, avatar } = body;

    let user = null;
    if (session.user.id) {
      user = await prisma.user.findUnique({ where: { id: session.user.id } });
    }
    if (!user) {
      user = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
    }
    if (!user) {
      return apiError('Admin account not found', 404);
    }

    const data = {};
    if (typeof name === 'string' && name.trim()) {
      data.name = name.trim();
    }
    if (avatar !== undefined) {
      data.avatar = avatar;
    }
    if (typeof email === 'string' && email.trim()) {
      const normalizedEmail = email.trim().toLowerCase();
      if (normalizedEmail !== user.email.toLowerCase()) {
        const existing = await prisma.user.findUnique({
          where: { email: normalizedEmail },
        });
        if (existing && existing.id !== user.id) {
          return apiError('Email address is already in use by another account.', 409);
        }
        data.email = normalizedEmail;
      }
    }

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data,
    });

    return apiResponse(serializeProfile(updatedUser));
  } catch (error) {
    console.error('Error updating user profile:', error);
    return apiError(error.message || 'Failed to update profile', 500);
  }
}

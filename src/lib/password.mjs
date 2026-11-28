import crypto from 'node:crypto';

export const DEFAULT_ADMIN_ID = 'admin';
export const DEFAULT_ADMIN_PASSWORD = '1234';
export const DEFAULT_ADMIN_EMAIL = 'admin@silverbytestudios.com';

const SCRYPT_KEYLEN = 64;
const SCRYPT_PARAMS = { N: 16384, r: 8, p: 1 };

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, SCRYPT_KEYLEN, SCRYPT_PARAMS);
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

export function verifyPassword(password, storedHash) {
  if (!password || !storedHash || typeof storedHash !== 'string') return false;
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  try {
    const expected = Buffer.from(keyHex, 'hex');
    const actual = crypto.scryptSync(String(password), salt, expected.length, SCRYPT_PARAMS);
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function normalizeLoginId(value) {
  return String(value || '').trim().toLowerCase();
}

export function validateAdminId(value) {
  const normalized = normalizeLoginId(value);
  if (normalized.length < 3 || normalized.length > 64) {
    return { valid: false, error: 'Admin ID must be between 3 and 64 characters.' };
  }
  if (!/^[a-z0-9._@-]+$/.test(normalized)) {
    return {
      valid: false,
      error: 'Admin ID can only contain letters, numbers, dots, underscores, hyphens, or @.',
    };
  }
  return { valid: true, value: normalized };
}

/**
 * Ensures the studio has an initialized admin account with first-time credentials
 * (default ID "admin", default password "1234") without ever overwriting credentials
 * that have already been initialized or updated from the dashboard.
 */
export async function ensureDefaultAdminCredentials(prisma) {
  const existingAdmin = await prisma.user.findFirst({
    where: { role: 'ADMIN' },
    orderBy: { createdAt: 'asc' },
  });

  if (!existingAdmin) {
    return prisma.user.create({
      data: {
        username: DEFAULT_ADMIN_ID,
        email: DEFAULT_ADMIN_EMAIL,
        name: 'Admin',
        passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD),
        role: 'ADMIN',
      },
    });
  }

  if (!existingAdmin.username) {
    return prisma.user.update({
      where: { id: existingAdmin.id },
      data: {
        username: DEFAULT_ADMIN_ID,
        passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD),
      },
    });
  }

  if (!existingAdmin.passwordHash) {
    return prisma.user.update({
      where: { id: existingAdmin.id },
      data: {
        passwordHash: hashPassword(DEFAULT_ADMIN_PASSWORD),
      },
    });
  }

  return existingAdmin;
}

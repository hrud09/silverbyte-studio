import crypto from 'node:crypto';

export const DEFAULT_ADMIN_ID = 'admin';
/** The old built-in password. Only used to warn accounts that still have it. Never assign it. */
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

/** First-time password from the environment. There is deliberately no built-in fallback. */
function initialPasswordHash() {
  const password = process.env.ADMIN_INITIAL_PASSWORD || '';
  return password.length >= 12 ? hashPassword(password) : null;
}

/**
 * Ensures an admin account exists without overwriting credentials already set.
 * With no ADMIN_INITIAL_PASSWORD (12+ characters) the account has no password, so password
 * sign-in stays closed until one is set with `npm run admin:password`.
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
        passwordHash: initialPasswordHash(),
        role: 'ADMIN',
      },
    });
  }

  const data = {};
  if (!existingAdmin.username) data.username = DEFAULT_ADMIN_ID;
  if (!existingAdmin.passwordHash) {
    const passwordHash = initialPasswordHash();
    if (passwordHash) data.passwordHash = passwordHash;
  }
  if (!Object.keys(data).length) return existingAdmin;
  return prisma.user.update({ where: { id: existingAdmin.id }, data });
}

/**
 * Freelancer accounts. Separate from the admin login on purpose: many admin routes accept any
 * NextAuth session, so freelancers must never receive one.
 */
import { createHash, randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import prisma from '@/lib/db';
import { hashPassword, verifyPassword } from '@/lib/password.mjs';
import { StudioError } from '@/lib/studioError';
import { audit, sendStudioEmail } from '@/lib/studioNotify';

const COOKIE = 'sb_artist';
const DAYS = 24 * 60 * 60 * 1000;
const SESSION_DAYS = 30;
const LIFETIME = { INVITE: 7 * DAYS, RESET: DAYS };
const digestOf = (token) => createHash('sha256').update(String(token)).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');
// Checked for unknown emails too, so response time does not reveal who has an account.
const DUMMY_HASH = hashPassword(newToken());

export function cleanEmail(value) {
  const email = String(value || '').trim().toLowerCase();
  if (email.length > 200 || !/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+$/.test(email)) throw new StudioError('Enter a valid email address');
  return email;
}
export function cleanPassword(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 128) throw new StudioError('Use a password of 12 to 128 characters');
  return value;
}

/* ---------- Links ---------- */
/** Make a single-use link. Earlier links of the same kind for this email stop working. */
export async function createLink(kind, email, { name = '', artistId = null } = {}) {
  const token = newToken();
  await prisma.$transaction([
    prisma.artistToken.deleteMany({ where: { kind, email } }),
    prisma.artistToken.create({ data: { digest: digestOf(token), kind, email, name, artistId, expiresAt: new Date(Date.now() + LIFETIME[kind]) } }),
  ]);
  return `/studio/join#${token}`;
}

export async function readLink(token) {
  const found = await prisma.artistToken.findUnique({ where: { digest: digestOf(token) } });
  if (!found || found.expiresAt < new Date()) throw new StudioError('This link has expired or was already used. Ask the studio for a new one');
  return found;
}

export async function useLink(token, { name, password, agreed }) {
  const link = await readLink(token);
  const passwordHash = hashPassword(cleanPassword(password));
  const consume = async (tx) => {
    const { count } = await tx.artistToken.deleteMany({ where: { digest: link.digest } });
    if (!count) throw new StudioError('This link was already used');
  };
  let artist;
  if (link.kind === 'INVITE') {
    const cleanName = String(name || '').trim().slice(0, 60);
    if (!cleanName) throw new StudioError('Enter your name');
    const config = await prisma.studioConfig.findUnique({ where: { id: 'main' } });
    if (config?.agreement && agreed !== config.agreementVersion) throw new StudioError('Read and accept the agreement to continue');
    artist = await prisma.$transaction(async (tx) => {
      await consume(tx);
      return tx.artist.create({
        data: { email: link.email, name: cleanName, passwordHash, ...(config?.agreement ? { agreementVersion: config.agreementVersion, agreedAt: new Date() } : {}) },
      });
    });
    await audit('Account created from an invite', artist.id);
  } else {
    artist = await prisma.$transaction(async (tx) => {
      await consume(tx);
      await tx.artistSession.deleteMany({ where: { artistId: link.artistId } });
      return tx.artist.update({ where: { id: link.artistId }, data: { passwordHash, failedLogins: 0, lockedUntil: null } });
    });
    await audit('Password reset. All devices signed out', artist.id);
  }
  await startSession(artist);
  return { artist, invited: link.kind === 'INVITE' };
}

export async function forgotPassword(value) {
  const email = cleanEmail(value);
  const artist = await prisma.artist.findUnique({ where: { email } });
  if (!artist || !['ACTIVE', 'PENDING'].includes(artist.status)) return;
  const recent = await prisma.artistToken.findFirst({ where: { kind: 'RESET', email, createdAt: { gt: new Date(Date.now() - 5 * 60 * 1000) } } });
  if (recent) return;
  const link = await createLink('RESET', email, { artistId: artist.id });
  await sendStudioEmail(email, 'Reset your Silver Byte Studio password', 'Use this link within 24 hours to choose a new password. If you did not ask for it, ignore this email.', link, 'Choose a new password');
}

/* ---------- Sessions ---------- */
async function startSession(artist) {
  const token = newToken();
  const device = (await headers()).get('user-agent') || '';
  await prisma.artistSession.create({
    data: { digest: digestOf(token), artistId: artist.id, device: device.slice(0, 300), expiresAt: new Date(Date.now() + SESSION_DAYS * DAYS) },
  });
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production' && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(process.env.NEXTAUTH_URL || ''),
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  });
}

export async function signIn(emailValue, password) {
  const email = cleanEmail(emailValue);
  const wrong = new StudioError('Wrong email or password', 401);
  const artist = await prisma.artist.findUnique({ where: { email } });
  if (artist?.lockedUntil > new Date()) throw new StudioError('Too many attempts. Wait 15 minutes, then try again', 429);
  const ok = verifyPassword(typeof password === 'string' ? password.slice(0, 200) : '', artist?.passwordHash || DUMMY_HASH);
  if (!artist || !ok) {
    if (artist) {
      const { failedLogins } = await prisma.artist.update({ where: { id: artist.id }, data: { failedLogins: { increment: 1 } } });
      if (failedLogins >= 8) {
        await prisma.artist.update({ where: { id: artist.id }, data: { failedLogins: 0, lockedUntil: new Date(Date.now() + 15 * 60 * 1000) } });
        await audit('Sign-in paused for 15 minutes after 8 wrong passwords', artist.id);
      }
    }
    throw wrong;
  }
  if (!['ACTIVE', 'PENDING'].includes(artist.status)) throw new StudioError('This account is suspended. Contact the studio', 403);
  await prisma.artist.update({ where: { id: artist.id }, data: { failedLogins: 0, lockedUntil: null } });
  await prisma.artistSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await startSession(artist);
  await audit('Signed in', artist.id);
  return artist;
}

/** The signed-in freelancer, or null. Suspending an account takes effect on the next request. */
export async function currentArtist() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.artistSession.findUnique({ where: { digest: digestOf(token) }, include: { artist: true } });
  if (!session || session.expiresAt < new Date() || !['ACTIVE', 'PENDING'].includes(session.artist.status)) return null;
  if (Date.now() - session.lastSeenAt > 60 * 60 * 1000) {
    await prisma.artistSession.updateMany({ where: { digest: session.digest }, data: { lastSeenAt: new Date() } });
  }
  return { ...session.artist, sessionDigest: session.digest };
}

/** For pages: send anyone else to the sign-in page. */
export async function artistOrLogin() {
  const artist = await currentArtist();
  if (!artist) redirect('/studio/login');
  return artist;
}

export async function signOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await prisma.artistSession.deleteMany({ where: { digest: digestOf(token) } });
  jar.delete(COOKIE);
}

export async function changePassword(artist, current, next) {
  if (!verifyPassword(String(current || '').slice(0, 200), artist.passwordHash)) throw new StudioError('Your current password is wrong');
  const passwordHash = hashPassword(cleanPassword(next));
  await prisma.$transaction([
    prisma.artist.update({ where: { id: artist.id }, data: { passwordHash } }),
    prisma.artistSession.deleteMany({ where: { artistId: artist.id, digest: { not: artist.sessionDigest } } }),
  ]);
  await audit('Password changed. Other devices signed out', artist.id);
}

/** The agreement this freelancer still has to accept, or null. */
export async function agreementDue(artist) {
  const config = await prisma.studioConfig.findUnique({ where: { id: 'main' } });
  return config?.agreement && artist.agreementVersion !== config.agreementVersion ? config : null;
}

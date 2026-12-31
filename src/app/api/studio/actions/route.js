import prisma from '@/lib/db';
import * as auth from '@/lib/artistAuth';
import { StudioError, runAction } from '@/lib/studioError';
import { audit, tellOwner } from '@/lib/studioNotify';
import { isDay } from '@/lib/taskRules';
import * as tasks from '@/lib/tasks';

export const dynamic = 'force-dynamic';

const signedIn = (fn) => async (body) => {
  const artist = await auth.currentArtist();
  if (!artist) throw new StudioError('Sign in again', 401);
  return fn(artist, body);
};
/** Only an approved freelancer, and only on their own task. */
const onTask = (fn) =>
  signedIn(async (artist, body) => {
    if (artist.status !== 'ACTIVE') throw new StudioError('Your account is waiting for approval', 403);
    return fn(await tasks.getTask(body.taskId, { artistId: artist.id }), body, artist);
  });
const text = (value, max) => String(value ?? '').trim().slice(0, max);

const actions = {
  async signIn(body) {
    await auth.signIn(body.email, body.password);
  },
  signOut: () => auth.signOut(),
  forgot: (body) => auth.forgotPassword(body.email),
  async readLink(body) {
    const link = await auth.readLink(body.token);
    const config = link.kind === 'INVITE' ? await prisma.studioConfig.findUnique({ where: { id: 'main' } }) : null;
    return { kind: link.kind, email: link.email, name: link.name, agreement: config?.agreement || '', agreementVersion: config?.agreementVersion || 0 };
  },
  async useLink(body) {
    const { artist, invited } = await auth.useLink(body.token, body);
    if (invited) await tellOwner(`${artist.name} joined and is waiting for your approval`, `/admin/packs/artists/${artist.id}`);
  },

  answer: onTask(async (task, body, artist) => {
    if (body.accept === true && (await auth.agreementDue(artist))) throw new StudioError('Accept the current agreement on the Account page first');
    await tasks.answerOffer(task, body.accept === true, body.reason);
  }),
  extension: onTask((task, body) => tasks.askExtension(task, body.day, body.reason)),
  message: onTask((task, body) => tasks.addMessage(task, 'artist', body)),

  profile: signedIn(async (artist, body) => {
    const name = text(body.name, 60);
    if (!name) throw new StudioError('Enter your name');
    const payoutName = text(body.payoutName, 80);
    // Full account and card numbers are never stored here.
    if (/\d(?:[ -]?\d){5,}/.test(payoutName) || /\d(?:[ -]?\d){5,}/.test(text(body.payoutMethod, 60))) throw new StudioError('Leave out account numbers. Enter only the method and account name');
    const awayUntil = text(body.awayUntil, 10);
    if (awayUntil && !isDay(awayUntil)) throw new StudioError('Choose a valid date');
    const links = text(body.links, 1000);
    if (links.split(/\s+/).some((l) => l && !/^https:\/\/[^\s]+$/.test(l))) throw new StudioError('Portfolio links must start with https://');
    await prisma.artist.update({
      where: { id: artist.id },
      data: {
        name, links, payoutName, awayUntil,
        payoutMethod: text(body.payoutMethod, 60),
        phone: text(body.phone, 30),
        country: text(body.country, 60),
        timeZone: text(body.timeZone, 60),
        languages: text(body.languages, 120),
        skills: text(body.skills, 500),
        availability: ['AVAILABLE', 'BUSY', 'AWAY'].includes(body.availability) ? body.availability : 'AVAILABLE',
        weeklySheets: Math.min(100, Math.max(0, Math.trunc(Number(body.weeklySheets)) || 0)),
        emailUpdates: body.emailUpdates === true,
      },
    });
    if (payoutName !== artist.payoutName || text(body.payoutMethod, 60) !== artist.payoutMethod) await audit('Payout details changed', artist.id);
  }),
  password: signedIn((artist, body) => auth.changePassword(artist, body.current, body.next)),
  signOutOthers: signedIn(async (artist) => {
    await prisma.artistSession.deleteMany({ where: { artistId: artist.id, digest: { not: artist.sessionDigest } } });
    await audit('Signed out other devices', artist.id);
  }),
  agree: signedIn(async (artist, body) => {
    const config = await prisma.studioConfig.findUnique({ where: { id: 'main' } });
    if (!config?.agreement || body.version !== config.agreementVersion) throw new StudioError('The agreement has changed. Refresh the page and read it again');
    await prisma.artist.update({ where: { id: artist.id }, data: { agreementVersion: config.agreementVersion, agreedAt: new Date() } });
    await audit(`Accepted agreement version ${config.agreementVersion}`, artist.id);
  }),
  problem: signedIn(async (artist, body) => {
    const problem = text(body.text, 1000);
    if (!problem) throw new StudioError('Describe the problem');
    const { count } = await prisma.artistPayment.updateMany({ where: { id: String(body.paymentId), artistId: artist.id }, data: { problem } });
    if (!count) throw new StudioError('Payment not found', 404);
    await tellOwner(`${artist.name} reported a problem with a payment: ${problem}`, '/admin/packs/payments');
  }),
  readNotices: signedIn(async (artist) => {
    await prisma.studioNotice.updateMany({ where: { artistId: artist.id, readAt: null }, data: { readAt: new Date() } });
  }),
};

export function POST(request) {
  return runAction(request, actions);
}

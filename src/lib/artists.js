import prisma from '@/lib/db';
import { StudioError } from '@/lib/studioError';
import { cleanEmail, createLink } from '@/lib/artistAuth';
import { audit, sendStudioEmail, tellArtist } from '@/lib/studioNotify';
import { OPEN } from '@/lib/taskRules';

/** Owner-side account management. */
async function find(id) {
  const artist = await prisma.artist.findUnique({ where: { id: String(id || '') } });
  if (!artist || artist.status === 'REMOVED') throw new StudioError('Freelancer not found', 404);
  return artist;
}

export async function inviteArtist({ email: value, name }) {
  const email = cleanEmail(value);
  if (await prisma.artist.findUnique({ where: { email } })) throw new StudioError('This person already has an account', 409);
  const link = await createLink('INVITE', email, { name: String(name || '').trim().slice(0, 60) });
  const sent = await sendStudioEmail(email, 'Your invitation to Silver Byte Studio', 'Silver Byte Studio invited you to work on game art. This link works once and expires in 7 days.', link, 'Create your account');
  await audit(`Invited ${email}`);
  return { link, sent };
}

export async function cancelInvite({ email }) {
  await prisma.artistToken.deleteMany({ where: { kind: 'INVITE', email: String(email || '') } });
  await audit(`Invite for ${email} cancelled`);
}

export async function resetLink({ artistId }) {
  const artist = await find(artistId);
  await audit('Password link created by the owner', artist.id);
  return { link: await createLink('RESET', artist.email, { artistId: artist.id }) };
}

export async function setArtistStatus({ artistId, status }) {
  if (!['ACTIVE', 'SUSPENDED'].includes(status)) throw new StudioError('Unknown status');
  const artist = await find(artistId);
  await prisma.$transaction([
    prisma.artist.update({ where: { id: artist.id }, data: { status } }),
    ...(status === 'SUSPENDED' ? [prisma.artistSession.deleteMany({ where: { artistId: artist.id } })] : []),
  ]);
  await audit(status === 'ACTIVE' ? 'Approved by the owner' : 'Suspended and signed out', artist.id);
  if (status === 'ACTIVE') await tellArtist(artist.id, 'Your account is approved. New tasks will appear in your studio');
}

export async function saveArtistNotes({ artistId, notes, defaultFee }) {
  const artist = await find(artistId);
  const fee = Number(defaultFee || 0);
  if (!Number.isInteger(fee) || fee < 0 || fee > 1_000_000) throw new StudioError('Enter the fee as a whole number of BDT');
  await prisma.artist.update({ where: { id: artist.id }, data: { notes: String(notes || '').slice(0, 5000), defaultFee: fee } });
}

/** Erase personal details. Tasks and payments stay, without a name, because they are business records. */
export async function removeArtist({ artistId }) {
  const artist = await find(artistId);
  const busy = await prisma.packTask.count({
    where: { artistId: artist.id, OR: [{ status: { in: OPEN } }, { status: 'ACCEPTED', paymentId: null, fee: { gt: 0 } }] },
  });
  if (busy) throw new StudioError('Finish or cancel their open tasks and record unpaid work first');
  await prisma.$transaction([
    prisma.artistSession.deleteMany({ where: { artistId: artist.id } }),
    prisma.artistToken.deleteMany({ where: { email: artist.email } }),
    prisma.studioNotice.deleteMany({ where: { artistId: artist.id } }),
    prisma.studioNotice.deleteMany({ where: { artistId: null, text: { startsWith: `${artist.name} ` } } }),
    prisma.studioAudit.updateMany({ where: { text: `Invited ${artist.email}` }, data: { text: 'Invited a freelancer who was later removed' } }),
    prisma.artist.update({
      where: { id: artist.id },
      data: {
        status: 'REMOVED', name: 'Former freelancer', email: `removed-${artist.id}@invalid`, passwordHash: '!', phone: '', country: '', timeZone: '',
        languages: '', skills: '', links: '', payoutMethod: '', payoutName: '', notes: '', awayUntil: '', emailUpdates: false,
      },
    }),
  ]);
  await audit('Personal details erased', artist.id);
}

export async function saveAgreement({ text }) {
  const agreement = String(text || '').trim().slice(0, 50000);
  const old = await prisma.studioConfig.findUnique({ where: { id: 'main' } });
  if (agreement === (old?.agreement || '')) throw new StudioError('The agreement has not changed');
  await prisma.studioConfig.upsert({
    where: { id: 'main' },
    create: { id: 'main', agreement, agreementVersion: 1 },
    update: { agreement, agreementVersion: { increment: 1 } },
  });
  await audit(agreement ? 'New agreement version saved' : 'Agreement removed');
}

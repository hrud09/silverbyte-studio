import prisma from '@/lib/db';
import { sendEmail, isEmailConfigured } from '@/lib/email';
import { resolvePublicBaseUrl } from '@/lib/publicUrl.server';

const escape = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export async function sendStudioEmail(to, subject, text, path, button = 'Open Silver Byte Studio') {
  if (!isEmailConfigured() || !to) return false;
  const { baseUrl } = await resolvePublicBaseUrl();
  const url = `${baseUrl}${path}`;
  const { sent } = await sendEmail({
    to,
    subject,
    text: `${text}\n\n${url}\n\nSilver Byte Studio`,
    html: `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.6;color:#18181b;max-width:520px"><p>${escape(text).replaceAll('\n', '<br>')}</p><p><a href="${escape(url)}" style="display:inline-block;padding:10px 18px;background:#cf3a2e;color:#fff;border-radius:8px;text-decoration:none">${escape(button)}</a></p><p style="font-size:12px;color:#71717a">Silver Byte Studio</p></div>`,
  });
  return sent;
}

/** Tell a freelancer. A failed email never undoes the action it reports. */
export async function tellArtist(artistId, text, link = '/studio') {
  try {
    await prisma.studioNotice.create({ data: { artistId, text, link } });
    const artist = await prisma.artist.findUnique({ where: { id: artistId }, select: { email: true, emailUpdates: true, status: true } });
    if (artist?.emailUpdates && artist.status === 'ACTIVE') await sendStudioEmail(artist.email, text.split('\n')[0].slice(0, 120), text, link);
  } catch (error) {
    console.error('Could not notify a freelancer:', error);
  }
}

export async function tellOwner(text, link = '/admin/packs/review') {
  try {
    await prisma.studioNotice.create({ data: { text, link } });
    const owner = await prisma.user.findFirst({ where: { role: 'ADMIN' }, select: { email: true } });
    await sendStudioEmail(owner?.email, text.split('\n')[0].slice(0, 120), text, link);
  } catch (error) {
    console.error('Could not notify the owner:', error);
  }
}

export const audit = (text, artistId = null) =>
  prisma.studioAudit.create({ data: { text, artistId } }).catch((error) => console.error('Audit entry failed:', error));

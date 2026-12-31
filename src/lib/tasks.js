import prisma from '@/lib/db';
import { StudioError } from '@/lib/studioError';
import { overlay, OPEN, ARTIST_WORKING, isDay, today, showDay, money, daysUntil } from '@/lib/taskRules';
import { audit, tellArtist, tellOwner } from '@/lib/studioNotify';

export const sheetKey = (packId, sheetId) => `${packId}/${sheetId}`;
const words = (value, max, message) => {
  const text = String(value ?? '').trim().slice(0, max);
  if (!text && message) throw new StudioError(message);
  return text;
};
const adminLink = (t) => `/admin/packs/${t.packId}/${t.sheetId}`;
const artistLink = (t) => `/studio/task/${t.id}`;
const label = (t) => `${t.sheetId} ${t.title}`;

/** Recalculate what one sheet shows after its task changed. */
export async function refreshSheet(packId, sheetId, db = prisma) {
  const [sheet, task] = await Promise.all([
    db.packSheet.findUnique({ where: { packId_sheetId: { packId, sheetId } } }),
    db.packTask.findUnique({ where: { openKey: sheetKey(packId, sheetId) }, include: { artist: { select: { name: true } } } }),
  ]);
  if (!sheet) return;
  // Rows synced before online tasks existed have no Mac values yet.
  const base = sheet.macGroup ? sheet : { macGroup: sheet.group, macDetail: sheet.detail };
  await db.packSheet.updateMany({ where: { packId, sheetId }, data: { macGroup: base.macGroup, macDetail: base.macDetail, ...overlay(base, task) } });
}

/** Change a task only if it is still in one of the expected states, so two clicks cannot both win. */
async function move(tx, task, from, data) {
  const { count } = await tx.packTask.updateMany({ where: { id: task.id, status: { in: from } }, data });
  if (!count) throw new StudioError('This task has changed. Refresh the page and try again', 409);
}

export async function getTask(id, where = {}) {
  const task = typeof id === 'string' ? await prisma.packTask.findFirst({ where: { id, ...where }, include: { artist: true, pack: { select: { title: true } } } }) : null;
  if (!task) throw new StudioError('Task not found', 404);
  return task;
}

/* ---------- Owner ---------- */
export async function assignSheets({ packId, sheetIds, artistId, fee, due = '', prompt = '' }) {
  const ids = [...new Set(Array.isArray(sheetIds) ? sheetIds : [])];
  if (!ids.length || ids.length > 100) throw new StudioError('Choose between 1 and 100 sheets');
  const amount = Number(fee);
  if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000) throw new StudioError('Enter the fee as a whole number of BDT');
  if (due && (!isDay(due) || due < today())) throw new StudioError('Choose a deadline from today onwards');
  const artist = await prisma.artist.findUnique({ where: { id: String(artistId || '') } });
  if (artist?.status !== 'ACTIVE') throw new StudioError('Choose an approved freelancer');
  const sheets = await prisma.packSheet.findMany({ where: { packId, sheetId: { in: ids }, pack: { removedAt: null } }, orderBy: { position: 'asc' } });
  if (sheets.length !== ids.length) throw new StudioError('Some sheets no longer exist. Refresh the page');
  const blocked = sheets.filter((s) => !s.prompt || (s.macGroup || s.group) === 'done');
  if (blocked.length) throw new StudioError(`No brief is ready for ${blocked.map((s) => s.sheetId).join(', ')}`);
  const edited = ids.length === 1 ? String(prompt || '').trim().slice(0, 60000) : '';

  const tasks = await prisma.$transaction(async (tx) => {
    const busy = await tx.packTask.findMany({ where: { openKey: { in: ids.map((s) => sheetKey(packId, s)) } }, select: { sheetId: true } });
    if (busy.length) throw new StudioError(`Already assigned: ${busy.map((t) => t.sheetId).join(', ')}`, 409);
    const waiting = await tx.packCommand.findMany({ where: { openKey: { in: ids.map((s) => sheetKey(packId, s)) } }, select: { sheetId: true } });
    if (waiting.length) throw new StudioError(`Your Mac is still working on ${waiting.map((c) => c.sheetId).join(', ')}`, 409);
    const made = [];
    for (const s of sheets) {
      const title = s.name.replaceAll('_', ' ');
      made.push(
        await tx.packTask.create({
          data: {
            packId, sheetId: s.sheetId, openKey: sheetKey(packId, s.sheetId), artistId: artist.id, fee: amount, due,
            title: title.charAt(0).toUpperCase() + title.slice(1), count: s.count, prompt: edited || s.prompt, refs: s.refs,
          },
        })
      );
    }
    return made;
  }, { timeout: 30000 });
  await Promise.all(tasks.map((t) => refreshSheet(t.packId, t.sheetId)));
  const one = tasks.length === 1;
  await tellArtist(
    artist.id,
    `${one ? `New task: ${label(tasks[0])}` : `${tasks.length} new tasks`}. Fee ${money(amount)}${one ? '' : ' each'}${due ? `, due ${showDay(due)}` : ''}. Accept or decline`,
    one ? artistLink(tasks[0]) : '/studio'
  );
  await audit(`Offered ${tasks.map((t) => t.sheetId).join(', ')} at ${money(amount)}${one ? '' : ' each'}`, artist.id);
  return { count: tasks.length };
}

export async function requestChanges(task, feedback) {
  const text = words(feedback, 4000, 'Say what should change');
  await prisma.$transaction(async (tx) => {
    if (await tx.packCommand.findUnique({ where: { openKey: sheetKey(task.packId, task.sheetId) } })) throw new StudioError('Your Mac is still working on this sheet', 409);
    await move(tx, task, ['SUBMITTED', 'CUT'], { status: 'CHANGES', feedback: text, rounds: { increment: 1 }, reminded: '' });
    await tx.taskMessage.create({ data: { taskId: task.id, sender: 'studio', text: `Changes requested: ${text}` } });
  });
  await refreshSheet(task.packId, task.sheetId);
  await tellArtist(task.artistId, `Changes needed on ${label(task)}:\n${text}`, artistLink(task));
}

export async function editTask(task, { fee, due = '' }) {
  const amount = Number(fee);
  if (!Number.isInteger(amount) || amount < 0 || amount > 1_000_000) throw new StudioError('Enter the fee as a whole number of BDT');
  if (due && !isDay(due)) throw new StudioError('Choose a valid deadline');
  // The accepted fee is what was agreed, so it can go up but not down.
  if (task.status !== 'OFFERED' && amount < task.fee) throw new StudioError('The fee was already accepted, so it cannot be lowered');
  await prisma.$transaction((tx) => move(tx, task, OPEN.filter((s) => (task.status === 'OFFERED' ? s === 'OFFERED' : s !== 'OFFERED')), { fee: amount, due, reminded: '' }));
  await tellArtist(task.artistId, `${label(task)} was updated. Fee ${money(amount)}, ${due ? `due ${showDay(due)}` : 'no deadline'}`, artistLink(task));
  await audit(`${task.sheetId} changed to ${money(amount)}, ${due || 'no deadline'}`, task.artistId);
}

export async function cancelTask(task, reason) {
  const why = words(reason, 1000, 'Give the freelancer a reason');
  await prisma.$transaction(async (tx) => {
    if (await tx.packCommand.findUnique({ where: { openKey: sheetKey(task.packId, task.sheetId) } })) throw new StudioError('Your Mac is still working on this sheet', 409);
    await move(tx, task, OPEN, { status: 'CANCELLED', openKey: null, feedback: why, finishedAt: new Date() });
  });
  await refreshSheet(task.packId, task.sheetId);
  await tellArtist(task.artistId, `${label(task)} was cancelled: ${why}`, artistLink(task));
  await audit(`${task.sheetId} cancelled: ${why}`, task.artistId);
}

export async function answerExtension(task, agree) {
  if (!task.askedDue) throw new StudioError('There is no request to answer');
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.packTask.updateMany({
      where: { id: task.id, askedDue: task.askedDue, status: { in: ARTIST_WORKING } },
      data: { askedDue: '', askedWhy: '', ...(agree ? { due: task.askedDue, reminded: '' } : {}) },
    });
    if (!count) throw new StudioError('This request has changed. Refresh the page', 409);
  });
  await tellArtist(task.artistId, agree ? `New deadline for ${label(task)}: ${showDay(task.askedDue)}` : `The deadline for ${label(task)} stays ${showDay(task.due)}`, artistLink(task));
}

/** A cut that was approved in Studio on the Mac, instead of here, still counts as accepted. */
export async function settleLocalApprovals({ id, sheets }) {
  const done = sheets.filter((s) => s.macGroup === 'done').map((s) => s.sheetId);
  const tasks = await prisma.packTask.findMany({ where: { packId: id, status: 'CUT', sheetId: { in: done } } });
  for (const task of tasks) {
    if (await prisma.packCommand.findUnique({ where: { openKey: sheetKey(id, task.sheetId) } })) continue; // that decision reports by itself
    const { count } = await prisma.packTask.updateMany({ where: { id: task.id, status: 'CUT' }, data: { status: 'ACCEPTED', openKey: null, finishedAt: new Date() } });
    if (count) await tellArtist(task.artistId, `Accepted: ${label(task)}. Your fee is now waiting for payment`, artistLink(task));
  }
}

/* ---------- Freelancer ---------- */
export async function answerOffer(task, accept, reason) {
  await prisma.$transaction((tx) =>
    move(tx, task, ['OFFERED'], accept ? { status: 'WORKING' } : { status: 'DECLINED', openKey: null, feedback: words(reason, 1000), finishedAt: new Date() })
  );
  await refreshSheet(task.packId, task.sheetId);
  await audit(`${accept ? 'Accepted' : 'Declined'} ${task.sheetId} at ${money(task.fee)}`, task.artistId);
  await tellOwner(`${task.artist.name} ${accept ? 'accepted' : 'declined'} ${label(task)}${!accept && reason ? `: ${words(reason, 300)}` : ''}`, adminLink(task));
}

export async function askExtension(task, day, reason) {
  if (!task.due) throw new StudioError('This task has no deadline');
  if (!isDay(day) || day <= task.due || day < today()) throw new StudioError('Choose a date after the current deadline');
  const why = words(reason, 1000, 'Give a reason');
  await prisma.$transaction((tx) => move(tx, task, ARTIST_WORKING, { askedDue: day, askedWhy: why }));
  await tellOwner(`${task.artist.name} asked for more time on ${label(task)}, until ${showDay(day)}: ${why}`, adminLink(task));
}

export async function addMessage(task, sender, { text, submissionId, x, y }) {
  const clean = words(text, 4000, 'Write a message');
  let pin = {};
  if (submissionId) {
    const upload = await prisma.packSubmission.findFirst({ where: { id: String(submissionId), taskId: task.id } });
    const inside = [x, y].every((n) => typeof n === 'number' && n >= 0 && n <= 1);
    if (!upload || !inside) throw new StudioError('Choose a point on the artwork again');
    pin = { submissionId: upload.id, x, y };
  }
  await prisma.taskMessage.create({ data: { taskId: task.id, sender, text: clean, ...pin } });
  if (sender === 'studio') await tellArtist(task.artistId, `Message about ${label(task)}:\n${clean}`, artistLink(task));
  else await tellOwner(`${task.artist.name} wrote about ${label(task)}:\n${clean}`, adminLink(task));
}

export async function recordSubmission(task, upload) {
  await prisma.$transaction(async (tx) => {
    await move(tx, task, ARTIST_WORKING, { status: 'SUBMITTED', askedDue: '', askedWhy: '', ...(task.firstSentAt ? {} : { firstSentAt: new Date() }) });
    const number = (await tx.packSubmission.count({ where: { taskId: task.id } })) + 1;
    await tx.packSubmission.create({ data: { taskId: task.id, number, ...upload } });
  });
  await refreshSheet(task.packId, task.sheetId);
  await tellOwner(`${task.artist.name} submitted ${label(task)}`, adminLink(task));
}

/** One email the day before a deadline and one when it has passed. Runs on every check-in from the Mac. */
export async function sendReminders() {
  const tasks = await prisma.packTask.findMany({ where: { status: { in: ARTIST_WORKING }, due: { not: '' } } });
  for (const task of tasks) {
    const days = daysUntil(task.due);
    const kind = days < 0 ? 'late' : days <= 1 ? 'soon' : '';
    if (!kind || task.reminded === kind) continue;
    const { count } = await prisma.packTask.updateMany({ where: { id: task.id, reminded: task.reminded, due: task.due }, data: { reminded: kind } });
    if (count) await tellArtist(task.artistId, kind === 'late' ? `${label(task)} is past its deadline. Submit it or ask for more time` : `${label(task)} is ${days ? 'due tomorrow' : 'due today'}`, artistLink(task));
  }
}

/* ---------- Payments and records ---------- */
export async function recordPayment({ artistId, taskIds, method, reference, paidOn }) {
  const ids = [...new Set(Array.isArray(taskIds) ? taskIds.map(String) : [])];
  if (!ids.length) throw new StudioError('Choose at least one accepted task');
  if (!isDay(paidOn) || paidOn > today()) throw new StudioError('Enter the day you paid');
  const how = words(method, 60, 'Enter how you paid');
  const payment = await prisma.$transaction(async (tx) => {
    const tasks = await tx.packTask.findMany({ where: { id: { in: ids }, artistId, status: 'ACCEPTED', paymentId: null } });
    if (tasks.length !== ids.length) throw new StudioError('Some of these tasks are already paid. Refresh the page', 409);
    const made = await tx.artistPayment.create({
      data: { artistId, amount: tasks.reduce((sum, t) => sum + t.fee, 0), method: how, reference: words(reference, 120), paidOn },
    });
    const { count } = await tx.packTask.updateMany({ where: { id: { in: ids }, paymentId: null }, data: { paymentId: made.id } });
    if (count !== ids.length) throw new StudioError('Some of these tasks are already paid. Refresh the page', 409);
    return made;
  });
  await tellArtist(artistId, `Payment recorded: ${money(payment.amount)} by ${how} on ${showDay(paidOn)}`, '/studio/earnings');
  await audit(`Payment of ${money(payment.amount)} recorded for ${ids.length} ${ids.length === 1 ? 'task' : 'tasks'}`, artistId);
}

/** Counted from real tasks. Late means the first upload came after the deadline. */
export function trackRecord(tasks) {
  const accepted = tasks.filter((t) => t.status === 'ACCEPTED');
  const dated = accepted.filter((t) => t.due && t.firstSentAt);
  const sentOn = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dhaka' }).format(t.firstSentAt);
  return {
    accepted: accepted.length,
    onTime: dated.length ? Math.round((dated.filter((t) => sentOn(t) <= t.due).length / dated.length) * 100) : null,
    rounds: accepted.length ? accepted.reduce((s, t) => s + t.rounds, 0) / accepted.length : null,
    owed: accepted.filter((t) => !t.paymentId).reduce((s, t) => s + t.fee, 0),
    open: tasks.filter((t) => OPEN.includes(t.status)).length,
  };
}

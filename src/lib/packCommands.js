import prisma from '@/lib/db';
import { commandsChanged } from '@/lib/commandCache';
import { previewViewUrl } from '@/lib/packStorage';
import { StudioError } from '@/lib/studioError';
import { audit, tellArtist, tellOwner } from '@/lib/studioNotify';
import { refreshSheet, sheetKey } from '@/lib/tasks';

const TYPES = [
  'approve', 'request_changes', 'prepare', 'import', // one sheet's art
  'save_sheet', 'remove_sheet', 'approve_style', // the plan
  'new_pack', 'save_doc', 'approve_brief', 'add_reference', // the whole pack, so without a sheet ID
];

/** Queue a decision for the Mac. A sheet, or the pack itself, can only have one unfinished decision. */
export async function queueCommand(db, { type, packId, sheetId = '', rev = 0, data = {}, taskId = null }) {
  if (!TYPES.includes(type)) throw new StudioError('Unknown decision');
  const openKey = sheetKey(packId, sheetId);
  if (await db.packCommand.findUnique({ where: { openKey } })) throw new StudioError(`Your Mac is still working on the last decision for this ${sheetId ? 'sheet' : 'pack'}`, 409);
  return db.packCommand.create({ data: { type, packId, sheetId, rev, data, taskId, openKey } });
}

export async function cancelCommand(id) {
  const command = await prisma.$transaction(async (tx) => {
    const { count } = await tx.packCommand.updateMany({ where: { id, state: 'PENDING' }, data: { state: 'CANCELLED', openKey: null, finishedAt: new Date() } });
    if (!count) throw new StudioError('Your Mac already started this, so it cannot be cancelled', 409);
    const found = await tx.packCommand.findUnique({ where: { id } });
    if (found.type === 'import' && found.taskId) await tx.packTask.updateMany({ where: { id: found.taskId, status: 'IMPORTING' }, data: { status: 'SUBMITTED' } });
    return found;
  });
  await refreshSheet(command.packId, command.sheetId);
  commandsChanged();
}

/** The Mac takes a decision. Asking again for one it already took is allowed, in case the answer was lost. */
export async function claimCommand(id) {
  await prisma.packCommand.updateMany({ where: { id, state: 'PENDING' }, data: { state: 'RUNNING' } });
  const command = await prisma.packCommand.findUnique({ where: { id } });
  if (command?.state !== 'RUNNING') {
    commandsChanged();
    throw new StudioError('This decision is no longer waiting', 409);
  }
  const { type, packId, sheetId, rev, data } = command;
  const job = { ...data, id, type, pack: packId, sheet: sheetId, rev };
  if (data.key) {
    // A file the owner uploaded in the admin panel.
    job.url = await previewViewUrl(data.key);
  } else if (type === 'import') {
    const upload = await prisma.packSubmission.findUnique({ where: { id: data.submissionId } });
    if (!upload) throw new StudioError('The upload is missing', 404);
    Object.assign(job, { sha: upload.sha, url: await previewViewUrl(upload.key) });
  }
  return job;
}

export async function finishCommand(id, ok, resultText) {
  const result = String(resultText || '').slice(0, 4000);
  const command = await prisma.$transaction(async (tx) => {
    const { count } = await tx.packCommand.updateMany({
      where: { id, state: 'RUNNING' },
      data: { state: ok ? 'DONE' : 'FAILED', result, openKey: null, finishedAt: new Date() },
    });
    if (!count) return null; // already recorded
    const found = await tx.packCommand.findUnique({ where: { id }, include: { pack: { select: { title: true } } } });
    if (found.taskId && found.type === 'import') {
      await tx.packTask.updateMany({ where: { id: found.taskId, status: 'IMPORTING' }, data: { status: ok ? 'CUT' : 'SUBMITTED' } });
    }
    if (found.taskId && found.type === 'approve' && ok) {
      await tx.packTask.updateMany({ where: { id: found.taskId, status: 'CUT' }, data: { status: 'ACCEPTED', openKey: null, finishedAt: new Date() } });
    }
    return found;
  });
  commandsChanged();
  if (!command) return;
  await refreshSheet(command.packId, command.sheetId);
  const link = ['/admin/packs', command.packId, command.sheetId].filter(Boolean).join('/');
  const label = [command.sheetId, command.pack.title].filter(Boolean).join(', ');
  if (!ok) await tellOwner(`Your Mac could not finish ${label}: ${result.split('\n')[0]}`, link);
  else if (command.type === 'import') await tellOwner(`${label} is ${command.sheetId === 'S00' ? 'filed' : 'imported and cut'}. Check it before approving`, link);
  if (ok && command.type === 'approve') {
    await audit(`${label} r${String(command.rev).padStart(2, '0')} approved and exported`);
    if (command.taskId) {
      const task = await prisma.packTask.findUnique({ where: { id: command.taskId } });
      if (task?.status === 'ACCEPTED') await tellArtist(task.artistId, `Accepted: ${task.sheetId} ${task.title}. Your fee is now waiting for payment`, `/studio/task/${task.id}`);
    }
  }
}

/** Decisions about a pack that are not shown on a sheet page: unfinished ones, and the last one of each kind if it failed. */
export async function packDecisions(packId, sheetIds) {
  const found = await prisma.packCommand.findMany({
    where: { packId, state: { not: 'CANCELLED' } },
    orderBy: { createdAt: 'desc' },
    take: 100,
    select: { id: true, type: true, sheetId: true, state: true, result: true },
  });
  const known = new Set(sheetIds);
  const seen = new Set();
  return found.filter((c) => {
    if (known.has(c.sheetId)) return false;
    // A sheet that is not on the Mac yet, or one that was removed, is followed as a whole.
    const thread = c.sheetId || c.type;
    if (seen.has(thread)) return false;
    seen.add(thread);
    return c.state !== 'DONE';
  });
}

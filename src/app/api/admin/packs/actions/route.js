import prisma from '@/lib/db';
import { apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { commandsChanged } from '@/lib/commandCache';
import { cancelCommand, queueCommand } from '@/lib/packCommands';
import { StudioError, runAction } from '@/lib/studioError';
import * as tasks from '@/lib/tasks';
import * as plans from '@/lib/packPlans';
import * as artists from '@/lib/artists';
import { createStoreDraft } from '@/lib/storeDraft';
import { revalidateAssetsStore } from '@/lib/revalidate';

export const dynamic = 'force-dynamic';

async function getSheet({ packId, sheetId }) {
  const sheet = await prisma.packSheet.findFirst({ where: { packId: String(packId), sheetId: String(sheetId), pack: { removedAt: null } } });
  if (!sheet) throw new StudioError('Sheet not found', 404);
  const task = await prisma.packTask.findUnique({ where: { openKey: tasks.sheetKey(sheet.packId, sheet.sheetId) } });
  return { sheet, task };
}

const actions = {
  /** The fingerprint is the one behind the preview the owner was looking at. The Mac checks it again. */
  async approve(body) {
    const { sheet, task } = await getSheet(body);
    const shown = sheet.revisions.find((r) => r.rev === body.rev);
    if (!shown?.fingerprint || shown.fingerprint !== body.fingerprint) throw new StudioError('This art has changed. Refresh the page and check it again', 409);
    if ((sheet.macGroup || sheet.group) !== 'review' || shown.have !== sheet.count) throw new StudioError('This version is not ready to approve');
    if (task && task.status !== 'CUT') throw new StudioError('This sheet is with a freelancer. Finish that task first');
    if (task && shown.rev !== sheet.rev) throw new StudioError('Approve the newest version of a freelancer task');
    await queueCommand(prisma, { type: 'approve', packId: sheet.packId, sheetId: sheet.sheetId, rev: shown.rev, data: { fingerprint: shown.fingerprint }, taskId: task?.id });
    commandsChanged();
  },
  async changes(body) {
    const { sheet, task } = await getSheet(body);
    if (task) return tasks.requestChanges(task, body.text);
    const note = String(body.text || '').trim().slice(0, 4000);
    if (!note) throw new StudioError('Say what should change');
    if (!['review', 'finish'].includes(sheet.macGroup || sheet.group)) throw new StudioError('There is no art to change yet');
    await queueCommand(prisma, { type: 'request_changes', packId: sheet.packId, sheetId: sheet.sheetId, rev: sheet.rev, data: { note } });
    commandsChanged();
  },
  async prepare(body) {
    const { sheet, task } = await getSheet(body);
    if (task || !sheet.grid || (sheet.macGroup || sheet.group) === 'done') throw new StudioError('This sheet does not need a prompt');
    const fix = String(body.fix || '').trim().slice(0, 2000);
    await queueCommand(prisma, { type: 'prepare', packId: sheet.packId, sheetId: sheet.sheetId, rev: sheet.rev, data: { fix } });
    commandsChanged();
  },
  async import(body) {
    const { sheet, task } = await getSheet(body);
    if (task?.status !== 'SUBMITTED') throw new StudioError('There is no new upload to cut');
    const upload = await prisma.packSubmission.findFirst({ where: { taskId: task.id }, orderBy: { number: 'desc' } });
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.packTask.updateMany({ where: { id: task.id, status: 'SUBMITTED' }, data: { status: 'IMPORTING' } });
      if (!count) throw new StudioError('This task has changed. Refresh the page', 409);
      await queueCommand(tx, { type: 'import', packId: sheet.packId, sheetId: sheet.sheetId, rev: sheet.rev, data: { submissionId: upload.id }, taskId: task.id });
    });
    await tasks.refreshSheet(sheet.packId, sheet.sheetId);
    commandsChanged();
  },
  cancelDecision: (body) => cancelCommand(String(body.id)),
  async dismissDecision(body) {
    await prisma.packCommand.updateMany({ where: { id: String(body.id), state: 'FAILED' }, data: { state: 'CANCELLED' } });
  },

  newPack: plans.createPack,
  dropNewPack: plans.dropNewPack,
  saveDoc: plans.saveDoc,
  approveBrief: plans.approveBrief,
  saveSheet: plans.saveSheet,
  removeSheet: plans.removeSheet,
  approveStyle: plans.approveStyle,

  assign: tasks.assignSheets,
  edit: async (body) => tasks.editTask(await tasks.getTask(body.taskId), body),
  cancelTask: async (body) => tasks.cancelTask(await tasks.getTask(body.taskId), body.reason),
  extension: async (body) => tasks.answerExtension(await tasks.getTask(body.taskId), body.agree === true),
  message: async (body) => tasks.addMessage(await tasks.getTask(body.taskId), 'studio', body),
  pay: tasks.recordPayment,
  async resolveProblem(body) {
    await prisma.artistPayment.update({ where: { id: String(body.paymentId) }, data: { problem: '' } });
  },

  invite: artists.inviteArtist,
  cancelInvite: artists.cancelInvite,
  resetLink: artists.resetLink,
  artistStatus: artists.setArtistStatus,
  artistNotes: artists.saveArtistNotes,
  removeArtist: artists.removeArtist,
  agreement: artists.saveAgreement,

  async storeDraft(body) {
    const result = await createStoreDraft(body.packId);
    revalidateAssetsStore();
    return result;
  },
  async readNotices() {
    await prisma.studioNotice.updateMany({ where: { artistId: null, readAt: null }, data: { readAt: new Date() } });
  },
};

export async function POST(request) {
  if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
  return runAction(request, actions);
}

import prisma from '@/lib/db';
import { commandsChanged } from '@/lib/commandCache';
import { queueCommand } from '@/lib/packCommands';
import { StudioError } from '@/lib/studioError';
import { sheetKey } from '@/lib/tasks';

/** Edits to a pack's plan. The Mac owns the files, so each one is only a request that it checks again. */

const words = (value, max) => (typeof value === 'string' ? value.trim().slice(0, max) : '');
const line = (value, max) => words(value, max).replace(/\s+/g, ' ');

async function getPack(id) {
  const pack = await prisma.pack.findFirst({ where: { id: String(id || ''), removedAt: null, stage: { not: 'NEW' } } });
  if (!pack) throw new StudioError('Pack not found', 404);
  return pack;
}

async function send(command) {
  await queueCommand(prisma, command);
  commandsChanged();
}

/** "Harbor Town UI" becomes Harbor_Town_UI, the folder name Tools/pack.py expects. */
export function folderName(title) {
  return line(title, 100).normalize('NFKD').replace(/[\u0300-\u036f'\u2019]/g, '').split(/[^A-Za-z0-9]+/).filter(Boolean)
    .map((w) => w[0].toUpperCase() + w.slice(1)).join('_');
}

export async function createPack({ title, source, sheets, brief }) {
  const name = line(title, 100);
  const id = folderName(name);
  if (!/^[A-Z][A-Za-z0-9]*(_[A-Za-z0-9]+)+$/.test(id) || id.length > 100) throw new StudioError('Use a name with at least two words that starts with a letter');
  if (await prisma.pack.findFirst({ where: { id: { equals: id, mode: 'insensitive' } } })) throw new StudioError(`A pack in the folder ${id} already exists`, 409);
  const from = source ? await getPack(source) : null;
  const answers = Object.fromEntries(Object.entries(brief && typeof brief === 'object' ? brief : {}).slice(0, 20).map(([k, v]) => [k.slice(0, 80), line(v, 2000)]).filter(([, v]) => v));
  await prisma.$transaction(async (tx) => {
    await tx.pack.create({ data: { id, title: name, stage: 'NEW' } });
    await queueCommand(tx, { type: 'new_pack', packId: id, data: { title: name, source: from?.id || '', sheets: Boolean(from) && sheets === true, brief: answers } });
  });
  commandsChanged();
  return { id };
}

/** Forget a pack the Mac never made. */
export async function dropNewPack({ packId }) {
  const id = String(packId || '');
  await prisma.$transaction(async (tx) => {
    const pack = await tx.pack.findFirst({ where: { id, stage: 'NEW' } });
    if (!pack) throw new StudioError('This pack is already on your Mac', 409);
    if (await tx.packCommand.findFirst({ where: { packId: id, state: 'RUNNING' } })) throw new StudioError('Your Mac is creating this pack now', 409);
    await tx.packCommand.deleteMany({ where: { packId: id, state: { not: 'RUNNING' } } });
    await tx.pack.delete({ where: { id } });
  });
  commandsChanged();
}

const findDoc = (pack, key, mark) => {
  const doc = pack.docs.find((d) => d.key === key);
  if (!doc) throw new StudioError('Document not found', 404);
  if (!doc.mark || doc.mark !== mark) throw new StudioError('This document changed since you opened it. Refresh the page and repeat your edit', 409);
  return doc;
};

export async function saveDoc({ packId, doc: key, mark, text }) {
  const pack = await getPack(packId);
  if (!findDoc(pack, key, mark).edit) throw new StudioError('This document can only be edited on your Mac');
  if (typeof text !== 'string' || !text.trim() || text.length > 60000) throw new StudioError('The document is empty or too long');
  await send({ type: 'save_doc', packId: pack.id, data: { doc: key, mark, text } });
}

export async function approveBrief({ packId, mark }) {
  const pack = await getPack(packId);
  findDoc(pack, 'brief', mark);
  await send({ type: 'approve_brief', packId: pack.id, data: { mark } });
}

async function getEditable(packId, sheetId) {
  const sheet = await prisma.packSheet.findUnique({ where: { packId_sheetId: { packId, sheetId } } });
  if (sheet && (sheet.macGroup || sheet.group) === 'done') throw new StudioError('This sheet is already approved');
  if (await prisma.packTask.findUnique({ where: { openKey: sheetKey(packId, sheetId) } })) throw new StudioError('This sheet is with a freelancer. Finish that task first');
  return sheet;
}

export async function saveSheet({ packId, sheetId, mark = '', row }) {
  const pack = await getPack(packId);
  const id = String(sheetId || '').trim().toUpperCase();
  if (!/^S\d{2,3}[A-Z]?$/.test(id)) throw new StudioError('Use a sheet ID such as S05 or S05A');
  const sheet = await getEditable(pack.id, id);
  if (!mark && sheet) throw new StudioError(`${id} already exists`, 409);
  if (mark && sheet?.plan?.mark !== mark) throw new StudioError('This sheet changed since you opened it. Refresh the page and repeat your edit', 409);
  if (!row || typeof row !== 'object') throw new StudioError('Nothing to save');
  const short = Object.fromEntries(['category', 'columns', 'rows', 'cell', 'background', 'family', 'width', 'height'].map((k) => [k, line(String(row[k] ?? ''), 200)]));
  const data = {
    mark: String(mark),
    row: {
      ...short,
      notes: line(row.notes, 4000),
      refs: (Array.isArray(row.refs) ? row.refs : []).slice(0, 10).map((r) => String(r).slice(0, 400)),
      items: (Array.isArray(row.items) ? row.items : []).slice(0, 100).map((i) => ({ name: line(i?.name, 80), text: line(i?.text, 1000) })),
    },
  };
  await send({ type: 'save_sheet', packId: pack.id, sheetId: id, data });
}

export async function removeSheet({ packId, sheetId, mark }) {
  const pack = await getPack(packId);
  const sheet = await getEditable(pack.id, String(sheetId));
  if (!sheet?.plan?.mark || sheet.plan.mark !== mark) throw new StudioError('This sheet changed since you opened it. Refresh the page', 409);
  if (sheet.rev) throw new StudioError('This sheet already has art, so it stays in the plan');
  await send({ type: 'remove_sheet', packId: pack.id, sheetId: sheet.sheetId, data: { mark } });
}

export async function approveStyle({ packId, rev, raw }) {
  const pack = await getPack(packId);
  const sheet = await prisma.packSheet.findUnique({ where: { packId_sheetId: { packId: pack.id, sheetId: 'S00' } } });
  const shown = sheet?.versions.find((v) => v.rev === rev);
  // The storage key holds the digest of the original, so the Mac can confirm it is the art the owner saw.
  if (!shown?.raw || shown.raw !== raw) throw new StudioError('This art has changed. Refresh the page and check it again', 409);
  if (sheet.group !== 'review') throw new StudioError('The style test is not waiting for approval');
  await send({ type: 'approve_style', packId: pack.id, sheetId: 'S00', rev, data: { sha: raw.split('/').pop().split('.')[0] } });
}

/** Queue a file the owner uploaded: art for a sheet, or a new reference image. */
export async function fileUpload({ packId, sheetId, key, sha, name }) {
  if (!sheetId) return send({ type: 'add_reference', packId, data: { key, sha, name: line(name, 120) } });
  const sheet = await getUploadSheet(packId, sheetId);
  return send({ type: 'import', packId, sheetId, rev: sheet.rev, data: { key, sha } });
}

export async function getUploadSheet(packId, sheetId) {
  const pack = await getPack(packId);
  const sheet = await getEditable(pack.id, String(sheetId));
  if (!sheet) throw new StudioError('Sheet not found', 404);
  if (!sheet.grid) throw new StudioError('This sheet is made from other art, so it takes no uploads');
  return sheet;
}
export { getPack };

import { createHash, randomBytes } from 'node:crypto';
import prisma from '@/lib/db';
import { overlay } from '@/lib/taskRules';
import { commandsChanged } from '@/lib/commandCache';

/** Who acts next on a sheet. Same groups and wording as the Studio app on the Mac. */
export const GROUPS = {
  review: { label: 'Your review', help: 'Look at the art, then approve it or ask for changes' },
  finish: { label: 'Agent to finish', help: 'Claude or Codex must cut, fix or add missing files' },
  artist: { label: 'With artist', help: 'Waiting for an artist to upload' },
  make: { label: 'To generate', help: 'No art yet' },
  done: { label: 'Done', help: 'Approved. Nothing left to draw' },
};

const digestOf = (token) => createHash('sha256').update(token).digest('hex');

/** Create a key for the Mac. Any earlier key stops working. */
export async function connectDevice() {
  const token = randomBytes(32).toString('base64url');
  await prisma.$transaction([
    prisma.studioDevice.updateMany({ where: { revokedAt: null }, data: { revokedAt: new Date() } }),
    prisma.studioDevice.create({ data: { digest: digestOf(token) } }),
  ]);
  commandsChanged();
  return token;
}

export async function disconnectDevice() {
  await prisma.studioDevice.updateMany({ where: { revokedAt: null }, data: { revokedAt: new Date() } });
  commandsChanged();
}

/** Approved freelancers for the assign form, with how much they already have. */
export async function assignableArtists() {
  const found = await prisma.artist.findMany({
    where: { status: 'ACTIVE' },
    orderBy: { name: 'asc' },
    select: { id: true, name: true, availability: true, defaultFee: true, _count: { select: { tasks: { where: { openKey: { not: null } } } } } },
  });
  return found.map(({ _count, ...a }) => ({ ...a, open: _count.tasks }));
}

export function deviceDigest(request) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer /, '');
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? digestOf(token) : '';
}

/** The connected Mac making this request, or null. Admin sessions are not accepted here. */
export async function requireDevice(request) {
  const digest = deviceDigest(request);
  const device = digest && (await prisma.studioDevice.findUnique({ where: { digest } }));
  return device && !device.revokedAt ? device : null;
}

export function getDevice() {
  return prisma.studioDevice.findFirst({ where: { revokedAt: null }, orderBy: { createdAt: 'desc' } });
}

/* ---------- Checking what the Mac sends ---------- */
export class InvalidSync extends Error {}

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');
const whole = (value) => (Number.isInteger(value) && value >= 0 && value <= 1_000_000 ? value : 0);
const list = (value, max) => (Array.isArray(value) ? value.slice(0, max) : []);

export function packId(value) {
  if (typeof value !== 'string' || !/^[A-Za-z0-9]\w{0,99}$/.test(value)) throw new InvalidSync('Invalid pack name');
  return value;
}

/** Only itch.io pages become links, so a synced value can never be a script or another site. */
function itchLink(value) {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && (url.hostname === 'itch.io' || url.hostname.endsWith('.itch.io')) ? url.href : '';
  } catch {
    return '';
  }
}

export const previewKey = (pack, sheet, rev, sha) =>
  `packs/${pack}/${sheet}/r${String(rev).padStart(2, '0')}-${sha}.png`;

export function readSnapshot(body) {
  const id = packId(body?.id);
  const pack = {
    title: text(body.title, 120) || id.replaceAll('_', ' '),
    stage: ['PRODUCTION', 'LIVE'].includes(body.stage) ? body.stage : 'OTHER',
    version: text(body.version, 30),
    price: text(body.price, 60),
    itchUrl: itchLink(body.itchUrl),
    status: text(body.status, 1000),
    nextStep: text(body.nextStep, 1000),
    total: whole(body.total),
    verified: whole(body.verified),
  };
  const seen = new Set();
  const sheets = list(body.sheets, 2000).map((s, position) => {
    if (typeof s?.id !== 'string' || !/^\w{1,40}$/.test(s.id) || seen.has(s.id)) throw new InvalidSync('Invalid sheet ID');
    if (!Object.hasOwn(GROUPS, s.group)) throw new InvalidSync(`Unknown group on ${s.id}`);
    seen.add(s.id);
    return {
      packId: id,
      sheetId: s.id,
      position,
      name: text(s.name, 200),
      group: s.group,
      detail: text(s.detail, 200),
      macGroup: s.group,
      macDetail: text(s.detail, 200),
      rev: whole(s.rev),
      prompt: text(s.prompt, 60000),
      refs: list(s.refs, 20)
        .filter((sha) => typeof sha === 'string' && /^[0-9a-f]{64}$/.test(sha))
        .map((sha) => `packs/${id}/refs/${sha}.png`),
      count: whole(s.count),
      verified: whole(s.verified),
      grid: text(s.grid, 40),
      objects: text(s.objects, 20000),
      files: list(s.files, 2000).map((f) => text(f, 200)),
      revisions: list(s.revisions, 100).map((r) => {
        const rev = whole(r?.rev);
        const sha = text(r?.preview, 64);
        return {
          rev,
          have: whole(r?.have),
          fingerprint: text(r?.fingerprint, 64),
          preview: /^[0-9a-f]{64}$/.test(sha) ? previewKey(id, s.id, rev, sha) : '',
        };
      }),
      history: list(s.history, 100).map((h) => ({
        revision: text(h?.revision, 10),
        date: text(h?.date, 40),
        tool: text(h?.tool, 60),
        size: text(h?.size, 40),
      })),
    };
  });
  const events = ['studio', 'log'].flatMap((source) =>
    list(body.events?.[source], 200).map((e, position) => ({
      packId: id,
      position,
      source,
      title: text(e?.title, 500),
      text: text(e?.text, 20000),
    }))
  );
  return { id, pack, sheets, events };
}

export async function saveSnapshot({ id, pack, sheets, events }) {
  const fresh = { ...pack, syncedAt: new Date(), removedAt: null };
  const open = await prisma.packTask.findMany({ where: { packId: id, openKey: { not: null } }, include: { artist: { select: { name: true } } } });
  const tasks = new Map(open.map((t) => [t.sheetId, t]));
  sheets = sheets.map((s) => ({ ...s, ...overlay(s, tasks.get(s.sheetId)) }));
  await prisma.$transaction([
    prisma.pack.upsert({ where: { id }, create: { id, ...fresh }, update: fresh }),
    prisma.packSheet.deleteMany({ where: { packId: id } }),
    prisma.packEvent.deleteMany({ where: { packId: id } }),
    prisma.packSheet.createMany({ data: sheets }),
    prisma.packEvent.createMany({ data: events }),
  ]);
}

/** Preview keys this pack refers to that are not in storage yet. */
export async function missingPreviews(id) {
  const [sheets, stored] = await Promise.all([
    prisma.packSheet.findMany({ where: { packId: id }, select: { revisions: true, refs: true }, orderBy: { position: 'asc' } }),
    prisma.packPreview.findMany({ where: { packId: id }, select: { key: true } }),
  ]);
  const have = new Set(stored.map((p) => p.key));
  const wanted = sheets.flatMap((s) => [...s.revisions.map((r) => r.preview), ...s.refs]);
  return [...new Set(wanted)].filter((key) => key && !have.has(key));
}

/* ---------- Reading for the admin pages ---------- */
export async function countByGroup(where = {}) {
  const found = await prisma.packSheet.groupBy({
    by: ['group'],
    where: { pack: { removedAt: null }, ...where },
    _count: { _all: true },
  });
  return Object.fromEntries(Object.keys(GROUPS).map((g) => [g, found.find((f) => f.group === g)?._count._all || 0]));
}

export const niceName = (value) => {
  const s = String(value || '').replaceAll('_', ' ');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

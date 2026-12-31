import prisma from '@/lib/db';
import { slugifyAsset } from '@/lib/gameAssets';
import { normalizeItchUrl } from '@/lib/itchScraper';
import { StudioError } from '@/lib/studioError';

const sameUrl = (value) => {
  try {
    return String(normalizeItchUrl(value)).toLowerCase();
  } catch {
    return '';
  }
};

/** The store entry for a pack: the one linked to it, or one with the same itch.io page. */
export async function findStoreEntry(pack) {
  const select = { id: true, title: true, status: true, externalUrl: true };
  const linked = pack.gameAssetId && (await prisma.gameAsset.findUnique({ where: { id: pack.gameAssetId }, select }));
  if (linked) return linked;
  const url = sameUrl(pack.itchUrl);
  if (!url) return null;
  const entries = await prisma.gameAsset.findMany({ where: { externalUrl: { contains: 'itch.io' } }, select });
  return entries.find((e) => sameUrl(e.externalUrl) === url) || null;
}

/** Add a pack to the Assets Store. Always a draft: publishing is the owner's decision. */
export async function createStoreDraft(packId) {
  const pack = await prisma.pack.findFirst({ where: { id: String(packId || ''), removedAt: null } });
  if (!pack) throw new StudioError('Pack not found', 404);
  if (!sameUrl(pack.itchUrl)) throw new StudioError('This pack has no itch.io page yet');
  const existing = await findStoreEntry(pack);
  if (existing) {
    await prisma.pack.update({ where: { id: pack.id }, data: { gameAssetId: existing.id } });
    return { created: false, title: existing.title };
  }
  const amount = pack.price.match(/\$\s?(\d+(?:\.\d{1,2})?)/)?.[1];
  const free = /free/i.test(pack.price) || Number(amount) === 0 || (!pack.price && /\bfree$/i.test(pack.title));
  if (!free && !amount) throw new StudioError('Add this pack\'s price to the Live table in PACKS.md first');
  const base = slugifyAsset(pack.title) || 'asset-pack';
  const taken = new Set((await prisma.gameAsset.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((a) => a.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n += 1) slug = `${base}-${n}`;
  await prisma.$transaction(async (tx) => {
    const made = await tx.gameAsset.create({
      data: {
        slug,
        title: pack.title,
        category: /\b(gui|ui)\b/i.test(pack.title) ? 'UI' : '2D',
        pricing: free ? 'FREE' : 'PAID',
        priceLabel: free ? 'Free' : `$${amount}`,
        version: pack.version.replace(/^v/i, '') || '1.0',
        deliveryType: 'EXTERNAL_URL',
        externalUrl: pack.itchUrl,
        status: 'DRAFT',
      },
    });
    // Two clicks at once: only the first keeps its draft.
    const { count } = await tx.pack.updateMany({ where: { id: pack.id, gameAssetId: pack.gameAssetId }, data: { gameAssetId: made.id } });
    if (!count) throw new StudioError('A draft was just created. Refresh the page', 409);
  });
  return { created: true, title: pack.title };
}

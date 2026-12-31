import prisma from '@/lib/db';
import { artLinks } from '@/lib/packs';

/** Every pack's images that a prompt can attach, with links to the ones in storage. The pack being edited comes first. */
export async function referenceLibraries(packId) {
  const packs = await prisma.pack.findMany({ where: { removedAt: null, stage: { not: 'NEW' } }, orderBy: { title: 'asc' }, select: { id: true, title: true, library: true } });
  const link = await artLinks(packs.flatMap((p) => p.library.map((l) => l.view)));
  return packs
    .map((p) => ({ ...p, library: p.library.map((l) => ({ name: l.name, view: link(l.view) })) }))
    .sort((a, b) => (b.id === packId) - (a.id === packId));
}

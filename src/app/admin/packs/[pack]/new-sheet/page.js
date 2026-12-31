import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { isPackStorageConfigured } from '@/lib/packStorage';
import { referenceLibraries } from '@/lib/planPage';
import PlanEditor from '@/components/admin/packs/PlanEditor';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Add sheet' };

export default async function NewSheetPage({ params }) {
  const { pack: id } = await params;
  const pack = await prisma.pack.findFirst({
    where: { id, removedAt: null, stage: { notIn: ['NEW', 'LIVE'] } },
    select: { title: true, sheets: { select: { sheetId: true, versions: true, macGroup: true } } },
  });
  if (!pack) notFound();
  const ids = pack.sheets.map((s) => s.sheetId);
  const last = Math.max(0, ...ids.map((s) => Number(s.match(/\d+/)?.[0]) || 0));
  const next = ids.length ? `S${String(last + 1).padStart(2, '0')}` : 'S00';
  const packs = await referenceLibraries(id);
  // Start with the approved style test attached, because every sheet must match it.
  const style = pack.sheets.find((s) => s.sheetId === 'S00' && s.macGroup === 'done')?.versions.find((v) => v.raw);
  const name = style && `${id}_S00_r${String(style.rev).padStart(2, '0')}.png`;
  const refs = name && packs[0]?.library.some((l) => l.name === name) ? [`${id}/${name}`] : [];
  return (
    <div className={styles.page} style={{ maxWidth: 980 }}>
      <header className={styles.head}>
        <div>
          <Link href={`/admin/packs/${id}`} className={styles.back}><ChevronLeft size={15} /> {pack.title}</Link>
          <h1 className={styles.title}>Add sheet</h1>
        </div>
      </header>
      <PlanEditor packId={id} sheetId={next} plan={{ refs }} packs={packs} isNew canUpload={isPackStorageConfigured()} />
    </div>
  );
}

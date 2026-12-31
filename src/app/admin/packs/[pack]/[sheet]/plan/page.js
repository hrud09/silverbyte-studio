import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { isPackStorageConfigured } from '@/lib/packStorage';
import { referenceLibraries } from '@/lib/planPage';
import PlanEditor from '@/components/admin/packs/PlanEditor';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Edit plan' };

export default async function PlanPage({ params }) {
  const { pack: id, sheet: sheetId } = await params;
  const sheet = await prisma.packSheet.findFirst({ where: { packId: id, sheetId, pack: { removedAt: null } } });
  if (!sheet?.plan.mark || sheet.macGroup === 'done') notFound();
  // Files beyond the planned objects are extra states, added to the manifest by hand.
  const planned = new Set(sheet.plan.items.map((i) => `${i.name}.png`));
  const extraStates = sheet.files.length > 0 && (sheet.files.length !== planned.size || sheet.files.some((f) => !planned.has(f)));
  return (
    <div className={styles.page} style={{ maxWidth: 980 }}>
      <header className={styles.head}>
        <div>
          <Link href={`/admin/packs/${id}/${sheetId}`} className={styles.back}><ChevronLeft size={15} /> {sheetId}</Link>
          <h1 className={styles.title}>Edit the plan of {sheetId}</h1>
        </div>
      </header>
      <PlanEditor packId={id} sheetId={sheetId} plan={sheet.plan} packs={await referenceLibraries(id)} hasArt={sheet.rev > 0} extraStates={extraStates} canUpload={isPackStorageConfigured()} />
    </div>
  );
}

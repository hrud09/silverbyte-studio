import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import NewPackForm from '@/components/admin/packs/NewPackForm';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'New pack' };

export default async function NewPackPage() {
  const [packs, planned] = await Promise.all([
    prisma.pack.findMany({ where: { removedAt: null, stage: { not: 'NEW' } }, orderBy: { title: 'asc' }, select: { id: true, title: true, docs: true } }),
    prisma.packSheet.groupBy({ by: ['packId'], where: { grid: { not: '' } }, _count: { _all: true } }),
  ]);
  const count = new Map(planned.map((p) => [p.packId, p._count._all]));
  const options = packs.map((p) => ({
    id: p.id, title: p.title, planned: count.get(p.id) || 0, hasStyle: p.docs.some((d) => d.key === 'style' && d.text.includes('PROMPT STYLE START')),
  }));
  return (
    <div className={styles.page} style={{ maxWidth: 860 }}>
      <header className={styles.head}>
        <div>
          <Link href="/admin/packs" className={styles.back}><ChevronLeft size={15} /> All packs</Link>
          <h1 className={styles.title}>New pack</h1>
          <p className={styles.muted}>Your Mac creates the folder, brief, style profile and sheet plan</p>
        </div>
      </header>
      <NewPackForm packs={options} />
    </div>
  );
}

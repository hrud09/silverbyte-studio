import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { GROUPS, getDevice, niceName } from '@/lib/packs';
import MacStatus from '@/components/admin/packs/MacStatus';
import SheetViewer from '@/components/admin/packs/SheetViewer';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';

const NEXT = {
  review: 'Check every state. Then approve it, or ask for changes, in Silver Byte Studio on your Mac.',
  finish: 'Claude or Codex must finish the files before you can approve this sheet.',
  artist: 'Waiting for the artist to upload.',
  make: 'No art has been made for this sheet yet.',
  done: 'Nothing to do. This sheet is finished.',
};

function Fold({ title, children }) {
  return (
    <details className={`${styles.panel} ${styles.fold}`}>
      <summary>{title}</summary>
      <pre className={styles.pre}>{children}</pre>
    </details>
  );
}

export async function generateMetadata({ params }) {
  const { pack, sheet } = await params;
  return { title: `${sheet} · ${pack.replaceAll('_', ' ')}` };
}

export default async function SheetPage({ params }) {
  const { pack, sheet: sheetId } = await params;
  const [sheet, device] = await Promise.all([
    prisma.packSheet.findFirst({
      where: { packId: pack, sheetId, pack: { removedAt: null } },
      include: { pack: { select: { title: true } } },
    }),
    getDevice(),
  ]);
  if (!sheet) notFound();

  const keys = sheet.revisions.map((r) => r.preview).filter(Boolean);
  const stored = new Set(
    (await prisma.packPreview.findMany({ where: { key: { in: keys } }, select: { key: true } })).map((p) => p.key)
  );
  const revisions = sheet.revisions.map((r) => ({
    rev: r.rev,
    have: r.have,
    url: stored.has(r.preview) ? `/api/admin/packs/preview?key=${encodeURIComponent(r.preview)}` : '',
  }));

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <Link href={`/admin/packs/${pack}`} className={styles.back}><ChevronLeft size={15} /> {sheet.pack.title}</Link>
          <h1 className={styles.title}>{sheet.sheetId} · {niceName(sheet.name)}</h1>
          <p className={styles.muted}>
            {sheet.count} {sheet.count === 1 ? 'sprite' : 'sprites'}{sheet.grid ? `, ${sheet.grid} grid` : ''}
          </p>
        </div>
        <MacStatus device={device} />
      </header>

      <div className={styles.work}>
        {revisions.length ? (
          <SheetViewer sheetId={sheet.sheetId} count={sheet.count} revisions={revisions} />
        ) : (
          <section className={`${styles.panel} ${styles.pad}`}>
            <h2>No preview</h2>
            <p className={styles.note}>
              {sheet.group === 'make' ? 'The artwork appears here after it is generated and cut.' : 'This sheet was made without a staged preview. Its files are on your Mac.'}
            </p>
          </section>
        )}
        <aside className={styles.side}>
          <section className={`${styles.panel} ${styles.pad}`}>
            <div><span className={`${styles.tag} ${styles[sheet.group] || ''}`}>{GROUPS[sheet.group]?.label}</span></div>
            <h2>{sheet.detail}</h2>
            <p className={styles.note}>{NEXT[sheet.group]}</p>
          </section>
          {sheet.objects && <Fold title="Object list">{sheet.objects}</Fold>}
          <Fold title={`File names (${sheet.files.length})`}>{sheet.files.join('\n')}</Fold>
          {sheet.history.length > 0 && (
            <Fold title={`Imported sheets (${sheet.history.length})`}>
              {sheet.history.map((h) => [h.revision, h.date, h.tool, h.size].filter(Boolean).join(' · ')).join('\n')}
            </Fold>
          )}
        </aside>
      </div>
    </div>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { OPEN, TASK_STATUS, money, today } from '@/lib/taskRules';
import SheetActions from '@/components/admin/packs/SheetActions';
import TaskRoom from '@/components/admin/packs/TaskRoom';
import { GROUPS, assignableArtists, getDevice, niceName } from '@/lib/packs';
import MacStatus from '@/components/admin/packs/MacStatus';
import SheetViewer from '@/components/admin/packs/SheetViewer';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';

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
  const [sheet, device, artists, tasks, decisions] = await Promise.all([
    prisma.packSheet.findFirst({
      where: { packId: pack, sheetId, pack: { removedAt: null } },
      include: { pack: { select: { title: true } } },
    }),
    getDevice(),
    assignableArtists(),
    prisma.packTask.findMany({
      where: { packId: pack, sheetId },
      orderBy: { createdAt: 'desc' },
      include: { artist: { select: { id: true, name: true } }, submissions: { orderBy: { number: 'desc' } }, messages: { orderBy: { createdAt: 'asc' } } },
    }),
    prisma.packCommand.findMany({ where: { packId: pack, sheetId, state: { not: 'CANCELLED' } }, orderBy: { createdAt: 'desc' }, take: 1 }),
  ]);
  if (!sheet) notFound();
  const task = tasks.find((t) => OPEN.includes(t.status));
  const earlier = tasks.filter((t) => t !== task);
  const [decision] = decisions;
  const command = decision && ['PENDING', 'RUNNING'].includes(decision.state) ? decision : null;
  const macOnline = Boolean(device?.lastSeenAt) && new Date() - device.lastSeenAt < 40 * 60 * 1000;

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
        ) : !task?.submissions.length && (
          <section className={`${styles.panel} ${styles.pad}`}>
            <h2>No preview</h2>
            <p className={styles.note}>
              {!sheet.rev ? 'The artwork appears here after it is generated and cut.' : 'This sheet was made without a staged preview. Its files are on your Mac.'}
            </p>
          </section>
        )}
        <aside className={styles.side}>
          <section className={`${styles.panel} ${styles.pad}`}>
            <div><span className={`${styles.tag} ${styles[sheet.group] || ''}`}>{GROUPS[sheet.group]?.label}</span></div>
            <h2>{sheet.detail}</h2>
          </section>
          <SheetActions
            sheet={{
              packId: pack, sheetId: sheet.sheetId, count: sheet.count, rev: sheet.rev, grid: sheet.grid, prompt: sheet.prompt,
              macGroup: sheet.macGroup || sheet.group, revisions: sheet.revisions,
            }}
            task={task && { id: task.id, status: task.status, fee: task.fee, due: task.due, askedDue: task.askedDue, askedWhy: task.askedWhy, artistName: task.artist.name }}
            command={command && { id: command.id, type: command.type, state: command.state }}
            lastFailure={decision?.state === 'FAILED' ? { type: decision.type, result: decision.result } : null}
            artists={artists}
            today={today()}
            macOnline={macOnline}
          />
          {decision?.type === 'import' && decision.state === 'DONE' && <Fold title="Cut report">{decision.result}</Fold>}
          {earlier.length > 0 && (
            <Fold title={`Earlier tasks (${earlier.length})`}>
              {earlier.map((t) => `${t.artist.name}: ${TASK_STATUS[t.status].studio}, ${money(t.fee)}${t.feedback ? `\n${t.feedback}` : ''}`).join('\n\n')}
            </Fold>
          )}
          {sheet.objects && <Fold title="Object list">{sheet.objects}</Fold>}
          <Fold title={`File names (${sheet.files.length})`}>{sheet.files.join('\n')}</Fold>
          {sheet.history.length > 0 && (
            <Fold title={`Imported sheets (${sheet.history.length})`}>
              {sheet.history.map((h) => [h.revision, h.date, h.tool, h.size].filter(Boolean).join(' · ')).join('\n')}
            </Fold>
          )}
        </aside>
        {task && (
          <div className={styles.stack}>
          <TaskRoom
            key={task.id}
            taskId={task.id}
            uploads={task.submissions.map(({ id, number, check }) => ({ id, number, check }))}
            messages={task.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))}
            me="studio"
            others={task.artist.name}
            api="/api/admin/packs/actions"
            fileUrl="/api/admin/packs/submission?id="
          />
          </div>
        )}
      </div>
    </div>
  );
}

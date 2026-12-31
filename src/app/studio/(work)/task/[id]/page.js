import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { artistOrLogin } from '@/lib/artistAuth';
import { ARTIST_WORKING, OPEN, TASK_STATUS, dueText, isLate, money, showDay } from '@/lib/taskRules';
import TaskRoom from '@/components/admin/packs/TaskRoom';
import { AskExtension, CopyBrief, OfferAnswer, UploadArt } from '@/components/studio/TaskForms';
import styles from '@/components/admin/packs/packs.module.css';
import portal from '@/components/studio/portal.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Task' };

const NEXT = {
  SUBMITTED: 'The studio is checking your upload.',
  IMPORTING: 'The studio is checking your upload.',
  CUT: 'The studio is checking your upload.',
  ACCEPTED: 'Accepted. Payment is on your Earnings page.',
  DECLINED: 'You declined this task.',
  CANCELLED: 'The studio cancelled this task.',
};

export default async function TaskPage({ params }) {
  const artist = await artistOrLogin();
  const { id } = await params;
  const task = artist.status === 'ACTIVE' && (await prisma.packTask.findFirst({
    where: { id, artistId: artist.id },
    include: { pack: { select: { title: true } }, submissions: { orderBy: { number: 'desc' } }, messages: { orderBy: { createdAt: 'asc' } } },
  }));
  if (!task) notFound();
  const working = ARTIST_WORKING.includes(task.status);
  const visible = !['DECLINED', 'CANCELLED'].includes(task.status);
  return (
    <div className={styles.page}>
      <header>
        <Link href="/studio" className={styles.back}><ChevronLeft size={15} /> Tasks</Link>
        <h1 className={styles.title}>{task.sheetId} · {task.title}</h1>
        <p className={styles.muted}>{task.pack.title}, {task.count} {task.count === 1 ? 'sprite' : 'sprites'} on one sheet</p>
      </header>
      <div className={styles.columns}>
        <div className={styles.stack}>
          {visible && (
            <section className={styles.panel}>
              <div className={styles.titleRow}><h2>Brief</h2><CopyBrief text={task.prompt} /></div>
              <pre className={portal.brief} tabIndex={0}>{task.prompt}</pre>
              {task.refs.length > 0 && (
                <>
                  <div className={styles.titleRow}><h2>References, in order</h2></div>
                  <div className={portal.refs}>
                    {task.refs.map((ref, i) => (
                      <a key={ref + i} href={`/api/studio/file?task=${task.id}&ref=${i}`} target="_blank" rel="noopener">
                        {/* eslint-disable-next-line @next/next/no-img-element -- private link that expires, so it must not be cached or optimized */}
                        <img src={`/api/studio/file?task=${task.id}&ref=${i}`} alt="" loading="lazy" />
                        Reference {i + 1}
                      </a>
                    ))}
                  </div>
                </>
              )}
            </section>
          )}
          <TaskRoom
            taskId={task.id}
            uploads={task.submissions.map(({ id: key, number, check }) => ({ id: key, number, check }))}
            messages={task.messages.map((m) => ({ ...m, createdAt: m.createdAt.toISOString() }))}
            me="artist"
            others="Studio"
            api="/api/studio/actions"
            fileUrl="/api/studio/file?upload="
            canWrite={OPEN.includes(task.status)}
          />
        </div>
        <aside className={`${styles.stack} ${styles.first}`}>
          <section className={`${styles.panel} ${styles.pad}`}>
            <div><span className={`${styles.tag} ${styles[TASK_STATUS[task.status].group] || ''}`}>{TASK_STATUS[task.status].artist}</span></div>
            <dl className={styles.facts}>
              <div><dt>Fee</dt><dd>{money(task.fee)}</dd></div>
              <div><dt>Deadline</dt><dd className={isLate(task) ? styles.late : ''}>{dueText(task)}</dd></div>
            </dl>
            {NEXT[task.status] && <p className={styles.note}>{NEXT[task.status]}</p>}
            {['CHANGES', 'CANCELLED'].includes(task.status) && task.feedback && (
              <div className={styles.alert}><strong>{task.status === 'CHANGES' ? 'What to change' : 'Reason'}</strong><p className={styles.pre}>{task.feedback}</p></div>
            )}
            {task.status === 'OFFERED' && <OfferAnswer taskId={task.id} />}
          </section>
          {working && <UploadArt taskId={task.id} />}
          {working && task.due && (task.askedDue ? <p className={styles.note}>You asked for more time, until {showDay(task.askedDue)}.</p> : <AskExtension taskId={task.id} due={task.due} />)}
        </aside>
      </div>
    </div>
  );
}

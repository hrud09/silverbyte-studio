import Link from 'next/link';
import prisma from '@/lib/db';
import { agreementDue, artistOrLogin } from '@/lib/artistAuth';
import { TASK_STATUS, dueText, isLate, money } from '@/lib/taskRules';
import Notices from '@/components/admin/packs/Notices';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Tasks' };

const SECTIONS = [
  ['New offers', ['OFFERED']],
  ['To do', ['CHANGES', 'WORKING']],
  ['In review', ['SUBMITTED', 'IMPORTING', 'CUT']],
  ['Finished', ['ACCEPTED', 'DECLINED', 'CANCELLED']],
];

export default async function TasksPage() {
  const artist = await artistOrLogin();
  if (artist.status !== 'ACTIVE') {
    return (
      <section className={`${styles.panel} ${styles.pad}`}>
        <h1 className={styles.title}>Welcome, {artist.name}</h1>
        <p className={styles.note}>Your account is waiting for approval. You can complete your profile while you wait.</p>
        <div><Link href="/studio/account" className="btn btn-primary">Complete your profile</Link></div>
      </section>
    );
  }
  const [tasks, notices, agreement] = await Promise.all([
    prisma.packTask.findMany({ where: { artistId: artist.id }, orderBy: { createdAt: 'desc' }, include: { pack: { select: { title: true } } } }),
    prisma.studioNotice.findMany({ where: { artistId: artist.id, readAt: null }, orderBy: { createdAt: 'desc' }, take: 20 }),
    agreementDue(artist),
  ]);
  return (
    <div className={styles.page}>
      <h1 className={styles.title}>Your tasks</h1>
      {agreement && <p className={styles.alert}>There is a new agreement to read before you accept more work. <Link href="/studio/account" className={styles.link}>Read it</Link></p>}
      {notices.length > 0 && <Notices api="/api/studio/actions" notices={notices.map((n) => ({ id: n.id, text: n.text, link: n.link, at: n.createdAt.toISOString() }))} />}
      {SECTIONS.map(([title, states]) => {
        const list = tasks.filter((t) => states.includes(t.status));
        if (title !== 'To do') {
          if (!list.length) return null;
        } else {
          // Closest deadline first. Tasks without one go last.
          list.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
        }
        return (
          <section key={title} className={styles.panel}>
            <h2>{title} ({list.length})</h2>
            {list.map((t) => (
              <Link key={t.id} href={`/studio/task/${t.id}`} className={styles.row}>
                <span className={styles.rowId}>{t.sheetId}</span>
                <span className={styles.rowText}>
                  {t.title}
                  <small className={isLate(t) ? styles.late : ''}>{t.pack.title} · {money(t.fee)} · {dueText(t)}</small>
                </span>
                <span className={`${styles.tag} ${styles[TASK_STATUS[t.status].group] || ''}`}>{TASK_STATUS[t.status].artist}</span>
              </Link>
            ))}
            {!list.length && <p className={styles.empty}>Nothing to do right now. New offers appear here.</p>}
          </section>
        );
      })}
    </div>
  );
}

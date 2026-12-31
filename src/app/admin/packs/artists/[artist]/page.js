import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { trackRecord } from '@/lib/tasks';
import { TASK_STATUS, dueText, isLate, money, showDay } from '@/lib/taskRules';
import { ArtistControls } from '@/components/admin/packs/ArtistForms';
import When from '@/components/admin/packs/When';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Freelancer' };

export default async function ArtistPage({ params }) {
  const { artist: id } = await params;
  const artist = await prisma.artist.findUnique({
    where: { id },
    include: { tasks: { orderBy: { createdAt: 'desc' }, include: { pack: { select: { title: true } } } } },
  });
  if (!artist || artist.status === 'REMOVED') notFound();
  const activity = await prisma.studioAudit.findMany({ where: { artistId: id }, orderBy: { createdAt: 'desc' }, take: 40 });
  const t = trackRecord(artist.tasks);
  const facts = [
    ['Email', artist.email],
    ['Phone', artist.phone && `${artist.phone} (not verified)`],
    ['Country', artist.country],
    ['Time zone', artist.timeZone],
    ['Languages', artist.languages],
    ['Availability', { AVAILABLE: 'Available', BUSY: 'Busy', AWAY: 'Away' }[artist.availability] + (artist.availability === 'AWAY' && artist.awayUntil ? ` until ${showDay(artist.awayUntil)}` : '')],
    ['Sheets a week', artist.weeklySheets],
    ['Paid by', [artist.payoutMethod, artist.payoutName].filter(Boolean).join(', ')],
    ['Agreement', artist.agreementVersion ? `Version ${artist.agreementVersion}, ${artist.agreedAt.toLocaleDateString('en-GB')}` : 'Not accepted'],
  ].filter(([, v]) => v);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <Link href="/admin/packs/artists" className={styles.back}><ChevronLeft size={15} /> Freelancers</Link>
          <h1 className={styles.title}>{artist.name}</h1>
        </div>
      </header>
      <div className={styles.stats}>
        <div className={styles.stat}>Accepted<strong>{t.accepted}</strong></div>
        <div className={styles.stat}>On time<strong>{t.onTime === null ? '–' : `${t.onTime}%`}</strong></div>
        <div className={styles.stat}>Changes per sheet<strong>{t.rounds === null ? '–' : t.rounds.toFixed(1)}</strong></div>
        <div className={styles.stat}>To pay<strong>{money(t.owed)}</strong></div>
      </div>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={`${styles.panel} ${styles.pad}`}>
            <h2>Profile</h2>
            <dl className={styles.facts}>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {artist.skills && <p className={styles.note}>{artist.skills}</p>}
            {artist.links.split(/\s+/).filter((l) => l.startsWith('https://')).map((l) => (
              <a key={l} href={l} target="_blank" rel="noopener noreferrer nofollow" className={styles.link}>{l}</a>
            ))}
          </section>
          <section className={styles.panel}>
            <h2>Tasks ({artist.tasks.length})</h2>
            {artist.tasks.map((x) => (
              <Link key={x.id} href={`/admin/packs/${x.packId}/${x.sheetId}`} className={styles.row}>
                <span className={styles.rowId}>{x.sheetId}</span>
                <span className={styles.rowText}>{x.title}<small className={isLate(x) ? styles.late : ''}>{x.pack.title} · {money(x.fee)} · {dueText(x)}</small></span>
                <span className={`${styles.tag} ${styles[TASK_STATUS[x.status].group] || ''}`}>{TASK_STATUS[x.status].studio}</span>
              </Link>
            ))}
            {!artist.tasks.length && <p className={styles.empty}>No tasks yet. Open a sheet to assign one.</p>}
          </section>
          <section className={styles.panel}>
            <h2>History</h2>
            <ul className={styles.log}>{activity.map((a) => <li key={a.id}>{a.text} <When at={a.createdAt.toISOString()} /></li>)}</ul>
          </section>
        </div>
        <div className={styles.stack}>
          <ArtistControls key={artist.status} artist={{ id, name: artist.name, status: artist.status, notes: artist.notes, defaultFee: artist.defaultFee }} />
        </div>
      </div>
    </div>
  );
}

import prisma from '@/lib/db';
import { GROUPS, getDevice, niceName } from '@/lib/packs';
import MacStatus from '@/components/admin/packs/MacStatus';
import Notices from '@/components/admin/packs/Notices';
import SheetRow from '@/components/admin/packs/SheetRow';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review queue' };

const SECTIONS = [
  ['review', 'Nothing is waiting for your review.'],
  ['finish', 'No sheets are waiting for Claude or Codex.'],
];

export default async function ReviewPage() {
  const [sheets, device, notices, queued] = await Promise.all([
    prisma.packSheet.findMany({
      where: { group: { in: SECTIONS.map(([g]) => g) }, pack: { removedAt: null } },
      select: { id: true, packId: true, sheetId: true, name: true, group: true, detail: true, pack: { select: { title: true } } },
      orderBy: [{ packId: 'asc' }, { position: 'asc' }],
    }),
    getDevice(),
    prisma.studioNotice.findMany({ where: { artistId: null, readAt: null }, orderBy: { createdAt: 'desc' }, take: 30 }),
    prisma.packCommand.count({ where: { state: 'PENDING' } }),
  ]);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Review queue</h1>
          <p className={styles.muted}>Open a sheet to approve it or ask for changes</p>
        </div>
        <MacStatus device={device} />
      </header>
      {queued > 0 && <p className={styles.note}>{queued} {queued === 1 ? 'decision is' : 'decisions are'} waiting for your Mac.</p>}
      {notices.length > 0 && (
        <Notices api="/api/admin/packs/actions" notices={notices.map((n) => ({ id: n.id, text: n.text, link: n.link, at: n.createdAt.toISOString() }))} />
      )}
      {SECTIONS.map(([group, empty]) => {
        const list = sheets.filter((s) => s.group === group);
        return (
          <section key={group} className={styles.panel}>
            <h2>{GROUPS[group].label} ({list.length})</h2>
            {list.map((s) => (
              <SheetRow key={s.id} sheet={{ ...s, title: niceName(s.name) }} sub={s.pack.title} />
            ))}
            {!list.length && <p className={styles.empty}>{empty}</p>}
          </section>
        );
      })}
    </div>
  );
}

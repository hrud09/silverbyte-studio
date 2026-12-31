import prisma from '@/lib/db';
import { GROUPS, getDevice, niceName } from '@/lib/packs';
import MacStatus from '@/components/admin/packs/MacStatus';
import SheetRow from '@/components/admin/packs/SheetRow';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Review queue' };

const SECTIONS = [
  ['review', 'Nothing is waiting for your review.'],
  ['finish', 'No sheets are waiting for Claude or Codex.'],
];

export default async function ReviewPage() {
  const [sheets, device] = await Promise.all([
    prisma.packSheet.findMany({
      where: { group: { in: SECTIONS.map(([g]) => g) }, pack: { removedAt: null } },
      include: { pack: { select: { title: true } } },
      orderBy: [{ packId: 'asc' }, { position: 'asc' }],
    }),
    getDevice(),
  ]);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Review queue</h1>
          <p className={styles.muted}>Look here, then approve in Silver Byte Studio on your Mac</p>
        </div>
        <MacStatus device={device} />
      </header>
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

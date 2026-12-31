import Link from 'next/link';
import prisma from '@/lib/db';
import { HEAVY, countByGroup, getDevice } from '@/lib/packs';
import { formatNumber } from '@/lib/utils';
import MacStatus from '@/components/admin/packs/MacStatus';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Asset Packs' };

function PackRow({ pack }) {
  const working = pack.stage === 'PRODUCTION';
  const now = pack.steps.find((s) => ['now', 'problem'].includes(s.state));
  const pct = pack.total ? (pack.verified / pack.total) * 100 : 0;
  return (
    <Link href={`/admin/packs/${pack.id}`} className={styles.pack}>
      <span className={styles.packName}>{pack.title}</span>
      <span className={styles.packSide}>
        {working
          ? `${formatNumber(pack.verified)} of ${formatNumber(pack.total)}`
          : [`${formatNumber(pack.total)} sprites`, pack.version, pack.price].filter(Boolean).join(' · ')}
      </span>
      {working && (
        <span className={styles.meter} aria-hidden="true">
          <i style={{ width: `${pct}%` }} />
        </span>
      )}
      {(pack.nextStep || now) && <span className={styles.packNext}>{now && <strong>{now.label}. </strong>}Next: {pack.nextStep || now.detail}</span>}
    </Link>
  );
}

export default async function PacksPage() {
  const [packs, counts, device] = await Promise.all([
    prisma.pack.findMany({ where: { removedAt: null }, omit: { ...HEAVY, steps: false }, orderBy: { title: 'asc' } }),
    countByGroup(),
    getDevice(),
  ]);
  const by = (stage) => packs.filter((p) => p.stage === stage);
  const onHold = device?.onHold || [];
  const section = (title, list) =>
    list.length > 0 && (
      <section className={styles.panel}>
        <h2>{title}</h2>
        {list.map((p) => <PackRow key={p.id} pack={p} />)}
      </section>
    );

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Asset Packs</h1>
          <p className={styles.muted}>Production progress from your Mac</p>
        </div>
        <div className={styles.group}>
          <MacStatus device={device} />
          {packs.length > 0 && <Link href="/admin/packs/new" className="btn btn-primary">New pack</Link>}
        </div>
      </header>

      {packs.length === 0 ? (
        <section className={`${styles.panel} ${styles.pad}`}>
          <h2>No packs yet</h2>
          <p className={styles.note}>Connect the Mac that holds your asset packs. They appear here after the first sync.</p>
          <div>
            <Link href="/admin/packs/connect" className="btn btn-primary">Connect your Mac</Link>
          </div>
        </section>
      ) : (
        <>
          <div className={styles.stats}>
            <Link href="/admin/packs/review" className={styles.stat}>Your review<strong>{counts.review}</strong></Link>
            <Link href="/admin/packs/review" className={styles.stat}>Agent to finish<strong>{counts.finish}</strong></Link>
            <div className={styles.stat}>To generate<strong>{counts.make}</strong></div>
            <div className={styles.stat}>Live packs<strong>{by('LIVE').length}</strong></div>
          </div>
          {section('Being created', by('NEW'))}
          {section('In production', by('PRODUCTION'))}
          {section('Live', by('LIVE'))}
          {section('Other', by('OTHER'))}
          {onHold.length > 0 && (
            <section className={styles.panel}>
              <h2>On hold</h2>
              {onHold.map((h) => (
                <div key={h.name} className={styles.pack} style={{ background: 'none' }}>
                  <span className={styles.packName}>{h.name}</span>
                  <span className={styles.packSide}>{h.sprites} sprites</span>
                  <span className={styles.packNext}>Before release: {h.before}</span>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </div>
  );
}

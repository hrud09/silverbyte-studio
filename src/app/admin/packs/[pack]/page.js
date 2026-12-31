import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import prisma from '@/lib/db';
import { findStoreEntry } from '@/lib/storeDraft';
import { today } from '@/lib/taskRules';
import StoreDraft from '@/components/admin/packs/StoreDraft';
import { GROUPS, assignableArtists, getDevice, niceName } from '@/lib/packs';
import { formatNumber } from '@/lib/utils';
import MacStatus from '@/components/admin/packs/MacStatus';
import SheetBrowser from '@/components/admin/packs/SheetBrowser';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }) {
  return { title: (await params).pack.replaceAll('_', ' ') };
}

export default async function PackPage({ params, searchParams }) {
  const { pack: id } = await params;
  const { tab } = await searchParams;
  const activity = tab === 'activity';
  const [pack, device] = await Promise.all([
    prisma.pack.findFirst({
      where: { id, removedAt: null },
      include: activity
        ? { events: { orderBy: { position: 'asc' } } }
        : {
            sheets: {
              orderBy: { position: 'asc' },
              select: { packId: true, sheetId: true, name: true, group: true, detail: true, count: true },
            },
          },
    }),
    getDevice(),
  ]);
  if (!pack) notFound();
  const [store, artists, ready, busy] = await Promise.all([
    findStoreEntry(pack),
    activity ? [] : assignableArtists(),
    activity ? [] : prisma.packSheet.findMany({ where: { packId: id, prompt: { not: '' }, macGroup: { not: 'done' } }, select: { sheetId: true } }),
    activity ? [] : prisma.packTask.findMany({ where: { packId: id, openKey: { not: null } }, select: { sheetId: true } }),
  ]);
  const taken = new Set(busy.map((t) => t.sheetId));
  const assignable = new Set(ready.map((s) => s.sheetId).filter((s) => !taken.has(s)));
  const events = (source) => (pack.events || []).filter((e) => e.source === source);
  const tabs = [['', 'Sheets'], ['activity', 'Activity']];

  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <Link href="/admin/packs" className={styles.back}><ChevronLeft size={15} /> All packs</Link>
          <h1 className={styles.title}>{pack.title}</h1>
        </div>
        <MacStatus device={device} />
      </header>

      <section className={`${styles.panel} ${styles.pad}`} aria-label="Pack details">
        <span className={styles.meter} aria-hidden="true">
          <i style={{ width: `${pack.total ? (pack.verified / pack.total) * 100 : 0}%` }} />
        </span>
        <dl className={styles.facts}>
          <div><dt>Exported</dt><dd>{formatNumber(pack.verified)} of {formatNumber(pack.total)} sprites</dd></div>
          {pack.version && <div><dt>Version</dt><dd>{pack.version}</dd></div>}
          {pack.price && <div><dt>Price</dt><dd>{pack.price}</dd></div>}
          {pack.itchUrl && <div><dt>Page</dt><dd><a href={pack.itchUrl} target="_blank" rel="noopener noreferrer">Open on itch.io</a></dd></div>}
        </dl>
        {(store || pack.itchUrl) && <StoreDraft packId={pack.id} entry={store} linked={Boolean(store) && store.id === pack.gameAssetId} />}
        {pack.status && <p className={styles.note}>{pack.status}</p>}
        {pack.nextStep && <p className={styles.note}><strong>Next step:</strong> {pack.nextStep}</p>}
      </section>

      <nav className={styles.chips} aria-label="Pack sections">
        {tabs.map(([key, label]) => {
          const on = activity === (key === 'activity');
          return (
            <Link
              key={label}
              href={`/admin/packs/${pack.id}${key ? `?tab=${key}` : ''}`}
              className={`btn btn-sm ${on ? 'btn-primary' : 'btn-secondary'}`}
              aria-current={on ? 'page' : undefined}
            >
              {label}
            </Link>
          );
        })}
      </nav>

      {activity ? (
        <>
          <section className={styles.panel}>
            <h2>Studio actions</h2>
            <ul className={styles.log}>
              {events('studio').map((e) => (
                <li key={e.id}><time>{e.title}</time>{e.text}</li>
              ))}
            </ul>
            {!events('studio').length && <p className={styles.empty}>No Studio actions for this pack.</p>}
          </section>
          <section className={styles.panel}>
            <h2>Pack log</h2>
            <ul className={styles.log}>
              {events('log').map((e) => (
                <li key={e.id}>
                  <details>
                    <summary>{e.title}</summary>
                    <pre className={styles.pre}>{e.text}</pre>
                  </details>
                </li>
              ))}
            </ul>
            {!events('log').length && <p className={styles.empty}>This pack has no dated log entries.</p>}
          </section>
        </>
      ) : (
        <SheetBrowser
          groups={Object.fromEntries(Object.entries(GROUPS).map(([k, { label }]) => [k, { label }]))}
          sheets={pack.sheets.map((s) => ({ ...s, title: niceName(s.name), assignable: assignable.has(s.sheetId) }))}
          artists={artists}
          today={today()}
        />
      )}
    </div>
  );
}

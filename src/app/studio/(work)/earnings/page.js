import Link from 'next/link';
import prisma from '@/lib/db';
import { artistOrLogin } from '@/lib/artistAuth';
import { money, showDay } from '@/lib/taskRules';
import { PrintButton, ReportProblem } from '@/components/studio/EarningsForms';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Earnings' };

const monthName = (m) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export default async function EarningsPage({ searchParams }) {
  const artist = await artistOrLogin();
  const { month } = await searchParams;
  const [waiting, payments] = await Promise.all([
    prisma.packTask.findMany({ where: { artistId: artist.id, status: 'ACCEPTED', paymentId: null, fee: { gt: 0 } }, orderBy: { finishedAt: 'desc' } }),
    prisma.artistPayment.findMany({ where: { artistId: artist.id }, orderBy: { paidOn: 'desc' }, include: { tasks: { select: { id: true, sheetId: true, title: true, fee: true } } } }),
  ]);
  const months = [...new Set(payments.map((p) => p.paidOn.slice(0, 7)))];
  const picked = months.includes(month) ? month : '';
  const shown = payments.filter((p) => p.paidOn.startsWith(picked));
  const sum = (list, key) => list.reduce((total, x) => total + x[key], 0);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <h1 className={styles.title}>{picked ? `Statement for ${monthName(picked)}` : 'Earnings'}</h1>
        {picked && <PrintButton />}
      </header>
      {picked && <p className={styles.note}>{artist.name}, paid by Silver Byte Studio: {money(sum(shown, 'amount'))}</p>}
      {!picked && (
        <>
          <div className={styles.stats}>
            <div className={styles.stat}>Waiting for payment<strong>{money(sum(waiting, 'fee'))}</strong></div>
            <div className={styles.stat}>Paid in total<strong>{money(sum(payments, 'amount'))}</strong></div>
          </div>
          <section className={styles.panel}>
            <h2>Waiting for payment ({waiting.length})</h2>
            {waiting.map((t) => (
              <Link key={t.id} href={`/studio/task/${t.id}`} className={styles.row}>
                <span className={styles.rowId}>{t.sheetId}</span><span className={styles.rowText}>{t.title}</span><span>{money(t.fee)}</span>
              </Link>
            ))}
            {!waiting.length && <p className={styles.empty}>Accepted tasks appear here until they are paid.</p>}
          </section>
        </>
      )}
      {months.length > 0 && (
        <nav className={styles.chips} aria-label="Statements">
          <Link href="/studio/earnings" className={`btn btn-sm ${picked ? 'btn-secondary' : 'btn-primary'}`}>All</Link>
          {months.map((m) => <Link key={m} href={`/studio/earnings?month=${m}`} className={`btn btn-sm ${picked === m ? 'btn-primary' : 'btn-secondary'}`}>{monthName(m)}</Link>)}
        </nav>
      )}
      <section className={styles.panel}>
        <h2>Payments</h2>
        <ul className={styles.log}>
          {shown.map((p) => (
            <li key={p.id}>
              <strong>{money(p.amount)}</strong>, {showDay(p.paidOn)}, by {p.method}{p.reference ? `, reference ${p.reference}` : ''}
              <p className={styles.note}>{p.tasks.map((t) => `${t.sheetId} ${t.title} (${money(t.fee)})`).join(', ')}</p>
              {p.problem ? <p className={styles.note}>You reported: {p.problem}</p> : <ReportProblem paymentId={p.id} />}
            </li>
          ))}
        </ul>
        {!shown.length && <p className={styles.empty}>No payments yet.</p>}
      </section>
    </div>
  );
}

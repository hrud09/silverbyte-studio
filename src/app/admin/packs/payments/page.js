import prisma from '@/lib/db';
import { money, showDay, today } from '@/lib/taskRules';
import PayForm, { ResolveProblem } from '@/components/admin/packs/PayForm';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Freelancer payments' };

export default async function PaymentsPage() {
  const [artists, payments] = await Promise.all([
    prisma.artist.findMany({
      where: { tasks: { some: { status: 'ACCEPTED', paymentId: null, fee: { gt: 0 } } } },
      orderBy: { name: 'asc' },
      include: { tasks: { where: { status: 'ACCEPTED', paymentId: null, fee: { gt: 0 } }, orderBy: { finishedAt: 'asc' }, include: { pack: { select: { title: true } } } } },
    }),
    prisma.artistPayment.findMany({ orderBy: [{ paidOn: 'desc' }, { createdAt: 'desc' }], take: 200, include: { artist: { select: { name: true } }, tasks: { select: { sheetId: true } } } }),
  ]);
  const owed = artists.flatMap((a) => a.tasks).reduce((sum, t) => sum + t.fee, 0);
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Freelancer payments</h1>
          <p className={styles.muted}>{owed ? `${money(owed)} to pay for accepted work` : 'Nothing to pay right now'}</p>
        </div>
      </header>
      {artists.map((a) => (
        <PayForm
          key={`${a.id}${a.tasks.length}`}
          artist={{ id: a.id, name: a.name, payoutMethod: a.payoutMethod, payoutName: a.payoutName }}
          tasks={a.tasks.map((t) => ({ id: t.id, sheetId: t.sheetId, title: t.title, fee: t.fee, pack: t.pack.title }))}
          today={today()}
        />
      ))}
      <section className={styles.panel}>
        <h2>Recorded payments</h2>
        <ul className={styles.log}>
          {payments.map((p) => (
            <li key={p.id}>
              <strong>{p.artist.name}</strong>: {money(p.amount)} by {p.method}{p.reference ? `, reference ${p.reference}` : ''}. {showDay(p.paidOn)}, for {p.tasks.map((t) => t.sheetId).join(', ')}
              {p.problem && <p className={styles.alert} style={{ marginTop: 8 }}>Problem reported: {p.problem} <span><ResolveProblem paymentId={p.id} /></span></p>}
            </li>
          ))}
        </ul>
        {!payments.length && <p className={styles.empty}>No payments recorded yet.</p>}
      </section>
    </div>
  );
}

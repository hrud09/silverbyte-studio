import Link from 'next/link';
import prisma from '@/lib/db';
import { trackRecord } from '@/lib/tasks';
import { money } from '@/lib/taskRules';
import { isEmailConfigured } from '@/lib/email';
import { AgreementForm, InviteForm } from '@/components/admin/packs/ArtistForms';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Freelancers' };

const STATUS = { PENDING: ['Needs approval', 'review'], ACTIVE: ['Active', 'done'], SUSPENDED: ['Suspended', ''] };
const FREE = { AVAILABLE: 'Available', BUSY: 'Busy', AWAY: 'Away' };

export default async function ArtistsPage() {
  const [artists, invites, config] = await Promise.all([
    prisma.artist.findMany({ where: { status: { not: 'REMOVED' } }, include: { tasks: true }, orderBy: { name: 'asc' } }),
    prisma.artistToken.findMany({ where: { kind: 'INVITE', expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' } }),
    prisma.studioConfig.findUnique({ where: { id: 'main' } }),
  ]);
  const order = ['PENDING', 'ACTIVE', 'SUSPENDED'];
  artists.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
  return (
    <div className={styles.page}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Freelancers</h1>
          <p className={styles.muted}>They sign in at /studio and see only their own tasks</p>
        </div>
      </header>
      <div className={styles.columns}>
        <div className={styles.stack}>
          <section className={styles.panel}>
            <h2>People ({artists.length})</h2>
            {artists.map((a) => {
              const t = trackRecord(a.tasks);
              const [label, tone] = STATUS[a.status];
              return (
                <Link key={a.id} href={`/admin/packs/artists/${a.id}`} className={styles.pack}>
                  <span className={styles.packName}>{a.name}</span>
                  <span className={`${styles.tag} ${styles[tone] || ''}`}>{label}</span>
                  <span className={styles.packNext}>
                    {[FREE[a.availability], `${t.open} open`, `${t.accepted} accepted`, t.owed ? `${money(t.owed)} to pay` : ''].filter(Boolean).join(' · ')}
                  </span>
                </Link>
              );
            })}
            {!artists.length && <p className={styles.empty}>No freelancers yet. Invite someone to start.</p>}
          </section>
          <AgreementForm key={config?.agreementVersion || 0} agreement={config?.agreement || ''} version={config?.agreementVersion || 0} />
        </div>
        <div className={styles.stack}>
          <InviteForm invites={invites.map((i) => ({ email: i.email, until: i.expiresAt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Dhaka' }) }))} />
          {!isEmailConfigured() && <p className={styles.note}>Email is not set up, so invites, updates and password resets are not emailed. Set RESEND_API_KEY and EMAIL_FROM in your hosting settings.</p>}
        </div>
      </div>
    </div>
  );
}

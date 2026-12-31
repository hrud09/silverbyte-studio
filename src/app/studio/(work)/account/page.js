import prisma from '@/lib/db';
import { agreementDue, artistOrLogin } from '@/lib/artistAuth';
import { AcceptAgreement, Devices, PasswordForm, ProfileForm } from '@/components/studio/AccountForms';
import When from '@/components/admin/packs/When';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Account' };

function deviceName(agent) {
  const system = [['iPhone', 'iPhone'], ['iPad', 'iPad'], ['Android', 'Android'], ['Mac OS', 'Mac'], ['Windows', 'Windows'], ['Linux', 'Linux']].find(([k]) => agent.includes(k))?.[1] || 'Unknown device';
  const browser = [['Edg/', 'Edge'], ['OPR/', 'Opera'], ['Firefox', 'Firefox'], ['Chrome', 'Chrome'], ['Safari', 'Safari']].find(([k]) => agent.includes(k))?.[1];
  return browser ? `${browser} on ${system}` : system;
}

export default async function AccountPage() {
  const artist = await artistOrLogin();
  const [agreement, sessions, activity] = await Promise.all([
    agreementDue(artist),
    prisma.artistSession.findMany({ where: { artistId: artist.id, expiresAt: { gt: new Date() } }, orderBy: { lastSeenAt: 'desc' } }),
    prisma.studioAudit.findMany({ where: { artistId: artist.id }, orderBy: { createdAt: 'desc' }, take: 15 }),
  ]);
  const fields = ['name', 'phone', 'country', 'timeZone', 'languages', 'skills', 'links', 'availability', 'awayUntil', 'weeklySheets', 'payoutMethod', 'payoutName', 'emailUpdates'];
  return (
    <div className={styles.page}>
      <header>
        <h1 className={styles.title}>Account</h1>
        <p className={styles.muted}>{artist.email}</p>
      </header>
      {agreement && <AcceptAgreement text={agreement.agreement} version={agreement.agreementVersion} />}
      <div className={styles.columns}>
        <ProfileForm profile={Object.fromEntries(fields.map((f) => [f, artist[f]]))} />
        <div className={styles.stack}>
          <PasswordForm />
          <Devices devices={sessions.map((s) => ({ id: s.digest.slice(0, 12), name: deviceName(s.device), here: s.digest === artist.sessionDigest, at: s.lastSeenAt.toISOString() }))} />
          <section className={styles.panel}>
            <h2>Account history</h2>
            <ul className={styles.log}>{activity.map((a) => <li key={a.id}>{a.text} <When at={a.createdAt.toISOString()} /></li>)}</ul>
          </section>
          <a href="/api/studio/export" download className={styles.link}>Download my data</a>
        </div>
      </div>
    </div>
  );
}

import { headers } from 'next/headers';
import { getDevice } from '@/lib/packs';
import { isPackStorageConfigured } from '@/lib/packStorage';
import ConnectMac from '@/components/admin/packs/ConnectMac';
import MacStatus from '@/components/admin/packs/MacStatus';
import styles from '@/components/admin/packs/packs.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Mac connection' };

export default async function ConnectPage() {
  const device = await getDevice();
  const h = await headers();
  const host = h.get('x-forwarded-host') || h.get('host') || '';
  const local = /^(localhost|127\.0\.0\.1)(:|$)/.test(host);
  // The address you are using now, so the Mac is never sent through a redirect.
  const siteUrl = `${local ? 'http' : 'https'}://${host}`;
  return (
    <div className={styles.page} style={{ maxWidth: 720 }}>
      <header className={styles.head}>
        <div>
          <h1 className={styles.title}>Mac connection</h1>
          <p className={styles.muted}>One Mac can be connected at a time</p>
        </div>
        <MacStatus device={device} />
      </header>
      <ConnectMac connected={Boolean(device)} siteUrl={siteUrl} />
      <section className={`${styles.panel} ${styles.pad}`}>
        <h2>Preview storage</h2>
        <p className={styles.note}>
          {isPackStorageConfigured()
            ? 'Set up. Previews are private and open through links that expire after five minutes.'
            : 'Not set up. Progress still syncs, but artwork is not sent. Create a second R2 bucket with public access off, let your R2 key use it, and set R2_PRIVATE_BUCKET to its name.'}
        </p>
      </section>
    </div>
  );
}

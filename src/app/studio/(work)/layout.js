import Link from 'next/link';
import PortalNav from '@/components/studio/PortalNav';
import styles from '@/components/studio/portal.module.css';

// Each page checks the sign-in itself, because layouts are not re-run on every navigation.
export default function WorkLayout({ children }) {
  return (
    <>
      <header className={styles.bar}>
        <Link href="/studio" className={styles.brand}>Silver Byte Studio</Link>
        <PortalNav />
      </header>
      <main className={styles.main}>{children}</main>
    </>
  );
}

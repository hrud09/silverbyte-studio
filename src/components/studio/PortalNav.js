'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import styles from './portal.module.css';

export default function PortalNav() {
  const path = usePathname();
  const on = (href) => (href === '/studio' ? path === href || path.startsWith('/studio/task') : path.startsWith(href));
  return (
    <nav className={styles.nav} aria-label="Studio">
      {[['/studio', 'Tasks'], ['/studio/earnings', 'Earnings'], ['/studio/account', 'Account']].map(([href, label]) => (
        <Link key={href} href={href} aria-current={on(href) ? 'page' : undefined}>{label}</Link>
      ))}
    </nav>
  );
}

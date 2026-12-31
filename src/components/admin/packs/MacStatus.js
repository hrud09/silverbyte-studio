import Link from 'next/link';
import { formatRelativeTime } from '@/lib/utils';
import { macIsOnline } from '@/lib/macOnline';
import styles from './packs.module.css';

export default function MacStatus({ device }) {
  const seen = device?.lastSeenAt;
  const online = macIsOnline(device);
  const label = !device
    ? 'Connect your Mac'
    : !seen
      ? 'Waiting for the first sync'
      : online
        ? `Mac synced ${formatRelativeTime(seen).toLowerCase()}`
        : `Mac offline. Last synced ${formatRelativeTime(seen).toLowerCase()}`;
  return (
    <Link href="/admin/packs/connect" className={styles.mac}>
      <span className={`${styles.dot} ${online ? styles.dotOn : ''}`} aria-hidden="true" />
      {label}
    </Link>
  );
}

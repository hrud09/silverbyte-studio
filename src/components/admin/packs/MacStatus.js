import Link from 'next/link';
import { formatRelativeTime } from '@/lib/utils';
import styles from './packs.module.css';

// Studio checks in at least every 30 minutes while it is running.
const ONLINE_MS = 40 * 60 * 1000;

export default function MacStatus({ device }) {
  const seen = device?.lastSeenAt;
  const online = seen && new Date() - new Date(seen) < ONLINE_MS;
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

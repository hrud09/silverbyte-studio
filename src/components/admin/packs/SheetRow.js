import Link from 'next/link';
import styles from './packs.module.css';

export default function SheetRow({ sheet, sub }) {
  return (
    <Link href={`/admin/packs/${sheet.packId}/${sheet.sheetId}`} className={styles.row}>
      <span className={styles.rowId}>{sheet.sheetId}</span>
      <span className={styles.rowText}>
        {sheet.title}
        <small>{sub}</small>
      </span>
      <span className={`${styles.tag} ${styles[sheet.group] || ''}`}>{sheet.detail}</span>
    </Link>
  );
}

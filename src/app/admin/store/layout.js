import StoreTabs from './StoreTabs';
import styles from './storeLayout.module.css';

export default function StoreLayout({ children }) {
  return (
    <div className={styles.storeArea}>
      <StoreTabs />
      {children}
    </div>
  );
}

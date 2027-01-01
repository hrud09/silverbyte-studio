import styles from './page.module.css';

export default function AssetDetailLoading() {
  return (
    <div className={styles.skeletonShell}>
      <div className={`sk-pulse ${styles.skBreadcrumb}`} />
      <div className={`sk-pulse ${styles.skHero}`} />
      <div className={styles.skGrid}>
        <div className={`sk-pulse ${styles.skMain}`} />
        <div className={`sk-pulse ${styles.skSide}`} />
      </div>
    </div>
  );
}

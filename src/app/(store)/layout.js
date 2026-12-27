import { Suspense } from 'react';
import StoreHeader from '@/components/store/StoreHeader';
import CategoryNav from '@/components/store/CategoryNav';
import { PortfolioFooter } from '@/components/store/PortfolioChrome';
import { getPortfolioChrome } from '@/lib/portfolioChrome';
import { getPopulatedCategories } from '@/lib/storeData';
import { ToastProvider } from '@/components/ui/Toast';
import PwaRegister from '@/components/store/PwaRegister';
import styles from './layout.module.css';

export const revalidate = 60;

export default async function StoreLayout({ children }) {
  const [categories, chrome] = await Promise.all([
    getPopulatedCategories(),
    getPortfolioChrome(),
  ]);

  return (
    <ToastProvider>
      <PwaRegister />
      {/* The portfolio's own stylesheet: shared tokens, sprite primitives and footer. */}
      <link rel="stylesheet" href="/assets/css/style.css" precedence="portfolio" />
      <div className={styles.storeShell}>
        <div className={styles.storeBar}>
          <StoreHeader />
          <Suspense fallback={<div style={{ minHeight: 48 }} />}>
            <CategoryNav categories={categories} />
          </Suspense>
        </div>
        <main className={styles.mainContent}>{children}</main>
        <PortfolioFooter html={chrome.footer} />
      </div>
    </ToastProvider>
  );
}

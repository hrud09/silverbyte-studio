import { Suspense } from 'react';
import { getPortfolioChrome } from '@/lib/portfolioChrome';
import { getPublishedGameAssets } from '@/lib/storeData';
import { PortfolioHeader, PortfolioFooter } from '@/components/store/PortfolioChrome';
import AssetsStoreClient from './AssetsStoreClient';

export const revalidate = 60;

export const metadata = {
  title: 'Assets Store',
  description:
    'Free and premium game development assets by Silverbyte Studio: 2D, 3D, UI, Plugins, AI Agent Skills, and Game Templates.',
  alternates: {
    canonical: 'https://silverbytestudio.com/assets-store',
  },
};

function markAssetsStoreCurrent(headerHtml) {
  if (!headerHtml) return '';
  return headerHtml
    .replace(/\s+aria-current="page"/g, '')
    .replace(
      /<a href="\/assets-store" class="nav-cta nav-cta--assets"/,
      '<a href="/assets-store" class="nav-cta nav-cta--assets" aria-current="page"'
    );
}

export default async function AssetsStorePage() {
  const [assets, chrome] = await Promise.all([
    getPublishedGameAssets(),
    getPortfolioChrome(),
  ]);

  const headerHtml = markAssetsStoreCurrent(chrome.header);

  return (
    <>
      <link rel="stylesheet" href="/assets/css/style.css?v=2.11" precedence="portfolio" />
      <link rel="stylesheet" href="/assets/css/assets-store.css?v=1.2" precedence="assets-store" />
      <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
        <PortfolioHeader html={headerHtml} />
        <main style={{ flex: 1 }}>
          <Suspense fallback={<div className="as-shell"><div className="as-empty"><h2>Loading Assets Store...</h2></div></div>}>
            <AssetsStoreClient initialAssets={assets} />
          </Suspense>
        </main>
        <PortfolioFooter html={chrome.footer} />
      </div>
    </>
  );
}

import { cache } from 'react';
import { unstable_cache } from 'next/cache';
import { renderPortfolioHtml } from '@/lib/portfolio';

/**
 * Shared site chrome for the App Store and Assets Store.
 *
 * Cached via Next.js Data Cache (tags: portfolio, store-apps) + React.cache()
 * so navigations never re-query PostgreSQL or re-parse terms.html.
 */

const TEMPLATE = 'legal.html';

const STORE_FOOTER_LINKS = [
  '<li><a href="/privacy">Store Privacy</a></li>',
  '<li><a href="/store-terms">Store Terms</a></li>',
].join('');

function extract(html, startPattern, endTag) {
  const start = html.search(startPattern);
  if (start === -1) return '';
  const end = html.indexOf(endTag, start);
  if (end === -1) return '';
  return html.slice(start, end + endTag.length);
}

/** Portfolio pages use relative URLs ("linko", "assets/..."); the store lives under other paths. */
function absolutize(fragment) {
  return fragment.replace(/\b(href|src)="(?!https?:|mailto:|tel:|\/|#|data:)([^"]*)"/g, '$1="/$2"');
}

function markStoreAsCurrent(header) {
  return header
    .replace(/\s+aria-current="page"/g, '')
    .replace(/class="nav-trigger is-current"/g, 'class="nav-trigger"')
    .replace(
      /(<a href="\/appstore"[^>]*class="nav-cta nav-cta--store")/,
      '$1 aria-current="page"'
    );
}

function ensureStoreFooterLinks(footer) {
  if (footer.includes('href="/privacy"') && footer.includes('href="/store-terms"')) {
    return footer;
  }
  return footer.replace(
    /(<ul class="footer-links">[\s\S]*?)(\s*<\/ul>)/,
    `$1${STORE_FOOTER_LINKS}$2`
  );
}

const _getCachedPortfolioChrome = unstable_cache(
  async () => {
    const html = await renderPortfolioHtml(TEMPLATE);
    if (!html) return { header: '', footer: '' };

    const header = markStoreAsCurrent(absolutize(extract(html, /<header class="site-header"/, '</header>')));
    const rawFooter = absolutize(extract(html, /<footer class="site-footer"/, '</footer>'))
      .replace(/<span id="current-year">\d+<\/span>/, `<span id="current-year">${new Date().getFullYear()}</span>`);
    const footer = ensureStoreFooterLinks(rawFooter);
    return { header, footer };
  },
  ['portfolio-chrome-v2'],
  { tags: ['portfolio', 'store-apps'], revalidate: 300 }
);

export const getPortfolioChrome = cache(async () => {
  try {
    return await _getCachedPortfolioChrome();
  } catch (err) {
    console.error('Failed to load portfolio chrome for the store:', err);
    return { header: '', footer: '' };
  }
});

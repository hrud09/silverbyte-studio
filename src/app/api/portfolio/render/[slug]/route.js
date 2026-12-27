import { NextResponse } from 'next/server';
import { renderPortfolioHtml, getPortfolioData } from '@/lib/portfolio';

const ALLOWED_SLUGS = new Set([
  'index',
  'play',
  'assets-store',
  'audiox',
  'bariwala',
  'clipr',
  'fallinko',
  'gif-maker',
  'linko',
  'loaney',
  'prompter',
  'realigator',
  'triple-tiles',
  'video-downloader',
]);

// Prerender same-origin pages on hover/pointer-down for near-instant cross-surface navigation
const SPECULATION_RULES_SNIPPET = `<script type="speculationrules">{"prerender":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/admin*"}},{"not":{"href_matches":"/api/*"}},{"not":{"href_matches":"/d/*"}},{"not":{"href_matches":"/s/*"}}]},"eagerness":"moderate"}]}</script>`;

export async function GET(request, { params }) {
  const { slug } = await params;
  const cleanSlug = String(slug || 'index').replace(/\.html$/i, '');

  if (!ALLOWED_SLUGS.has(cleanSlug)) {
    return new NextResponse('Not Found', { status: 404 });
  }

  const data = await getPortfolioData();

  // Product pages only serve while their product exists and is published.
  if (cleanSlug !== 'index' && cleanSlug !== 'play' && cleanSlug !== 'assets-store') {
    const live = (data.products || []).some(
      (p) => p.page === `${cleanSlug}.html` && p.published !== false
    );
    if (!live) return new NextResponse('Not Found', { status: 404 });
  }

  let html = await renderPortfolioHtml(`${cleanSlug}.html`, data);
  if (!html) {
    return new NextResponse('Not Found', { status: 404 });
  }

  if (html.includes('</head>') && !html.includes('speculationrules')) {
    html = html.replace('</head>', `${SPECULATION_RULES_SNIPPET}\n</head>`);
  }

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=86400',
    },
  });
}

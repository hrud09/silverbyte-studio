import { NextResponse } from 'next/server';
import { renderPortfolioHtml, getPortfolioData } from '@/lib/portfolio';

export const dynamic = 'force-dynamic';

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

export async function GET(request, { params }) {
  const { slug } = await params;
  const cleanSlug = String(slug || 'index').replace(/\.html$/i, '');

  if (!ALLOWED_SLUGS.has(cleanSlug)) {
    return new NextResponse('Not Found', { status: 404 });
  }

  // Product pages only serve while their product exists and is published.
  if (cleanSlug !== 'index' && cleanSlug !== 'play' && cleanSlug !== 'assets-store') {
    const data = await getPortfolioData();
    const live = (data.products || []).some(
      (p) => p.page === `${cleanSlug}.html` && p.published !== false
    );
    if (!live) return new NextResponse('Not Found', { status: 404 });
  }

  const html = await renderPortfolioHtml(`${cleanSlug}.html`);
  if (!html) {
    return new NextResponse('Not Found', { status: 404 });
  }

  return new NextResponse(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'public, max-age=0, must-revalidate',
    },
  });
}

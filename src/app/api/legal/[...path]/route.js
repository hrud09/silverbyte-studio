import { NextResponse } from 'next/server';
import {
  getLegalDataWithUploads,
  renderLegalIndex,
  renderLegalDoc,
  renderLegalDeletion,
  findDoc,
  findStoreDoc,
} from '@/lib/legal';
import { sitemapUrls } from '../../../../../public/assets/js/legal-render.js';

export const dynamic = 'force-dynamic';

const html = (body) =>
  new NextResponse(body, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      // Policy URLs are fetched by store review crawlers; keep them fresh but cacheable at the edge.
      'Cache-Control': 'public, max-age=0, s-maxage=300, must-revalidate',
    },
  });

const notFound = () => new NextResponse('Not Found', { status: 404 });

export async function GET(request, { params }) {
  const { path: segments = [] } = await params;
  const parts = segments.map((s) => String(s).replace(/\.html$/i, ''));
  const legal = await getLegalDataWithUploads();

  // /legal
  if (parts.length === 0 || parts[0] === 'index') {
    return html(await renderLegalIndex());
  }

  // /legal/sitemap.xml
  if (parts.length === 1 && (parts[0] === 'sitemap' || parts[0] === 'sitemap.xml')) {
    const urls = sitemapUrls(legal)
      .map((u) => `  <url><loc>${u}</loc></url>`)
      .join('\n');
    return new NextResponse(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      { status: 200, headers: { 'Content-Type': 'application/xml; charset=utf-8' } }
    );
  }

  // /legal/privacy/<slug>
  if (parts[0] === 'privacy' && parts.length === 2) {
    const doc = findDoc(legal, 'privacy', parts[1]);
    if (!doc) return notFound();
    const body = await renderLegalDoc(doc);
    return body ? html(body) : notFound();
  }

  // /legal/data-deletion/<slug>
  if (parts[0] === 'data-deletion' && parts.length === 2) {
    const doc = (legal.docs || []).find((d) => d.slug === parts[1] && d.deletion);
    if (!doc) return notFound();
    const body = await renderLegalDeletion(doc);
    return body ? html(body) : notFound();
  }

  // /legal/store/<name>
  if (parts[0] === 'store' && parts.length === 2) {
    const doc = findStoreDoc(legal, parts[1]);
    if (!doc) return notFound();
    const body = await renderLegalDoc(doc);
    return body ? html(body) : notFound();
  }

  // /legal/terms, /legal/cookies
  if (parts.length === 1) {
    const doc = (legal.docs || []).find(
      (d) => d.slug === parts[0] && d.group !== 'store' && d.kind !== 'privacy'
    );
    if (!doc) return notFound();
    const body = await renderLegalDoc(doc);
    return body ? html(body) : notFound();
  }

  return notFound();
}

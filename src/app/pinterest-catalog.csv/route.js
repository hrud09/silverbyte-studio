import { NextResponse } from 'next/server';
import prisma from '@/lib/db';
import { buildPinterestCatalog, CATALOG_SLUGS } from '@/lib/pinterestCatalog';

/**
 * `GET /pinterest-catalog.csv` — the product feed for the Pinterest business catalog.
 *
 * Public and unauthenticated by design: Pinterest fetches it about once a day with no
 * credentials, and `src/proxy.js` only guards `/admin`.
 *
 * The prices come out of the same `GameAsset` rows that render `/assets-store/<slug>`,
 * so the feed cannot disagree with the landing page — the disagreement Pinterest
 * disapproves products for. See `src/lib/pinterestCatalog.js`.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  let assets = [];
  try {
    assets = await prisma.gameAsset.findMany({
      where: { slug: { in: CATALOG_SLUGS }, status: 'PUBLISHED' },
      select: { slug: true, priceLabel: true, pricing: true },
    });
  } catch (err) {
    console.error('pinterest-catalog: failed to load pack pages', err);
    // A truncated feed would have Pinterest delist every product missing from it.
    // Failing loudly leaves the last good fetch in place instead.
    return new NextResponse('Catalog temporarily unavailable\n', {
      status: 503,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' },
    });
  }

  const { csv, rows, skipped } = buildPinterestCatalog(assets);

  if (skipped.length) {
    console.warn(
      'pinterest-catalog: left out',
      skipped.map((s) => `${s.slug} (${s.reason})`).join('; ')
    );
  }

  return new NextResponse(csv, {
    status: 200,
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'inline; filename="pinterest-catalog.csv"',
      'X-Catalog-Rows': String(rows.length),
      // Pinterest refetches daily; a price fix should reach it well inside that.
      'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600',
    },
  });
}

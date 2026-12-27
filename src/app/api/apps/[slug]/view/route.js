import { recordStorePageView } from '@/lib/telemetry';

export const dynamic = 'force-dynamic';

export async function POST(request, { params }) {
  try {
    const { slug } = await params;
    if (!slug) {
      return Response.json({ ok: false }, { status: 400 });
    }

    let source = 'store_detail';
    try {
      const url = new URL(request.url);
      if (url.searchParams.get('source')) {
        source = url.searchParams.get('source').slice(0, 32);
      }
    } catch {
      // ignore URL parse error
    }

    const result = await recordStorePageView({
      headers: request.headers,
      slug,
      source,
    });

    return Response.json({ ok: true, recorded: result.recorded });
  } catch {
    return Response.json({ ok: false }, { status: 200 });
  }
}

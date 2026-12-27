import prisma from '@/lib/db';

export async function POST(request, { params }) {
  try {
    const { slug } = await params;
    if (!slug) {
      return Response.json({ ok: false }, { status: 400 });
    }
    await prisma.app.updateMany({
      where: { slug, status: 'PUBLISHED' },
      data: { pageViews: { increment: 1 } },
    });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 200 });
  }
}

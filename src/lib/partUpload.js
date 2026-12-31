import { apiError } from '@/lib/utils';
import { deletePrivate, putPrivate, readPrivate } from '@/lib/packStorage';
import { MAX_PNG } from '@/lib/png';

/** The host accepts about 4.5 MB per request, so the browser sends a file in parts of this size. Keep in step with sendParts.js. */
const PART = 3_000_000;

/** Take one part of a file. Gives { data } once the last part is in, { waiting } before that, or { refused } with the answer to send. */
export async function receivePart(request, folder) {
  const query = request.nextUrl.searchParams;
  const upload = query.get('upload') || '';
  const part = Number(query.get('part'));
  const parts = Number(query.get('parts'));
  if (!/^[0-9a-f-]{36}$/.test(upload) || !Number.isInteger(parts) || parts < 1 || parts > Math.ceil(MAX_PNG / PART) || !Number.isInteger(part) || part < 0 || part >= parts) {
    return { refused: apiError('Invalid upload', 400) };
  }
  if (Number(request.headers.get('content-length')) > PART) return { refused: apiError('Invalid upload', 413) };
  const body = Buffer.from(await request.arrayBuffer());
  if (!body.length || body.length > PART) return { refused: apiError('Invalid upload', 413) };
  const partKey = (n) => `${folder}/parts/${upload}/${n}`;
  if (part < parts - 1) {
    await putPrivate(partKey(part), body);
    return { waiting: true };
  }
  const earlier = [...Array(parts - 1).keys()].map(partKey);
  const data = Buffer.concat([...(await Promise.all(earlier.map(readPrivate))), body]);
  await Promise.all(earlier.map((key) => deletePrivate(key).catch(() => {})));
  return { data };
}

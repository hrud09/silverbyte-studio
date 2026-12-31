import { crc32 } from 'node:zlib';
import { StudioError } from '@/lib/studioError';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const MAX_PNG = 20_000_000;

/** Confirm a complete, unanimated PNG by walking its chunks. The Mac decodes the pixels before importing. */
export function checkPng(data) {
  const bad = new StudioError('This is not a complete PNG file. Download it again and retry');
  if (data.length > MAX_PNG) throw new StudioError('Use a PNG under 20 MB');
  if (data.length < 57 || !data.subarray(0, 8).equals(SIGNATURE)) throw bad;
  let at = 8;
  let ended = false;
  while (at < data.length) {
    if (ended || at + 12 > data.length) throw bad;
    const size = data.readUInt32BE(at);
    const end = at + 12 + size;
    if (end > data.length || crc32(data.subarray(at + 4, end - 4)) !== data.readUInt32BE(end - 4)) throw bad;
    const type = data.toString('latin1', at + 4, at + 8);
    if (at === 8 && type !== 'IHDR') throw bad;
    if (type === 'acTL') throw new StudioError('Use a still image, not an animated PNG');
    ended = type === 'IEND';
    at = end;
  }
  if (!ended) throw bad;
  const width = data.readUInt32BE(16);
  const height = data.readUInt32BE(20);
  const alpha = [4, 6].includes(data[25]);
  if (width * height > 20_000_000) throw new StudioError('Use an image under 20 megapixels');
  if (width < 512 || height < 512) throw new StudioError('This image is too small. Send the full-size download');
  return { width, height, check: `${width} × ${height}, ${alpha ? 'can be transparent' : 'no transparency, check the background'}` };
}

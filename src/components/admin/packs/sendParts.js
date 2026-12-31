const PART = 3_000_000; // keep in step with src/lib/partUpload.js

/** Send a file in parts. The host refuses larger requests. */
export async function sendParts(url, file, onProgress) {
  if (file.size > 20_000_000) throw new Error('Use an image under 20 MB');
  const parts = Math.ceil(file.size / PART);
  const upload = crypto.randomUUID();
  let data = null;
  for (let part = 0; part < parts; part += 1) {
    onProgress?.(Math.round((part / parts) * 100));
    const res = await fetch(`${url}&upload=${upload}&part=${part}&parts=${parts}`, { method: 'POST', body: file.slice(part * PART, (part + 1) * PART) });
    const json = await res.json().catch(() => null);
    if (!json?.success) throw new Error(json?.error || 'The upload failed. Try again');
    data = json.data;
  }
  return data;
}

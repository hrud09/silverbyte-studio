/**
 * Resilient client-side upload handler with real-time progress, chunked multipart
 * transfers, automatic exponential-backoff retries, self-healing R2 CORS recovery,
 * and automatic server-proxy fallback.
 *
 * Modes returned by `/api/upload/presign`:
 *   'multipart'          — Parallel presigned S3/R2 multipart upload (10 MiB chunks, >= 16 MiB files)
 *   'direct'             — Presigned single-part PUT straight to Cloudflare R2 (< 16 MiB files)
 *   'r2-proxy-multipart' — Chunked 5 MiB multipart upload proxied through our own server
 *   'stream'             — Same-origin streaming POST (GitHub Releases or small-file R2 fallback)
 *
 * Every data transfer uses XMLHttpRequest rather than fetch so byte-level upload progress
 * is reported smoothly across single-part and parallel multipart uploads.
 */

const MAX_ATTEMPTS = 4;
const BASE_RETRY_DELAY_MS = 700;
const MULTIPART_CONCURRENCY = 3;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function inferContentType(file) {
  if (file?.type) return file.type;
  const lower = String(file?.name || '').toLowerCase();
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  if (lower.endsWith('.aab')) return 'application/x-authorware-bin';
  if (lower.endsWith('.ipa')) return 'application/octet-stream';
  if (lower.endsWith('.zip')) return 'application/zip';
  if (lower.endsWith('.tar.gz') || lower.endsWith('.tgz')) return 'application/gzip';
  if (lower.endsWith('.dmg')) return 'application/x-apple-diskimage';
  if (lower.endsWith('.exe') || lower.endsWith('.msi')) return 'application/vnd.microsoft.portable-executable';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  return 'application/octet-stream';
}

/**
 * Wait briefly if the browser reports `navigator.onLine === false` so a transient Wi-Fi
 * blip doesn't burn all retry attempts immediately.
 */
async function waitForOnline(maxWaitMs = 10000) {
  if (typeof navigator === 'undefined' || navigator.onLine !== false) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.removeEventListener('online', onOnline);
      resolve();
    }, maxWaitMs);
    function onOnline() {
      clearTimeout(timer);
      window.removeEventListener('online', onOnline);
      resolve();
    }
    window.addEventListener('online', onOnline);
  });
}

/**
 * Fire a single XHR upload attempt. Never rejects on network errors — resolves with
 * `{ xhr, networkError, timedOut, aborted }` so callers can inspect `xhr.status === 0`
 * (CORS block / connection reset) and decide whether to retry or switch modes.
 */
function xhrSendOnce({ method, url, body, headers = {}, signal, onBytesLoaded }) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Upload was aborted'));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);

    for (const [name, value] of Object.entries(headers)) {
      if (value !== undefined && value !== null) {
        xhr.setRequestHeader(name, value);
      }
    }

    if (xhr.upload && onBytesLoaded) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) {
          onBytesLoaded(e.loaded, e.total);
        }
      };
    }

    const onAbortSignal = () => {
      try {
        xhr.abort();
      } catch {
        // ignore
      }
    };
    if (signal) {
      signal.addEventListener('abort', onAbortSignal, { once: true });
    }

    const cleanup = () => {
      if (signal) signal.removeEventListener('abort', onAbortSignal);
    };

    xhr.onload = () => {
      cleanup();
      resolve({ xhr, networkError: false, timedOut: false });
    };
    xhr.onerror = () => {
      cleanup();
      resolve({ xhr, networkError: true, timedOut: false });
    };
    xhr.ontimeout = () => {
      cleanup();
      resolve({ xhr, networkError: true, timedOut: true });
    };
    xhr.onabort = () => {
      cleanup();
      reject(new Error('Upload was aborted'));
    };

    xhr.send(body);
  });
}

/** Is an HTTP status transient enough to retry automatically? */
function isRetryableStatus(status) {
  return status === 0 || status === 408 || status === 425 || status === 429 || status >= 500;
}

/** Extract an `<Message>...</Message>` or `<Code>...</Code>` from S3/R2 XML error payloads. */
function parseXmlError(text) {
  if (!text || typeof text !== 'string' || !text.includes('<Error>')) return null;
  const code = text.match(/<Code>([^<]+)<\/Code>/)?.[1];
  const msg = text.match(/<Message>([^<]+)<\/Message>/)?.[1];
  if (code && msg) return `${code}: ${msg}`;
  return msg || code || null;
}

/** Pull the clearest available error message out of a failed XHR. */
function describeFailure(xhr, { isDirectR2 = false } = {}) {
  if (xhr.status === 0) {
    return isDirectR2
      ? 'Direct connection to Cloudflare R2 was blocked (CORS policy or firewall/extension).'
      : 'Network connection was interrupted during upload. Check your internet connection and try again.';
  }

  let parsed = null;
  try {
    parsed = JSON.parse(xhr.responseText);
  } catch {
    // Non-JSON response (R2 XML or proxy HTML error page)
  }
  if (parsed?.error) return parsed.error;

  const xmlMsg = parseXmlError(xhr.responseText);
  if (xmlMsg) return `Cloud storage error (${xhr.status}): ${xmlMsg}`;

  if (xhr.status === 413) return 'File exceeds the server upload size limit.';
  if (xhr.status === 502 || xhr.status === 504) return 'Server timed out while processing the upload.';
  return `Upload failed (${xhr.status}): ${xhr.statusText || 'Unknown error'}`;
}

/**
 * Request an upload plan from `/api/upload/presign` with automatic retry on transient 5xx/network hiccups.
 */
async function fetchPresignPlan(payload, signal) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await waitForOnline(5000);
      const res = await fetch('/api/upload/presign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });

      let json = null;
      try {
        json = await res.json();
      } catch {
        // non-JSON response
      }

      if (!res.ok || !json?.success) {
        const msg = json?.error || `Could not initialize cloud upload (${res.status})`;
        if (attempt < 3 && isRetryableStatus(res.status)) {
          lastErr = new Error(msg);
          await sleep(BASE_RETRY_DELAY_MS * attempt);
          continue;
        }
        throw new Error(msg);
      }

      return json.data;
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('Upload was aborted');
      lastErr = err;
      if (attempt < 3) {
        await sleep(BASE_RETRY_DELAY_MS * attempt);
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr || new Error('Could not initialize cloud upload');
}

/**
 * Call `/api/upload/multipart` for Complete / Abort / SignPart operations, with retry.
 */
async function callMultipartControl(payload, signal, { retries = 3 } = {}) {
  let lastErr = null;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await waitForOnline(5000);
      const res = await fetch('/api/upload/multipart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal,
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) {
        const msg = json?.error || `Multipart ${payload.action} failed (${res.status})`;
        if (attempt < retries && isRetryableStatus(res.status)) {
          lastErr = new Error(msg);
          await sleep(BASE_RETRY_DELAY_MS * attempt);
          continue;
        }
        throw new Error(msg);
      }
      return json.data;
    } catch (err) {
      if (err?.name === 'AbortError') throw new Error('Upload was aborted');
      lastErr = err;
      if (attempt < retries) {
        await sleep(BASE_RETRY_DELAY_MS * attempt);
        continue;
      }
      throw lastErr;
    }
  }
  throw lastErr;
}

/**
 * Execute a direct single-part PUT to R2 with retries.
 * Throws an error tagged with `isCorsOrDirectBlock = true` if status === 0 so the caller
 * can trigger CORS auto-repair and/or server-proxy fallback.
 */
async function executeDirectPut({ plan, file, contentType, onProgress, signal }) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await waitForOnline();
    const { xhr, networkError } = await xhrSendOnce({
      method: 'PUT',
      url: plan.uploadUrl,
      body: file,
      headers: plan.headers || { 'Content-Type': contentType },
      signal,
      onBytesLoaded: (loaded, total) => {
        if (onProgress && total > 0) {
          onProgress(Math.min(99, Math.round((loaded / total) * 100)));
        }
      },
    });

    if (!networkError && xhr.status >= 200 && xhr.status < 300) {
      if (onProgress) onProgress(100);
      return { url: plan.url, key: plan.key, fileName: file.name, size: file.size };
    }

    // If status === 0 on the very first bytes (loaded === 0), it is almost certainly a
    // CORS preflight block or firewall/ad-blocker blocking *.r2.cloudflarestorage.com.
    // Don't waste 4 attempts against an unconfigured CORS bucket before healing/falling back.
    if (xhr.status === 0 && attempt >= 2) {
      const err = new Error(describeFailure(xhr, { isDirectR2: true }));
      err.isDirectR2Block = true;
      throw err;
    }

    if (attempt < MAX_ATTEMPTS && isRetryableStatus(xhr.status)) {
      await sleep(BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1));
      continue;
    }

    const err = new Error(describeFailure(xhr, { isDirectR2: true }));
    if (xhr.status === 0) err.isDirectR2Block = true;
    throw err;
  }
}

/**
 * Execute a parallel presigned multipart upload directly from the browser to R2.
 * Each 10 MiB part retries independently up to MAX_ATTEMPTS times (re-signing the part URL
 * if needed), and aborts the R2 multipart session cleanly on unrecoverable failure.
 */
async function executeDirectMultipart({ plan, file, onProgress, signal }) {
  const { key, uploadId, partSize, url } = plan;
  const totalBytes = file.size;
  const totalParts = Math.max(1, Math.ceil(totalBytes / partSize));
  const partUrlMap = new Map((plan.partUrls || []).map((p) => [Number(p.partNumber), p.uploadUrl]));

  // Track smoothed byte progress across concurrent workers; never let progress jump backwards.
  const loadedByPart = new Array(totalParts).fill(0);
  let maxReportedPct = 0;

  const reportProgress = () => {
    if (!onProgress || totalBytes <= 0) return;
    const sumLoaded = loadedByPart.reduce((acc, n) => acc + n, 0);
    const pct = Math.min(99, Math.round((sumLoaded / totalBytes) * 100));
    if (pct > maxReportedPct) {
      maxReportedPct = pct;
      onProgress(pct);
    }
  };

  const completedParts = new Array(totalParts);
  let nextIndex = 0;
  let fatalError = null;

  const uploadSinglePart = async (partIndex) => {
    const partNumber = partIndex + 1;
    const start = partIndex * partSize;
    const end = Math.min(totalBytes, start + partSize);
    const chunk = file.slice(start, end);

    let partUrl = partUrlMap.get(partNumber);

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (fatalError) throw fatalError;
      await waitForOnline();

      if (!partUrl) {
        const signed = await callMultipartControl(
          { action: 'signPart', key, uploadId, partNumber },
          signal
        );
        partUrl = signed.uploadUrl;
      }

      loadedByPart[partIndex] = 0;

      const { xhr, networkError } = await xhrSendOnce({
        method: 'PUT',
        url: partUrl,
        body: chunk,
        signal,
        onBytesLoaded: (loaded) => {
          loadedByPart[partIndex] = loaded;
          reportProgress();
        },
      });

      if (!networkError && xhr.status >= 200 && xhr.status < 300) {
        const etag = xhr.getResponseHeader('ETag') || xhr.getResponseHeader('etag');
        if (!etag) {
          // Browser hid ETag response header because ExposeHeaders: ['ETag'] is missing in R2 CORS!
          const corsErr = new Error(
            'Cloudflare R2 bucket CORS policy did not expose the ETag header needed for large uploads.'
          );
          corsErr.isDirectR2Block = true;
          throw corsErr;
        }
        loadedByPart[partIndex] = chunk.size;
        reportProgress();
        completedParts[partIndex] = { partNumber, etag };
        return;
      }

      loadedByPart[partIndex] = 0;

      // Fast-detect CORS / firewall block on part 1 before burning retries across all workers
      if (xhr.status === 0 && partNumber === 1 && maxReportedPct === 0 && attempt >= 2) {
        const err = new Error(describeFailure(xhr, { isDirectR2: true }));
        err.isDirectR2Block = true;
        throw err;
      }

      // If presigned URL expired (403), refresh it on retry
      if (xhr.status === 403 && attempt < MAX_ATTEMPTS) {
        partUrl = null;
        await sleep(BASE_RETRY_DELAY_MS * attempt);
        continue;
      }

      if (attempt < MAX_ATTEMPTS && isRetryableStatus(xhr.status)) {
        await sleep(BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1));
        continue;
      }

      const err = new Error(describeFailure(xhr, { isDirectR2: true }));
      if (xhr.status === 0 && maxReportedPct === 0) err.isDirectR2Block = true;
      throw err;
    }
  };

  const worker = async () => {
    while (!fatalError) {
      const idx = nextIndex++;
      if (idx >= totalParts) return;
      try {
        await uploadSinglePart(idx);
      } catch (err) {
        if (!fatalError) fatalError = err;
        throw err;
      }
    }
  };

  try {
    const workerCount = Math.min(MULTIPART_CONCURRENCY, totalParts);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));

    await callMultipartControl(
      {
        action: 'complete',
        key,
        uploadId,
        parts: completedParts,
      },
      signal
    );

    if (onProgress) onProgress(100);
    return { url, key, fileName: file.name, size: file.size };
  } catch (err) {
    // Best-effort cleanup of orphaned multipart chunks on R2
    callMultipartControl({ action: 'abort', key, uploadId }, undefined, { retries: 1 }).catch(() => {});
    throw err;
  }
}

/**
 * Execute a server-proxied chunked multipart upload (`r2-proxy-multipart`).
 * Every chunk travels to our own origin (`/api/upload/multipart/part`), completely
 * bypassing browser CORS restrictions and `*.r2.cloudflarestorage.com` network blocks.
 */
async function executeProxyMultipart({ plan, file, onProgress, signal }) {
  const { key, uploadId, partSize, url } = plan;
  const totalBytes = file.size;
  const totalParts = Math.max(1, Math.ceil(totalBytes / partSize));
  const loadedByPart = new Array(totalParts).fill(0);
  let maxReportedPct = 0;

  const reportProgress = () => {
    if (!onProgress || totalBytes <= 0) return;
    const sumLoaded = loadedByPart.reduce((acc, n) => acc + n, 0);
    const pct = Math.min(99, Math.round((sumLoaded / totalBytes) * 100));
    if (pct > maxReportedPct) {
      maxReportedPct = pct;
      onProgress(pct);
    }
  };

  const completedParts = new Array(totalParts);
  let nextIndex = 0;
  let fatalError = null;

  const uploadProxyPart = async (partIndex) => {
    const partNumber = partIndex + 1;
    const start = partIndex * partSize;
    const end = Math.min(totalBytes, start + partSize);
    const chunk = file.slice(start, end);
    const query = new URLSearchParams({
      key,
      uploadId,
      partNumber: String(partNumber),
    });
    const endpoint = `/api/upload/multipart/part?${query}`;

    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      if (fatalError) throw fatalError;
      await waitForOnline();
      loadedByPart[partIndex] = 0;

      const { xhr, networkError } = await xhrSendOnce({
        method: 'PUT',
        url: endpoint,
        body: chunk,
        headers: { 'Content-Type': 'application/octet-stream' },
        signal,
        onBytesLoaded: (loaded) => {
          loadedByPart[partIndex] = loaded;
          reportProgress();
        },
      });

      if (!networkError && xhr.status >= 200 && xhr.status < 300) {
        let parsed = null;
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          // invalid JSON
        }
        if (parsed?.success && parsed.data?.etag) {
          loadedByPart[partIndex] = chunk.size;
          reportProgress();
          completedParts[partIndex] = { partNumber, etag: parsed.data.etag };
          return;
        }
      }

      loadedByPart[partIndex] = 0;

      // 413 on proxy fallback means the serverless host caps bodies below S3's 5 MiB minimum part size
      // (e.g. Vercel's 4.5 MB cap) AND direct R2 CORS was blocked. Give an actionable fix!
      if (xhr.status === 413) {
        throw new Error(
          'Direct upload to Cloudflare R2 was blocked by CORS, and this serverless host caps proxied chunks below 5 MB. Run `npm run r2:cors` or open Admin → Settings → File Storage → Sync R2 CORS Policy.'
        );
      }

      if (attempt < MAX_ATTEMPTS && isRetryableStatus(xhr.status)) {
        await sleep(BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1));
        continue;
      }

      throw new Error(describeFailure(xhr));
    }
  };

  try {
    // Lower concurrency (2) for server-proxied chunks to keep server memory flat
    const workerCount = Math.min(2, totalParts);
    await Promise.all(
      Array.from({ length: workerCount }, async () => {
        while (!fatalError) {
          const idx = nextIndex++;
          if (idx >= totalParts) return;
          try {
            await uploadProxyPart(idx);
          } catch (err) {
            if (!fatalError) fatalError = err;
            throw err;
          }
        }
      })
    );

    await callMultipartControl(
      {
        action: 'complete',
        key,
        uploadId,
        parts: completedParts,
      },
      signal
    );

    if (onProgress) onProgress(100);
    return { url, key, fileName: file.name, size: file.size };
  } catch (err) {
    callMultipartControl({ action: 'abort', key, uploadId }, undefined, { retries: 1 }).catch(() => {});
    throw err;
  }
}

/**
 * Execute a same-origin streaming POST (`/api/upload/stream`) with retries.
 */
async function executeStreamPost({ plan, file, contentType, onProgress, signal }) {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    await waitForOnline();
    const { xhr, networkError } = await xhrSendOnce({
      method: 'POST',
      url: plan.streamUrl,
      body: file,
      headers: { 'Content-Type': contentType },
      signal,
      onBytesLoaded: (loaded, total) => {
        if (onProgress && total > 0) {
          onProgress(Math.min(99, Math.round((loaded / total) * 100)));
        }
      },
    });

    if (!networkError && xhr.status >= 200 && xhr.status < 300) {
      let parsed = null;
      try {
        parsed = JSON.parse(xhr.responseText);
      } catch {
        throw new Error('Invalid response from upload server');
      }
      if (!parsed?.success) {
        throw new Error(parsed?.error || 'Upload failed');
      }
      if (onProgress) onProgress(100);
      return {
        url: parsed.data.url,
        key: parsed.data.key,
        fileName: parsed.data.fileName || file.name,
        size: parsed.data.size || file.size,
      };
    }

    if (attempt < MAX_ATTEMPTS && isRetryableStatus(xhr.status)) {
      await sleep(BASE_RETRY_DELAY_MS * Math.pow(2, attempt - 1));
      continue;
    }

    throw new Error(describeFailure(xhr));
  }
}

/**
 * Dispatch whichever upload plan `/api/upload/presign` returned.
 */
async function runPlan({ plan, file, contentType, onProgress, signal }) {
  if (plan?.mode === 'multipart' && plan.uploadId) {
    return executeDirectMultipart({ plan, file, onProgress, signal });
  }
  if (plan?.mode === 'direct' && plan.uploadUrl) {
    return executeDirectPut({ plan, file, contentType, onProgress, signal });
  }
  if (plan?.mode === 'r2-proxy-multipart' && plan.uploadId) {
    return executeProxyMultipart({ plan, file, onProgress, signal });
  }
  if (plan?.mode === 'stream' && plan.streamUrl) {
    return executeStreamPost({ plan, file, contentType, onProgress, signal });
  }
  throw new Error(
    'Cloud storage is not configured. Configure Cloudflare R2 or GitHub Releases to upload files.'
  );
}

/**
 * Upload a File to cloud storage with automatic chunking, retries, CORS self-healing,
 * and server-proxy fallback.
 *
 * @param {Object} options
 * @param {File} options.file - The File object to upload
 * @param {string} [options.folder='uploads'] - Target category ('builds', 'icon', 'feature', 'screenshot', etc.)
 * @param {string} [options.baseName] - Human-readable stem for the stored file, e.g. 'wpaper-v1.3.0'
 * @param {Function} [options.onProgress] - Callback receiving percent (0-100)
 * @param {AbortSignal} [options.signal] - Optional AbortSignal to cancel an in-flight upload
 * @returns {Promise<{ url: string, key?: string, fileName: string, size: number }>}
 */
export async function uploadFileWithProgress({
  file,
  folder = 'uploads',
  baseName,
  onProgress,
  signal,
}) {
  if (!file) throw new Error('No file selected for upload');

  const contentType = inferContentType(file);
  const baseRequest = {
    fileName: file.name,
    folder,
    contentType,
    fileSize: file.size,
    baseName,
  };

  const plan = await fetchPresignPlan(baseRequest, signal);

  try {
    return await runPlan({ plan, file, contentType, onProgress, signal });
  } catch (primaryErr) {
    if (signal?.aborted) throw primaryErr;

    // If direct browser-to-R2 upload was blocked (CORS preflight failure, missing ETag
    // exposure, ad-blocker, or corporate firewall), self-heal automatically:
    //   1. Force-sync R2 bucket CORS on the server and retry direct once if CORS succeeded.
    //   2. If direct is still blocked (or R2 token lacks PutBucketCors permission), fall back
    //      transparently to same-origin server-proxied upload (`preferProxy: true`).
    if (primaryErr?.isDirectR2Block) {
      try {
        const healedPlan = await fetchPresignPlan(
          { ...baseRequest, forceCorsSync: true },
          signal
        );
        if (healedPlan?.corsOk) {
          if (onProgress) onProgress(0);
          return await runPlan({ plan: healedPlan, file, contentType, onProgress, signal });
        }
      } catch {
        // Proceed straight to same-origin server-proxy fallback
      }

      if (onProgress) onProgress(0);
      const proxyPlan = await fetchPresignPlan(
        { ...baseRequest, preferProxy: true },
        signal
      );
      return await runPlan({ plan: proxyPlan, file, contentType, onProgress, signal });
    }

    throw primaryErr;
  }
}

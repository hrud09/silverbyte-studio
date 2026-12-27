/**
 * Cloudflare R2 storage backend (S3-compatible API).
 *
 * Why R2 alongside GitHub Releases: R2 can hand the browser presigned single-part or
 * multipart upload URLs, so build files go straight from the admin's browser into the
 * bucket without passing through this server. When direct browser-to-R2 access is
 * blocked (strict firewall/ad-blocker/unapplied CORS), our chunked server-proxy
 * multipart fallback still uploads 500 MB+ builds cleanly under serverless body limits.
 *
 * Objects are read back over the bucket's public URL (R2_PUBLIC_URL: a custom domain
 * such as https://files.silverbytestudio.com, or the bucket's r2.dev address). R2 does
 * not bill egress, so downloads redirect there exactly as they did to GitHub's CDN.
 *
 * Layout: the storage key is the object key, e.g. "builds/red-notes-v1-2.apk".
 */

import {
  S3Client,
  HeadObjectCommand,
  PutObjectCommand,
  DeleteObjectCommand,
  ListObjectsV2Command,
  HeadBucketCommand,
  GetBucketCorsCommand,
  PutBucketCorsCommand,
  CreateMultipartUploadCommand,
  UploadPartCommand,
  CompleteMultipartUploadCommand,
  AbortMultipartUploadCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { baseUrlsFromEnv, baseUrlsFromRequest } from './publicUrl.js';

const ACCOUNT_ID = (process.env.R2_ACCOUNT_ID || '').trim();
const ACCESS_KEY_ID = (process.env.R2_ACCESS_KEY_ID || '').trim();
const SECRET_ACCESS_KEY = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
const BUCKET = (process.env.R2_BUCKET || '').trim();
const PUBLIC_URL = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '');

/** How long a presigned upload URL stays valid. Long enough for a big APK on a slow link. */
const UPLOAD_URL_TTL_SECONDS = 2 * 60 * 60;

/**
 * R2 / S3 multipart rules:
 * - Every non-final part must be at least 5 MiB (5,242,880 bytes).
 * - Maximum 10,000 parts per upload.
 *
 * Files above DIRECT_MULTIPART_THRESHOLD_BYTES use parallel presigned multipart uploads
 * so transient TCP resets only retry one chunk instead of restarting a 150-500 MB build.
 * Proxy fallback chunks use 5 MiB only when the hosting platform doesn't cap request bodies
 * below 5 MiB (e.g. Render / self-hosted Node); on Vercel (~4.5 MB cap) direct R2 with
 * auto-healed CORS handles large files.
 */
export const R2_MIN_MULTIPART_BYTES = 5 * 1024 * 1024; // 5 MiB (strict S3/R2 minimum part size)
export const DIRECT_MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024; // 16 MiB
export const DIRECT_MULTIPART_PART_BYTES = 10 * 1024 * 1024; // 10 MiB per direct chunk
export const PROXY_MULTIPART_PART_BYTES = 5 * 1024 * 1024; // 5 MiB per server-proxied chunk

/** Required headers & methods for browser direct PUT / multipart UploadPart against R2. */
const REQUIRED_CORS_METHODS = ['PUT', 'GET', 'HEAD'];
const REQUIRED_CORS_HEADERS = ['Content-Type', 'Content-Disposition', 'Cache-Control'];
const REQUIRED_EXPOSE_HEADERS = ['ETag'];

/** In-memory cache of origins verified against R2 CORS in this server process. */
const verifiedCorsOrigins = new Set();

export function isR2StorageConfigured() {
  return Boolean(ACCOUNT_ID && ACCESS_KEY_ID && SECRET_ACCESS_KEY && BUCKET && PUBLIC_URL);
}

let client = null;
function getClient() {
  if (!client) {
    client = new S3Client({
      region: 'auto',
      endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: { accessKeyId: ACCESS_KEY_ID, secretAccessKey: SECRET_ACCESS_KEY },
      forcePathStyle: true,
      // Newer SDKs add CRC32 checksum params to every PutObject / UploadPart, which would be
      // baked into presigned URLs and then fail against a browser upload that never sends them.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return client;
}

/** The public address an object is served from. */
export function publicUrlFor(key) {
  return `${PUBLIC_URL}/${key.split('/').map(encodeURIComponent).join('/')}`;
}

/**
 * Normalize an origin URL (scheme + host + optional port, lowercase, no trailing slash).
 */
export function normalizeOrigin(raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  if (value === '*') return '*';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Gather every valid site origin from the active request, environment variables, and
 * common development ports so CORS rules cover production, www, preview URLs, and localhost.
 */
export function collectAllowedCorsOrigins(requestOrOrigin) {
  const origins = new Set(['http://localhost:3000', 'http://127.0.0.1:3000']);

  const add = (candidate) => {
    const norm = normalizeOrigin(candidate);
    if (!norm || norm === '*') return;
    origins.add(norm);
    try {
      const u = new URL(norm);
      if (u.protocol === 'https:' && !u.port && u.hostname.includes('.') && !u.hostname.endsWith('.vercel.app') && !u.hostname.endsWith('.onrender.com')) {
        if (u.hostname.startsWith('www.')) {
          origins.add(`https://${u.hostname.slice(4)}`);
        } else if (u.hostname.split('.').length === 2) {
          origins.add(`https://www.${u.hostname}`);
        }
      }
    } catch {
      // ignore malformed URL
    }
  };

  if (typeof requestOrOrigin === 'string') {
    add(requestOrOrigin);
  } else if (requestOrOrigin) {
    const getHeader =
      typeof requestOrOrigin.headers?.get === 'function'
        ? (h) => requestOrOrigin.headers.get(h)
        : typeof requestOrOrigin.get === 'function'
        ? (h) => requestOrOrigin.get(h)
        : () => null;

    add(getHeader('origin'));
    const referer = getHeader('referer');
    if (referer) add(referer);

    for (const candidate of baseUrlsFromRequest(requestOrOrigin)) {
      add(candidate.url);
    }
  }

  for (const candidate of baseUrlsFromEnv()) {
    add(candidate.url);
  }

  add('https://silverbytestudio.com');
  add('https://www.silverbytestudio.com');

  return [...origins];
}

/**
 * Check whether an existing R2 CORSRules array permits direct PUT & UploadPart (with ETag
 * exposure and Cache-Control / Content-Disposition / Content-Type headers) from `origin`.
 */
export function corsRulesAllowOrigin(rules, origin) {
  if (!Array.isArray(rules) || rules.length === 0) return false;
  const targetOrigin = normalizeOrigin(origin);

  return rules.some((rule) => {
    const allowedOrigins = (rule.AllowedOrigins || []).map((o) => (o === '*' ? '*' : normalizeOrigin(o))).filter(Boolean);
    const originOk =
      allowedOrigins.includes('*') || (targetOrigin ? allowedOrigins.includes(targetOrigin) : allowedOrigins.length > 0);
    if (!originOk) return false;

    const methods = new Set((rule.AllowedMethods || []).map((m) => String(m).toUpperCase()));
    const methodsOk = REQUIRED_CORS_METHODS.every((m) => methods.has(m));
    if (!methodsOk) return false;

    const headers = (rule.AllowedHeaders || []).map((h) => String(h).toLowerCase());
    const headersOk =
      headers.includes('*') || REQUIRED_CORS_HEADERS.every((h) => headers.includes(h.toLowerCase()));
    if (!headersOk) return false;

    const exposed = (rule.ExposeHeaders || []).map((h) => String(h).toLowerCase());
    const exposeOk =
      exposed.includes('*') || REQUIRED_EXPOSE_HEADERS.every((h) => exposed.includes(h.toLowerCase()));
    return exposeOk;
  });
}

/**
 * Inspect the current CORS configuration on the R2 bucket.
 */
export async function getR2BucketCorsStatus(requestOrOrigin) {
  if (!isR2StorageConfigured()) {
    return { configured: false, ok: false, rules: [], error: 'R2 is not configured' };
  }

  const expectedOrigins = collectAllowedCorsOrigins(requestOrOrigin);
  let activeOrigin = null;
  if (typeof requestOrOrigin === 'string') {
    activeOrigin = normalizeOrigin(requestOrOrigin);
  } else if (requestOrOrigin?.headers?.get) {
    activeOrigin =
      normalizeOrigin(requestOrOrigin.headers.get('origin')) ||
      normalizeOrigin(baseUrlsFromRequest(requestOrOrigin)[0]?.url);
  }

  try {
    const res = await getClient().send(new GetBucketCorsCommand({ Bucket: BUCKET }));
    const rules = res.CORSRules || [];
    const checkOrigins = activeOrigin ? [activeOrigin] : expectedOrigins;
    const ok = checkOrigins.every((o) => corsRulesAllowOrigin(rules, o));
    return {
      configured: true,
      ok,
      activeOrigin,
      expectedOrigins,
      rules,
      error: null,
    };
  } catch (err) {
    const code = err?.name || err?.Code || '';
    if (code === 'NoSuchCORSConfiguration' || err?.$metadata?.httpStatusCode === 404) {
      return {
        configured: true,
        ok: false,
        activeOrigin,
        expectedOrigins,
        rules: [],
        error: null,
      };
    }
    return {
      configured: true,
      ok: false,
      activeOrigin,
      expectedOrigins,
      rules: [],
      error: err.message || 'Could not read R2 bucket CORS configuration',
    };
  }
}

/**
 * Ensure the R2 bucket's CORS policy permits direct browser PUT & multipart uploads
 * (including `Cache-Control`, `Content-Disposition`, `Content-Type`, and exposed `ETag`)
 * from the active site origin and any existing allowed origins on the bucket.
 *
 * Cached in memory per origin so presigning stays zero-overhead after the first check;
 * pass `force: true` to re-verify and re-apply unconditionally (e.g. when the browser
 * reports a CORS failure or the admin clicks Repair CORS).
 */
export async function ensureR2BucketCors(requestOrOrigin, { force = false } = {}) {
  if (!isR2StorageConfigured()) {
    return { applied: false, ok: false, reason: 'R2 is not configured' };
  }

  let activeOrigin = null;
  if (typeof requestOrOrigin === 'string') {
    activeOrigin = normalizeOrigin(requestOrOrigin);
  } else if (requestOrOrigin?.headers?.get) {
    activeOrigin =
      normalizeOrigin(requestOrOrigin.headers.get('origin')) ||
      normalizeOrigin(baseUrlsFromRequest(requestOrOrigin)[0]?.url);
  }

  const cacheKey = activeOrigin || '__default__';
  if (!force && verifiedCorsOrigins.has(cacheKey)) {
    return { applied: false, ok: true, cached: true, activeOrigin };
  }

  const desiredOrigins = new Set(collectAllowedCorsOrigins(requestOrOrigin));
  let existingRules = [];

  try {
    const current = await getClient().send(new GetBucketCorsCommand({ Bucket: BUCKET }));
    existingRules = current.CORSRules || [];
  } catch (err) {
    const code = err?.name || err?.Code || '';
    if (code !== 'NoSuchCORSConfiguration' && err?.$metadata?.httpStatusCode !== 404) {
      // S3 API token might be scoped strictly to Object Read & Write without Bucket CORS read.
      console.warn('[r2-storage] Could not inspect bucket CORS:', err.message);
    }
  }

  const checkList = activeOrigin ? [activeOrigin] : [...desiredOrigins];
  if (!force && existingRules.length > 0 && checkList.every((o) => corsRulesAllowOrigin(existingRules, o))) {
    for (const o of checkList) verifiedCorsOrigins.add(o);
    verifiedCorsOrigins.add(cacheKey);
    return { applied: false, ok: true, activeOrigin, rules: existingRules };
  }

  // Preserve any origins previously configured on the bucket so we never lock out another domain.
  let hadWildcardOrigin = false;
  for (const rule of existingRules) {
    for (const o of rule.AllowedOrigins || []) {
      if (o === '*') {
        hadWildcardOrigin = true;
      } else {
        const norm = normalizeOrigin(o);
        if (norm) desiredOrigins.add(norm);
      }
    }
  }

  const mergedOrigins = hadWildcardOrigin ? ['*'] : [...desiredOrigins];
  const nextRule = {
    AllowedOrigins: mergedOrigins,
    AllowedMethods: ['PUT', 'GET', 'HEAD'],
    AllowedHeaders: ['*'],
    ExposeHeaders: ['ETag', 'Content-Length', 'Content-Type'],
    MaxAgeSeconds: 86400,
  };

  try {
    await getClient().send(
      new PutBucketCorsCommand({
        Bucket: BUCKET,
        CORSConfiguration: { CORSRules: [nextRule] },
      })
    );
    for (const o of desiredOrigins) verifiedCorsOrigins.add(o);
    verifiedCorsOrigins.add(cacheKey);
    return { applied: true, ok: true, activeOrigin, allowedOrigins: mergedOrigins, rules: [nextRule] };
  } catch (err) {
    console.warn('[r2-storage] Could not auto-apply bucket CORS policy:', err.message);
    return {
      applied: false,
      ok: false,
      activeOrigin,
      error: err.message || 'Failed to update R2 bucket CORS policy',
    };
  }
}

/**
 * Map a stored reference onto an R2 object key, or null if the reference cannot
 * belong to this bucket (e.g. a GitHub release URL or a link to another site).
 * Doing this check up front spares a pointless HEAD request per foreign reference.
 *
 * @param {string} ref - bare key, /api/files/... path, or absolute URL
 * @returns {string|null}
 */
export function toR2Key(ref) {
  if (!ref || typeof ref !== 'string') return null;
  let value = ref.trim();

  if (/^https?:\/\//i.test(value)) {
    if (!PUBLIC_URL || !value.toLowerCase().startsWith(`${PUBLIC_URL.toLowerCase()}/`)) return null;
    value = value.slice(PUBLIC_URL.length + 1).split(/[?#]/)[0];
    try {
      value = decodeURIComponent(value);
    } catch {
      // Malformed escape; use it as-is
    }
  }

  const key = value
    .replace(/^\/+/, '')
    .replace(/^storage[\\/]/, '')
    .replace(/^api\/files[\\/]/, '');
  return key || null;
}

/**
 * Look up a single object.
 *
 * @param {string} ref
 * @returns {Promise<{ key: string, name: string, size: number, url: string } | null>}
 */
export async function findObject(ref) {
  if (!isR2StorageConfigured()) return null;
  const key = toR2Key(ref);
  if (!key) return null;

  try {
    const head = await getClient().send(new HeadObjectCommand({ Bucket: BUCKET, Key: key }));
    return {
      key,
      name: key.split('/').pop(),
      size: Number(head.ContentLength || 0),
      url: publicUrlFor(key),
    };
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode;
    if (status !== 404 && err?.name !== 'NotFound') {
      console.error(`[r2-storage] Lookup failed for ${key}:`, err.message);
    }
    return null;
  }
}

/**
 * Headers a browser upload must send for a given object. Content-Disposition is stored
 * with the object so a build saves under its readable name when downloaded; images are
 * left inline so they still render in <img> tags.
 */
export function uploadHeadersFor(key, contentType) {
  const headers = {
    'Content-Type': contentType || 'application/octet-stream',
    'Cache-Control': 'public, max-age=31536000, immutable',
  };
  if (!headers['Content-Type'].startsWith('image/')) {
    const fileName = key.split('/').pop().replace(/["\r\n]/g, '');
    headers['Content-Disposition'] = `attachment; filename="${fileName}"`;
  }
  return headers;
}

/**
 * Create a presigned PUT URL the browser uploads to directly. The browser must send
 * exactly the headers returned here, because they are part of the signature.
 *
 * @returns {Promise<{ uploadUrl: string, headers: Record<string, string>, url: string, key: string }>}
 */
export async function createUploadUrl({ key, contentType = 'application/octet-stream' }) {
  const headers = uploadHeadersFor(key, contentType);
  const uploadUrl = await getSignedUrl(
    getClient(),
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: headers['Content-Type'],
      ContentDisposition: headers['Content-Disposition'],
      CacheControl: headers['Cache-Control'],
    }),
    { expiresIn: UPLOAD_URL_TTL_SECONDS }
  );
  return { uploadUrl, headers, url: publicUrlFor(key), key };
}

/**
 * Choose a safe multipart chunk size (at least 5 MiB, at most 10,000 parts).
 */
export function computeMultipartChunkSize(fileSize, preferredPartSize = DIRECT_MULTIPART_PART_BYTES) {
  const minFor10k = Math.ceil(Number(fileSize || 0) / 9500);
  const raw = Math.max(R2_MIN_MULTIPART_BYTES, preferredPartSize, minFor10k);
  // Align to 1 MiB boundaries for clean part offsets
  const mib = 1024 * 1024;
  return Math.ceil(raw / mib) * mib;
}

/**
 * Start an S3-compatible multipart upload on R2 and optionally presign every part URL
 * up front so the browser can upload chunks in parallel with zero per-chunk round-trips
 * to our app server.
 */
export async function createMultipartUpload({
  key,
  contentType = 'application/octet-stream',
  fileSize = 0,
  partSize = DIRECT_MULTIPART_PART_BYTES,
  presignParts = true,
}) {
  const headers = uploadHeadersFor(key, contentType);
  const created = await getClient().send(
    new CreateMultipartUploadCommand({
      Bucket: BUCKET,
      Key: key,
      ContentType: headers['Content-Type'],
      ContentDisposition: headers['Content-Disposition'],
      CacheControl: headers['Cache-Control'],
    })
  );

  const uploadId = created.UploadId;
  if (!uploadId) {
    throw new Error('R2 did not return a multipart UploadId');
  }

  const resolvedPartSize = computeMultipartChunkSize(fileSize, partSize);
  const totalParts = fileSize > 0 ? Math.max(1, Math.ceil(fileSize / resolvedPartSize)) : 0;

  let partUrls = null;
  if (presignParts && totalParts > 0) {
    partUrls = await Promise.all(
      Array.from({ length: totalParts }, async (_, idx) => {
        const partNumber = idx + 1;
        const uploadUrl = await getSignedUrl(
          getClient(),
          new UploadPartCommand({
            Bucket: BUCKET,
            Key: key,
            UploadId: uploadId,
            PartNumber: partNumber,
          }),
          { expiresIn: UPLOAD_URL_TTL_SECONDS }
        );
        return { partNumber, uploadUrl };
      })
    );
  }

  return {
    uploadId,
    key,
    url: publicUrlFor(key),
    partSize: resolvedPartSize,
    totalParts,
    partUrls,
  };
}

/**
 * Presign a single multipart `UploadPart` URL on demand.
 */
export async function createMultipartPartUrl({ key, uploadId, partNumber }) {
  const uploadUrl = await getSignedUrl(
    getClient(),
    new UploadPartCommand({
      Bucket: BUCKET,
      Key: key,
      UploadId: uploadId,
      PartNumber: Number(partNumber),
    }),
    { expiresIn: UPLOAD_URL_TTL_SECONDS }
  );
  return { partNumber: Number(partNumber), uploadUrl };
}

/**
 * Upload a single multipart chunk from the server to R2 (used by the chunked server-proxy
 * fallback when direct browser-to-R2 requests are blocked).
 */
export async function uploadMultipartPart({ key, uploadId, partNumber, body, size }) {
  const res = await getClient().send(
    new UploadPartCommand({
      Bucket: BUCKET,
      Key: key,
      UploadId: uploadId,
      PartNumber: Number(partNumber),
      Body: body,
      ...(Number.isFinite(size) && size >= 0 ? { ContentLength: size } : {}),
    })
  );
  if (!res.ETag) {
    throw new Error(`R2 did not return an ETag for part ${partNumber}`);
  }
  return { partNumber: Number(partNumber), etag: res.ETag };
}

/**
 * Normalize an ETag string so it always carries the double quotes S3/R2 expects in
 * `CompleteMultipartUpload`.
 */
function normalizeEtag(etag) {
  const trimmed = String(etag || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) return trimmed;
  return `"${trimmed.replace(/^"+|"+$/g, '')}"`;
}

/**
 * Finalize a multipart upload on R2 after all parts have succeeded.
 */
export async function completeMultipartUpload({ key, uploadId, parts }) {
  if (!Array.isArray(parts) || parts.length === 0) {
    throw new Error('At least one uploaded part is required to complete multipart upload');
  }

  const normalizedParts = parts
    .map((p) => ({
      PartNumber: Number(p.partNumber ?? p.PartNumber),
      ETag: normalizeEtag(p.etag ?? p.ETag),
    }))
    .filter((p) => Number.isInteger(p.PartNumber) && p.PartNumber >= 1 && p.ETag)
    .sort((a, b) => a.PartNumber - b.PartNumber);

  if (normalizedParts.length !== parts.length) {
    throw new Error('One or more multipart upload parts are missing a valid PartNumber or ETag');
  }

  await getClient().send(
    new CompleteMultipartUploadCommand({
      Bucket: BUCKET,
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: normalizedParts },
    })
  );

  return { url: publicUrlFor(key), key };
}

/**
 * Abort an unfinished multipart upload so partial chunks do not linger in the R2 bucket.
 */
export async function abortMultipartUpload({ key, uploadId }) {
  if (!isR2StorageConfigured() || !key || !uploadId) return false;
  try {
    await getClient().send(
      new AbortMultipartUploadCommand({
        Bucket: BUCKET,
        Key: key,
        UploadId: uploadId,
      })
    );
    return true;
  } catch (err) {
    console.warn(`[r2-storage] Could not abort multipart upload ${uploadId} for ${key}:`, err.message);
    return false;
  }
}

/**
 * Server-side upload, used by the multipart /api/upload route or server-proxied single-file
 * fallback for smaller files.
 *
 * @returns {Promise<{ url: string, key: string, size: number }>}
 */
export async function uploadObject({ body, size, key, contentType = 'application/octet-stream' }) {
  const headers = uploadHeadersFor(key, contentType);
  await getClient().send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: key,
      Body: body,
      ...(Number.isFinite(size) && size >= 0 ? { ContentLength: size } : {}),
      ContentType: headers['Content-Type'],
      ContentDisposition: headers['Content-Disposition'],
      CacheControl: headers['Cache-Control'],
    })
  );
  return { url: publicUrlFor(key), key, size };
}

/**
 * Delete an object. R2 (like S3) reports success for a missing key, so check first
 * to keep the "did we delete anything" answer honest for callers.
 *
 * @returns {Promise<boolean>}
 */
export async function deleteObject(ref) {
  if (!isR2StorageConfigured()) return false;
  const found = await findObject(ref);
  if (!found) return false;

  try {
    await getClient().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: found.key }));
    return true;
  } catch (err) {
    console.error(`[r2-storage] Delete failed for ${found.key}:`, err.message);
    return false;
  }
}

/**
 * List every object in the bucket. Used by the storage audit.
 *
 * @returns {Promise<Array<{ key: string, size: number, lastModified: string, url: string }>>}
 */
export async function listAllObjects() {
  if (!isR2StorageConfigured()) return [];

  const out = [];
  let ContinuationToken;
  do {
    const page = await getClient().send(
      new ListObjectsV2Command({ Bucket: BUCKET, ContinuationToken })
    );
    for (const obj of page.Contents || []) {
      out.push({
        key: obj.Key,
        size: Number(obj.Size || 0),
        lastModified: obj.LastModified ? new Date(obj.LastModified).toISOString() : null,
        url: publicUrlFor(obj.Key),
      });
    }
    ContinuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (ContinuationToken);

  return out;
}

/** Confirm credentials, bucket, and browser CORS health, for the admin settings page. */
export async function checkR2Storage(request) {
  if (!isR2StorageConfigured()) {
    return {
      connected: false,
      status: 'Unconfigured',
      message: 'Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET and R2_PUBLIC_URL to enable R2 storage.',
    };
  }

  try {
    await getClient().send(new HeadBucketCommand({ Bucket: BUCKET }));
    const [objects, cors] = await Promise.all([
      listAllObjects(),
      getR2BucketCorsStatus(request),
    ]);

    let warning = null;
    if (!cors.ok) {
      warning = cors.error
        ? `Could not verify bucket CORS policy (${cors.error}). Direct browser uploads require PUT/GET/HEAD with AllowedHeaders ["*"] and ExposeHeaders ["ETag"].`
        : `Bucket CORS policy is missing or outdated for ${cors.activeOrigin || 'this site origin'}, which blocks direct browser uploads. Click "Sync R2 CORS Policy" below to repair it automatically.`;
    }

    return {
      connected: true,
      status: 'Connected & Operational',
      bucket: BUCKET,
      publicUrl: PUBLIC_URL,
      assetCount: objects.length,
      totalBytes: objects.reduce((sum, o) => sum + o.size, 0),
      corsOk: cors.ok,
      corsRules: cors.rules,
      corsActiveOrigin: cors.activeOrigin,
      corsExpectedOrigins: cors.expectedOrigins,
      warning,
    };
  } catch (err) {
    return {
      connected: false,
      status: 'Connection Error',
      message: err.message,
    };
  }
}

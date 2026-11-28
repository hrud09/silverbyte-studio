import {
  isGitHubStorageConfigured,
  uploadAsset,
  findAsset,
  deleteAsset,
} from '@/lib/githubStorage';
import {
  isR2StorageConfigured,
  uploadObject,
  findObject,
  deleteObject,
} from '@/lib/r2Storage';

/**
 * Strip any stored-reference wrapper (absolute URL, leading slashes, `storage/`
 * or `api/files/` prefix) down to the bare object key.
 *
 * Stored references come in several shapes depending on which upload path produced
 * them, so every lookup has to normalize before it can match a key.
 *
 * @param {string} keyOrUrl
 * @returns {string}
 */
export function normalizeStorageKey(keyOrUrl) {
  if (!keyOrUrl || typeof keyOrUrl !== 'string') return '';
  return keyOrUrl
    .replace(/^https?:\/\/[^\/]+\//, '')
    .replace(/^\/+/, '')
    .replace(/^storage[\\/]/, '')
    .replace(/^api\/files[\\/]/, '');
}

/**
 * Whether any cloud storage backend (Cloudflare R2 or GitHub Releases) is configured.
 *
 * @returns {boolean}
 */
export function isCloudStorageConfigured() {
  return isR2StorageConfigured() || isGitHubStorageConfigured();
}

/**
 * Which cloud backend receives new uploads. R2 wins when configured because it accepts
 * direct browser uploads, which serverless hosts need. GitHub Releases is next, and
 * stays readable even when R2 is active so files uploaded before the move keep working.
 * Local disk is never used for app store data.
 *
 * @returns {'r2' | 'github' | 'unconfigured'}
 */
export function getActiveBackend() {
  if (isR2StorageConfigured()) return 'r2';
  if (isGitHubStorageConfigured()) return 'github';
  return 'unconfigured';
}

/**
 * Find a stored reference in whichever cloud backend holds it: R2 first, then
 * GitHub Releases. Returns the object's public URL and size, or null.
 *
 * @param {string} keyOrUrl
 * @returns {Promise<{ url: string, size: number, backend: 'r2' | 'github' } | null>}
 */
export async function findStoredObject(keyOrUrl) {
  if (!keyOrUrl) return null;

  if (isR2StorageConfigured()) {
    const obj = await findObject(keyOrUrl);
    if (obj) return { url: obj.url, size: obj.size, backend: 'r2' };
  }

  if (isGitHubStorageConfigured()) {
    const asset = await findAsset(normalizeStorageKey(keyOrUrl));
    if (asset) return { url: asset.url, size: asset.size, backend: 'github' };
  }

  return null;
}

/**
 * Upload a file buffer to cloud storage (Cloudflare R2 or GitHub Releases).
 * Throws if no cloud storage backend is configured.
 *
 * @param {Object} params
 * @param {Buffer} params.buffer - File content buffer
 * @param {string} params.fileName - Original file name
 * @param {string} params.folder - Destination folder/prefix (e.g. 'builds', 'icon', 'screenshot', 'feature', 'uploads')
 * @param {string} [params.contentType] - MIME type of the file
 * @returns {Promise<{ url: string, key: string, fileName: string, size: number, mimeType: string, storage: 'r2' | 'github' }>}
 */
export async function uploadFile({ buffer, fileName, folder = 'uploads', contentType = 'application/octet-stream' }) {
  const safeName = `${Date.now()}-${fileName.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
  const key = `${folder}/${safeName}`;

  if (isR2StorageConfigured()) {
    const { url } = await uploadObject({ body: buffer, size: buffer.length, key, contentType });
    return {
      url,
      key,
      fileName,
      size: buffer.length,
      mimeType: contentType,
      storage: 'r2',
    };
  }

  if (isGitHubStorageConfigured()) {
    const { url } = await uploadAsset({
      body: buffer,
      size: buffer.length,
      key,
      contentType,
    });

    return {
      url,
      key,
      fileName,
      size: buffer.length,
      mimeType: contentType,
      storage: 'github',
    };
  }

  const err = new Error(
    'Cloud storage is not configured. Configure Cloudflare R2 (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL) or GitHub Releases (GITHUB_TOKEN, GITHUB_REPO).'
  );
  err.status = 503;
  throw err;
}

/**
 * Resolve a cloud download URL for a stored file.
 *
 * @param {string} keyOrUrl - The storage key (e.g. 'builds/123-app.apk') or full URL
 * @returns {Promise<string|null>}
 */
export async function getDownloadUrl(keyOrUrl) {
  if (!keyOrUrl) return null;

  // R2 objects and GitHub release assets are both permanent public URLs — nothing
  // to sign, nothing to expire, and the transfer never touches this server.
  const stored = await findStoredObject(keyOrUrl);
  if (stored) return stored.url;

  if (/^https?:\/\//i.test(keyOrUrl) && !isOwnR2Url(keyOrUrl)) {
    return keyOrUrl;
  }

  return null;
}

/**
 * Verify that a media/build reference actually resolves to a cloud-stored object before it
 * gets persisted on an App/AppAsset record. Own-storage references (keys, /api/files/...
 * paths, or own R2 URLs) are checked strictly against Cloudflare R2 or GitHub Releases;
 * external absolute URLs (a developer pasting a link hosted elsewhere) are trusted.
 *
 * @param {string} urlOrKey
 * @returns {Promise<boolean>}
 */
export async function verifyStorageKeyExists(urlOrKey) {
  if (!urlOrKey || typeof urlOrKey !== 'string') return false;

  const isDataOrBlob = urlOrKey.startsWith('data:') || urlOrKey.startsWith('blob:');
  if (isDataOrBlob) return true;

  // Our own R2 public URLs are checked like keys: a presigned upload the browser
  // abandoned halfway must not get recorded as a working file.
  if (isR2StorageConfigured() && (await findObject(urlOrKey))) return true;

  const isExternal = /^(https?:)?\/\//.test(urlOrKey);
  if (isExternal) return !isOwnR2Url(urlOrKey);

  if (isGitHubStorageConfigured() && (await findAsset(normalizeStorageKey(urlOrKey)))) {
    return true;
  }

  return false;
}

/**
 * Delete a file from cloud storage (Cloudflare R2 or GitHub Releases).
 *
 * @param {string} keyOrUrl
 * @returns {Promise<boolean>}
 */
export async function deleteFile(keyOrUrl) {
  if (!keyOrUrl) return false;

  if (isR2StorageConfigured() && (await deleteObject(keyOrUrl))) {
    return true;
  }

  const key = normalizeStorageKey(keyOrUrl);

  if (isGitHubStorageConfigured() && (await deleteAsset(key))) {
    return true;
  }

  return false;
}

/** Does this absolute URL point into our R2 bucket's public address? */
function isOwnR2Url(url) {
  const base = (process.env.R2_PUBLIC_URL || '').trim().replace(/\/+$/, '').toLowerCase();
  return Boolean(base) && url.toLowerCase().startsWith(`${base}/`);
}

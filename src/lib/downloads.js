import prisma from '@/lib/db';
import { findStoredObject } from '@/lib/storage';
import { PROXY_DOWNLOAD_MAX_BYTES } from '@/lib/constants';
import {
  isBotOrPrefetchRequest,
  isAdminTraffic,
  computeVisitorHash,
  detectClientDevice,
  extractReferrerHost,
} from '@/lib/telemetry';

/**
 * Is this build small enough to be worth proxying for progress reporting?
 * Disabled on Vercel because serverless functions stall/timeout when proxying
 * multi-megabyte APK binaries; direct 302 redirects to R2 / GitHub CDN are used instead.
 * @param {number} size
 * @returns {boolean}
 */
export function isProgressTrackable(size) {
  if (process.env.VERCEL) return false;
  return Number(size) > 0 && Number(size) <= PROXY_DOWNLOAD_MAX_BYTES;
}

/**
 * Pipe a remote build back to the caller from our own origin.
 *
 * The upstream body is passed straight through, never buffered: this server holds
 * one chunk at a time regardless of how big the build is. Content-Length is taken
 * from storage rather than the upstream response so the client gets a total to
 * measure against even if the CDN answers with chunked encoding.
 *
 * @param {string} url - upstream (storage) URL
 * @param {string} downloadFileName
 * @param {number} size
 * @returns {Promise<Response|null>} null when the upstream fetch fails
 */
async function streamThroughServer(url, downloadFileName, size) {
  try {
    const upstream = await fetch(url);
    if (!upstream.ok || !upstream.body) {
      console.warn(`[download] Upstream fetch for proxying failed: ${upstream.status}`);
      return null;
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Disposition': `attachment; filename="${downloadFileName.replace(/"/g, '')}"`,
        'Content-Length': String(size),
        // The client reads this to distinguish a real total from a chunked stream.
        'X-Download-Proxied': '1',
      },
    });
  } catch (err) {
    console.warn(`[download] Could not proxy build: ${err.message}`);
    return null;
  }
}

/**
 * Resolve a version's stored build into something we can hand the browser.
 *
 * Order matters: a direct CDN redirect to GitHub Releases is preferred over streaming
 * bytes through this server, because the server is the memory-constrained hop.
 *
 * @param {Object} params
 * @param {Object} params.app
 * @param {Object} params.version
 * @param {boolean} [params.proxy=false] - Stream the bytes through this server rather
 *   than redirecting, so the client can watch progress. Only honoured for builds
 *   within PROXY_DOWNLOAD_MAX_BYTES; anything larger silently redirects instead.
 * @param {boolean} [params.forceProxy=false] - Proxy regardless of size, because the
 *   storage URL itself must not reach the client. Private Quick Shares set this: a 302
 *   would put the permanent, unauthenticated storage URL in the recipient's history and
 *   devtools, which survives the share being revoked. The size cap does not apply — it
 *   guards the *client's* memory while tracking XHR progress, and a plain navigation
 *   streams to disk instead. Egress is the deliberate cost of the link being the credential.
 * @returns {Promise<{ ok: true, response: Response } | { ok: false, status: number, message: string, reason: string }>}
 */
export async function resolveBuildDownload({ app, version, proxy = false, forceProxy = false }) {
  const downloadFileName = version.fileName || `${app.slug}-v${version.versionName}.apk`;

  if (!version.filePath) {
    return {
      ok: false,
      status: 404,
      reason: 'No filePath recorded on the version',
      message: `No build file has been uploaded for "${app.name}" v${version.versionName} yet.`,
    };
  }

  // 1. R2 or GitHub Releases, by key or object lookup.
  {
    const asset = await findStoredObject(version.filePath);
    if (asset) {
      if (forceProxy || (proxy && isProgressTrackable(asset.size))) {
        const streamed = await streamThroughServer(asset.url, downloadFileName, asset.size);
        if (streamed) return { ok: true, response: streamed };
        if (forceProxy) {
          return {
            ok: false,
            status: 502,
            reason: `Could not proxy ${asset.url} and a redirect would expose it`,
            message: `The build for "${app.name}" could not be fetched from storage. Please try again in a moment.`,
          };
        }
      }
      return { ok: true, response: Response.redirect(asset.url, 302) };
    }
  }

  // 2. An absolute URL pointing somewhere directly (e.g. direct GitHub asset download URL).
  if (/^https?:\/\//.test(version.filePath)) {
    if (forceProxy || (proxy && isProgressTrackable(version.fileSize))) {
      const streamed = await streamThroughServer(version.filePath, downloadFileName, version.fileSize);
      if (streamed) return { ok: true, response: streamed };
      if (forceProxy) {
        return {
          ok: false,
          status: 502,
          reason: `Could not proxy ${version.filePath} and a redirect would expose it`,
          message: `The build for "${app.name}" could not be fetched from storage. Please try again in a moment.`,
        };
      }
    }
    return { ok: true, response: Response.redirect(version.filePath, 302) };
  }

  return {
    ok: false,
    status: 404,
    reason: `Reference "${version.filePath}" resolved to no object in cloud storage`,
    message:
      `The build file for "${app.name}" v${version.versionName} is missing from cloud storage. ` +
      `It was recorded as uploaded, but the file is not there — re-upload this version from the admin panel.`,
  };
}

/**
 * The storage URL for a build, if the file is somewhere the public internet can reach.
 *
 * This is the same ladder `resolveBuildDownload` climbs, stopped one rung early: the
 * address rather than a response. It exists for the case this server cannot serve —
 * a store running only on a laptop, where no link through this origin can survive
 * leaving the building, but the build itself is already sitting on a CDN.
 *
 * Handing this URL out gives up everything the share token buys: it cannot be revoked,
 * it is not counted, and it does not expire (except for a signed R2 URL, which expires
 * too soon to be useful for anything else). Callers must decide that trade deliberately
 * — `permanent` says which kind of URL came back.
 *
 * @param {string} filePath - storage key or absolute URL, as recorded on the row
 * @param {string} [downloadFileName] - name to suggest, where the backend supports it
 * @returns {Promise<{ url: string, backend: 'github'|'r2'|'external', permanent: boolean } | null>}
 *   null when the build lives only on this machine's disk
 */
export async function resolveStorageUrl(filePath, downloadFileName) {
  if (!filePath) return null;

  // R2 public-bucket URLs and release assets on a public repo are both permanent.
  const stored = await findStoredObject(filePath);
  if (stored) return { url: stored.url, backend: stored.backend, permanent: true };

  if (/^https?:\/\//.test(filePath)) {
    return { url: filePath, backend: 'external', permanent: true };
  }

  return null;
}

/**
 * Record a real public download against the app, the version, and the analytics log.
 * Excludes bots, crawlers, prefetches, Range continuation chunks, and admin console test clicks.
 * Best-effort: a stats failure must never turn a working download into an error.
 */
export async function recordDownload({ request, app, version }) {
  try {
    const headers = request?.headers;
    if (request?.method === 'HEAD') return;
    // Partial content resume chunks (bytes=1048576-...) should not double-count a single download
    const rangeHeader = headers?.get?.('range') || '';
    if (rangeHeader && !/^bytes=0-/i.test(rangeHeader)) return;

    if (isBotOrPrefetchRequest(headers)) return;
    if (await isAdminTraffic(headers)) return;

    const visitorHash = computeVisitorHash(headers);
    const device = detectClientDevice(headers);
    const referrerHost = extractReferrerHost(headers);

    await prisma.$transaction([
      prisma.app.update({
        where: { id: app.id },
        data: { downloads: { increment: 1 } },
      }),
      prisma.appVersion.update({
        where: { id: version.id },
        data: { downloads: { increment: 1 } },
      }),
      prisma.analyticsEvent.create({
        data: {
          type: 'DOWNLOAD',
          appId: app.id,
          appVersionId: version.id,
          metadata: JSON.stringify({
            visitorHash,
            device,
            platform: version.platform || 'Android',
            versionCode: version.versionCode,
            versionName: version.versionName,
            ...(referrerHost ? { referrerHost } : {}),
          }),
        },
      }),
    ]);
  } catch (e) {
    console.warn('Could not record download analytics event:', e.message);
  }
}

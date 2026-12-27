import path from 'path';
import { apiError } from '@/lib/utils';
import { getActiveBackend, findStoredObject } from '@/lib/storage';

const MIME_TYPES = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.apk': 'application/vnd.android.package-archive',
  '.aab': 'application/octet-stream',
  '.ipa': 'application/octet-stream',
  '.exe': 'application/x-msdownload',
  '.msi': 'application/x-msdownload',
  '.dmg': 'application/x-apple-diskimage',
  '.zip': 'application/zip',
  '.pdf': 'application/pdf',
  '.json': 'application/json',
  '.txt': 'text/plain',
};

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request, { params }) {
  try {
    const { path: subPathSegments } = await params;

    if (!subPathSegments || !Array.isArray(subPathSegments) || subPathSegments.length === 0) {
      return apiError('File path parameter is required', 400);
    }

    // Sanitize path
    const safeSubPath = subPathSegments
      .map((segment) => segment.replace(/\.\./g, '').replace(/[^a-zA-Z0-9_\-\.]/g, ''))
      .join('/');

    const ext = path.extname(safeSubPath).toLowerCase();
    const mimeType = MIME_TYPES[ext] || 'application/octet-stream';
    const fileName = path.basename(safeSubPath);

    // Resolve exclusively from cloud storage (Cloudflare R2 or GitHub Releases) and redirect
    // to the CDN URL rather than proxying bytes through this server.
    const stored = await findStoredObject(safeSubPath);
    if (stored) {
      return new Response(null, {
        status: 302,
        headers: {
          Location: stored.url,
          'Cache-Control': 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400',
        },
      });
    }

    // Fallback for missing images: a placeholder beats a broken <img>, but it must
    // not be silent — an asset vanishing from cloud storage should be visible in the logs,
    // not disguised as a design choice. /api/admin/storage-audit lists every such case.
    if (mimeType.startsWith('image/')) {
      console.warn(`[files] Asset missing from ${getActiveBackend()} storage, serving placeholder: ${safeSubPath}`);
      const placeholderType = safeSubPath.includes('feature')
        ? 'feature'
        : safeSubPath.includes('screenshot')
        ? 'screenshot'
        : 'icon';
      const cleanSlug = fileName
        .replace(/\.[^/.]+$/, '')
        .replace(/^[0-9]+-/, '')
        .replace(/[^a-zA-Z0-9_\-]/g, '') || 'app';
      return Response.redirect(new URL(`/api/placeholder/${placeholderType}/${cleanSlug}`, request.url), 307);
    }

    console.error(`[files] Not found in ${getActiveBackend()} cloud storage: ${safeSubPath}`);
    return apiError(`File not found in cloud storage: ${safeSubPath}`, 404);
  } catch (error) {
    console.error('Error serving file:', error);
    return apiError(error.message || 'Failed to serve file', 500);
  }
}

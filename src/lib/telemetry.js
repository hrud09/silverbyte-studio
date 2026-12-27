import crypto from 'node:crypto';
import prisma from '@/lib/db';
import { getSession } from '@/lib/auth';

const BOT_UA_PATTERN =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|facebot|twitterbot|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|embedly|quora link preview|pinterest|applebot|yandex|baiduspider|duckduckbot|ia_archiver|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|pingdom|uptimerobot|curl\/|wget\/|python-requests|go-http-client|axios\/|node-fetch/i;

/**
 * Extract client IP from request headers safely.
 * @param {Request | { get?: (name: string) => string | null }} headersOrRequest
 */
export function extractClientIp(headersOrRequest) {
  const headers = headersOrRequest?.headers || headersOrRequest;
  if (!headers || typeof headers.get !== 'function') return '';
  const xff = headers.get('x-forwarded-for');
  if (xff) {
    return xff.split(',')[0].trim();
  }
  return (
    headers.get('x-real-ip') ||
    headers.get('cf-connecting-ip') ||
    ''
  ).trim();
}

/**
 * Extract clean referrer host (excluding own host if desired).
 */
export function extractReferrerHost(headersOrRequest) {
  const headers = headersOrRequest?.headers || headersOrRequest;
  if (!headers || typeof headers.get !== 'function') return '';
  const ref = headers.get('referer') || headers.get('referrer') || '';
  if (!ref) return '';
  try {
    const parsed = new URL(ref);
    return parsed.host || '';
  } catch {
    return '';
  }
}

/**
 * Check if a request comes from an automated bot, crawler, unfurler, or Next.js prefetch.
 */
export function isBotOrPrefetchRequest(headersOrRequest) {
  const headers = headersOrRequest?.headers || headersOrRequest;
  if (!headers || typeof headers.get !== 'function') return false;

  // Next.js / browser prefetch headers
  if (
    headers.get('next-router-prefetch') ||
    headers.get('x-middleware-prefetch') ||
    headers.get('purpose') === 'prefetch' ||
    headers.get('sec-purpose') === 'prefetch' ||
    headers.get('moz-prefetch')
  ) {
    return true;
  }

  const ua = headers.get('user-agent') || '';
  if (!ua.trim()) return true;
  return BOT_UA_PATTERN.test(ua);
}

/**
 * Check if the request originates from an admin page referer or an active admin session.
 */
export async function isAdminTraffic(headersOrRequest) {
  const headers = headersOrRequest?.headers || headersOrRequest;
  if (headers && typeof headers.get === 'function') {
    const ref = headers.get('referer') || headers.get('referrer') || '';
    if (ref) {
      try {
        const u = new URL(ref);
        if (u.pathname === '/admin' || u.pathname.startsWith('/admin/')) {
          return true;
        }
      } catch {
        if (ref.includes('/admin')) return true;
      }
    }
  }

  try {
    const session = await getSession();
    return Boolean(session?.user);
  } catch {
    return false;
  }
}

/**
 * Compute a privacy-safe daily visitor hash (SHA-256 truncated to 16 hex chars).
 * Never stores raw IP addresses in the database while allowing accurate daily unique visitor
 * counts and refresh-spam deduplication.
 */
export function computeVisitorHash(headersOrRequest, utcDayKey = toUtcDateKey(new Date())) {
  const headers = headersOrRequest?.headers || headersOrRequest;
  const ip = extractClientIp(headers) || 'anon';
  const ua = (headers && typeof headers.get === 'function' ? headers.get('user-agent') : '') || 'ua';
  const salt = process.env.NEXTAUTH_SECRET || 'silverbyte-telemetry-v1';
  return crypto
    .createHash('sha256')
    .update(`${salt}|${utcDayKey}|${ip}|${ua}`)
    .digest('hex')
    .slice(0, 16);
}

/**
 * Classify client platform/OS from User-Agent without storing raw UA noise when not needed.
 */
export function detectClientDevice(headersOrRequest) {
  const headers = headersOrRequest?.headers || headersOrRequest;
  const ua = (headers && typeof headers.get === 'function' ? headers.get('user-agent') : '') || '';
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/windows/i.test(ua)) return 'Windows';
  if (/macintosh|mac os x/i.test(ua)) return 'macOS';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Other';
}

/**
 * Safely parse JSON metadata on an AnalyticsEvent row.
 */
export function parseEventMetadata(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Format any Date or ISO timestamp into a strict UTC YYYY-MM-DD key.
 */
export function toUtcDateKey(dateInput) {
  const d = dateInput instanceof Date ? dateInput : new Date(dateInput);
  return d.toISOString().slice(0, 10);
}

/**
 * Return a Date anchored at 00:00:00.000 UTC `daysAgo` before today's UTC midnight.
 * Example: days=7 -> returns UTC start of (today - 6 days), covering 7 UTC calendar days inclusive of today.
 */
export function getUtcWindowStart(days) {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - Math.max(0, days - 1));
  return start;
}

/**
 * Build a contiguous daily UTC series from `startUtc` through `endUtc` (inclusive),
 * populated with `downloads`, `views`, and `uniqueViews` from an array of AnalyticsEvent rows.
 */
export function buildUtcDailySeries(events = [], startUtc, endUtc = new Date()) {
  const start = new Date(Date.UTC(startUtc.getUTCFullYear(), startUtc.getUTCMonth(), startUtc.getUTCDate()));
  const end = new Date(Date.UTC(endUtc.getUTCFullYear(), endUtc.getUTCMonth(), endUtc.getUTCDate()));

  const buckets = new Map();
  const visitorSets = new Map();

  const cursor = new Date(start);
  while (cursor <= end) {
    const key = toUtcDateKey(cursor);
    const label = cursor.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    buckets.set(key, {
      date: key,
      label,
      downloads: 0,
      views: 0,
      uniqueVisitors: 0,
    });
    visitorSets.set(key, new Set());
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  for (const ev of events) {
    if (!ev?.createdAt) continue;
    const key = toUtcDateKey(ev.createdAt);
    const bucket = buckets.get(key);
    if (!bucket) continue;

    if (ev.type === 'DOWNLOAD') {
      bucket.downloads += 1;
    } else if (ev.type === 'PAGE_VIEW') {
      bucket.views += 1;
      const meta = parseEventMetadata(ev.metadata);
      if (meta.visitorHash) {
        visitorSets.get(key).add(meta.visitorHash);
      }
    }
  }

  for (const [key, bucket] of buckets.entries()) {
    const set = visitorSets.get(key);
    bucket.uniqueVisitors = set && set.size > 0 ? set.size : bucket.views;
  }

  return Array.from(buckets.values());
}

/**
 * Compute percentage change between current and previous periods.
 * Returns `null` when previous period was 0 and current > 0 ("new"), or `0` when both are 0.
 */
export function computePercentDelta(current, previous) {
  if (!previous) return current > 0 ? null : 0;
  return Math.round(((current - previous) / previous) * 100);
}

/**
 * Record a real public storefront page view with bot exclusion, admin exclusion,
 * and a 30-minute per-visitor per-app refresh cooldown.
 */
export async function recordStorePageView({ headers, slug, source = 'store_detail' }) {
  if (!slug) return { recorded: false, reason: 'missing_slug' };
  if (isBotOrPrefetchRequest(headers)) return { recorded: false, reason: 'bot_or_prefetch' };
  if (await isAdminTraffic(headers)) return { recorded: false, reason: 'admin' };

  const app = await prisma.app.findUnique({
    where: { slug },
    select: { id: true, status: true },
  });

  if (!app || app.status !== 'PUBLISHED') {
    return { recorded: false, reason: 'not_published' };
  }

  const visitorHash = computeVisitorHash(headers);
  const cooldownSince = new Date(Date.now() - 30 * 60 * 1000);

  // Check if this exact visitor already viewed this exact app in the last 30 minutes
  const recentEvents = await prisma.analyticsEvent.findMany({
    where: {
      appId: app.id,
      type: 'PAGE_VIEW',
      createdAt: { gte: cooldownSince },
    },
    select: { metadata: true },
    orderBy: { createdAt: 'desc' },
    take: 25,
  });

  const isDuplicateRefresh = recentEvents.some((ev) => {
    const meta = parseEventMetadata(ev.metadata);
    return meta.visitorHash && meta.visitorHash === visitorHash;
  });

  if (isDuplicateRefresh) {
    return { recorded: false, reason: 'cooldown_deduped' };
  }

  const referrerHost = extractReferrerHost(headers);
  const device = detectClientDevice(headers);

  await prisma.$transaction([
    prisma.app.update({
      where: { id: app.id },
      data: { pageViews: { increment: 1 } },
    }),
    prisma.analyticsEvent.create({
      data: {
        type: 'PAGE_VIEW',
        appId: app.id,
        metadata: JSON.stringify({
          visitorHash,
          device,
          source,
          ...(referrerHost ? { referrerHost } : {}),
        }),
      },
    }),
  ]);

  return { recorded: true };
}

/**
 * Record a real public search query (excludes admin users, bots, and 1-char typing noise,
 * with a 2-minute duplicate query cooldown per visitor).
 */
export async function recordStoreSearch({ headers, query, resultCount = 0 }) {
  const cleanQuery = String(query || '').trim();
  if (cleanQuery.length < 2) return { recorded: false, reason: 'too_short' };
  if (isBotOrPrefetchRequest(headers)) return { recorded: false, reason: 'bot_or_prefetch' };
  if (await isAdminTraffic(headers)) return { recorded: false, reason: 'admin' };

  const visitorHash = computeVisitorHash(headers);
  const normalizedQuery = cleanQuery.toLowerCase();
  const cooldownSince = new Date(Date.now() - 2 * 60 * 1000);

  const recentSearches = await prisma.analyticsEvent.findMany({
    where: {
      type: 'SEARCH',
      createdAt: { gte: cooldownSince },
    },
    select: { metadata: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  });

  const alreadyLogged = recentSearches.some((ev) => {
    const meta = parseEventMetadata(ev.metadata);
    return (
      meta.visitorHash === visitorHash &&
      String(meta.query || '').trim().toLowerCase() === normalizedQuery
    );
  });

  if (alreadyLogged) {
    return { recorded: false, reason: 'duplicate_search' };
  }

  await prisma.analyticsEvent.create({
    data: {
      type: 'SEARCH',
      metadata: JSON.stringify({
        query: cleanQuery.slice(0, 120),
        resultCount: Number(resultCount) || 0,
        visitorHash,
        device: detectClientDevice(headers),
      }),
    },
  });

  return { recorded: true };
}

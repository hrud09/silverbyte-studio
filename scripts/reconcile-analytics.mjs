#!/usr/bin/env node
/**
 * Silverbyte Studio — Analytics & Counter Truth Reconciler
 *
 * Usage:
 *   node scripts/reconcile-analytics.mjs           # Read-only audit report
 *   node scripts/reconcile-analytics.mjs --apply   # Purge admin/bot noise & sync counters to verified events
 *   node scripts/reconcile-analytics.mjs --reset   # Wipe all historical events & reset counters to 0
 */

import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config();

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';

const connectionString =
  process.env.DATABASE_URL ||
  process.env.POSTGRES_PRISMA_URL ||
  process.env.POSTGRES_URL ||
  process.env.DATABASE_URL_UNPOOLED;

if (!connectionString) {
  console.error('❌ No DATABASE_URL found in environment (.env.local or .env).');
  process.exit(1);
}

const pool = new pg.Pool({ connectionString });
const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

const BOT_OR_ADMIN_UA =
  /bot|crawler|spider|slurp|bingpreview|facebookexternalhit|facebot|twitterbot|whatsapp|telegrambot|discordbot|slackbot|linkedinbot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|curl\/|wget\//i;

function parseMeta(raw) {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function isPolluted(ev) {
  const meta = parseMeta(ev.metadata);
  const ref = String(meta.referer || meta.referrer || '');
  if (ref.includes('/admin')) return true;
  const ua = String(meta.userAgent || '');
  if (ua && BOT_OR_ADMIN_UA.test(ua)) return true;
  if (ev.type === 'SEARCH' && String(meta.query || '').trim().length < 2) return true;
  return false;
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const apply = args.has('--apply');
  const reset = args.has('--reset');

  if (reset) {
    const [deleted] = await prisma.$transaction([
      prisma.analyticsEvent.deleteMany({}),
      prisma.app.updateMany({ data: { downloads: 0, pageViews: 0 } }),
      prisma.appVersion.updateMany({ data: { downloads: 0 } }),
      prisma.quickShare.updateMany({ data: { downloads: 0, lastDownloadAt: null } }),
      prisma.gameAsset.updateMany({ data: { downloads: 0 } }),
    ]);
    console.log(`✅ Reset complete: deleted ${deleted.count} event(s) and zeroed all download/view counters.`);
    return;
  }

  const [apps, versions, events] = await Promise.all([
    prisma.app.findMany({ select: { id: true, slug: true, name: true, downloads: true, pageViews: true } }),
    prisma.appVersion.findMany({ select: { id: true, versionName: true, downloads: true } }),
    prisma.analyticsEvent.findMany({ select: { id: true, type: true, appId: true, appVersionId: true, metadata: true } }),
  ]);

  const pollutedIds = [];
  const appDl = new Map();
  const appPv = new Map();
  const verDl = new Map();

  for (const ev of events) {
    if (isPolluted(ev)) {
      pollutedIds.push(ev.id);
      continue;
    }
    if (ev.type === 'DOWNLOAD') {
      if (ev.appId) appDl.set(ev.appId, (appDl.get(ev.appId) || 0) + 1);
      if (ev.appVersionId) verDl.set(ev.appVersionId, (verDl.get(ev.appVersionId) || 0) + 1);
    } else if (ev.type === 'PAGE_VIEW') {
      if (ev.appId) appPv.set(ev.appId, (appPv.get(ev.appId) || 0) + 1);
    }
  }

  const appMismatches = apps.filter(
    (a) => (a.downloads || 0) !== (appDl.get(a.id) || 0) || (a.pageViews || 0) !== (appPv.get(a.id) || 0)
  );
  const verMismatches = versions.filter((v) => (v.downloads || 0) !== (verDl.get(v.id) || 0));

  console.log(`📊 Audit Summary:`);
  console.log(`   Total AnalyticsEvents : ${events.length}`);
  console.log(`   Polluted (admin/bot)  : ${pollutedIds.length}`);
  console.log(`   Apps out of sync      : ${appMismatches.length}`);
  console.log(`   Versions out of sync  : ${verMismatches.length}`);

  for (const a of appMismatches) {
    console.log(
      `   • App "${a.name}" (${a.slug}): downloads ${a.downloads} -> ${appDl.get(a.id) || 0}, views ${a.pageViews} -> ${appPv.get(a.id) || 0}`
    );
  }

  if (!apply) {
    if (pollutedIds.length || appMismatches.length || verMismatches.length) {
      console.log('\n💡 Run with `--apply` to clean noise and synchronize all counters, or `--reset` to zero everything.');
    } else {
      console.log('\n✅ Everything is 100% clean and synchronized!');
    }
    return;
  }

  const ops = [];
  if (pollutedIds.length) {
    ops.push(prisma.analyticsEvent.deleteMany({ where: { id: { in: pollutedIds } } }));
  }
  for (const a of appMismatches) {
    ops.push(
      prisma.app.update({
        where: { id: a.id },
        data: { downloads: appDl.get(a.id) || 0, pageViews: appPv.get(a.id) || 0 },
      })
    );
  }
  for (const v of verMismatches) {
    ops.push(
      prisma.appVersion.update({
        where: { id: v.id },
        data: { downloads: verDl.get(v.id) || 0 },
      })
    );
  }

  if (ops.length) {
    await prisma.$transaction(ops);
  }
  console.log(`\n✅ Reconciled! Purged ${pollutedIds.length} noisy event(s), synced ${appMismatches.length} app(s) and ${verMismatches.length} version(s).`);
}

main()
  .catch((err) => {
    console.error('❌ Error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });

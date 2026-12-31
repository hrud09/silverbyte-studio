const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });
dotenv.config();
const fs = require('node:fs');
const path = require('node:path');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const { v4: uuid } = require('uuid');

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('🌱 Syncing Silverbyte Studio unified database...\n');

  // ─── Admin User ───
  const { ensureDefaultAdminCredentials } = await import('../src/lib/password.mjs');
  const admin = await ensureDefaultAdminCredentials(prisma);
  console.log(
    admin.passwordHash
      ? `✅ Admin user ready: ${admin.username}`
      : '⚠️  Admin has no password yet. Set one with `npm run admin:password`.'
  );

  // ─── Categories ───
  const categoryData = [
    { name: 'Games', slug: 'games', icon: 'Gamepad2', color: '#e05a4f', order: 0 },
    { name: 'Productivity', slug: 'productivity', icon: 'BarChart3', color: '#2bb5b8', order: 1 },
    { name: 'Utilities', slug: 'utilities', icon: 'Wrench', color: '#a3ad2b', order: 2 },
    { name: 'Business', slug: 'business', icon: 'Building2', color: '#f2b92e', order: 3 },
    { name: 'Entertainment', slug: 'entertainment', icon: 'Tv', color: '#7b3fa8', order: 4 },
    { name: 'Tools', slug: 'tools', icon: 'Settings', color: '#e05a4f', order: 5 },
    { name: 'Lifestyle', slug: 'lifestyle', icon: 'Heart', color: '#c2185b', order: 6 },
    { name: 'Education', slug: 'education', icon: 'GraduationCap', color: '#00796b', order: 7 },
    { name: 'Communication', slug: 'communication', icon: 'MessageSquare', color: '#303f9f', order: 8 },
  ];

  const categoriesBySlug = {};
  for (const cat of categoryData) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: {},
      create: { id: uuid(), ...cat },
    });
    categoriesBySlug[cat.slug] = record;
  }
  console.log('✅ Categories synced:', categoryData.length);

  // ─── Portfolio Data (from public/content/site.json) ───
  const siteJsonPath = path.join(__dirname, '..', 'public', 'content', 'site.json');
  const siteData = JSON.parse(fs.readFileSync(siteJsonPath, 'utf8'));

  await prisma.setting.upsert({
    where: { key: 'portfolio_site_data' },
    update: {},
    create: {
      id: uuid(),
      key: 'portfolio_site_data',
      value: JSON.stringify(siteData),
    },
  });
  console.log('✅ Portfolio CMS data synced to Setting.portfolio_site_data');

  // App Store listings and assets are managed exclusively in the cloud database
  // and cloud storage (R2 / GitHub Releases) via the admin panel — never seeded
  // from local application files so deleted apps are never re-registered on deploy.

  // ─── Store Settings ───
  const settings = [
    { key: 'store_announcement', value: '' },
    { key: 'privacy_policy', value: 'This is the Silverbyte Studio App Store privacy policy.' },
    { key: 'terms_of_service', value: 'These are the Silverbyte Studio App Store terms of service.' },
    { key: 'featured_banner_title', value: 'Silverbyte Studio App Store' },
    { key: 'featured_banner_subtitle', value: 'Polished apps and games built and shipped in-house.' },
  ];

  for (const s of settings) {
    await prisma.setting.upsert({
      where: { key: s.key },
      update: {},
      create: { id: uuid(), ...s },
    });
  }
  console.log('✅ Store settings synced');
  console.log('\n🎉 Unified database ready!');
}

main()
  .catch((e) => {
    console.error('❌ Seed error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

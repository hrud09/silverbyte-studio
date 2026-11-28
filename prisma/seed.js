const dotenv = require('dotenv');
dotenv.config({ path: '.env.local' });
dotenv.config();
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');
const { Pool } = require('pg');
const { v4: uuid } = require('uuid');
const onecAssets = require('../src/lib/bundledStoreAssets.json');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64, { N: 16384, r: 8, p: 1 });
  return `scrypt:${salt}:${derived.toString('hex')}`;
}

const pool = new Pool({
  connectionString:
    process.env.DATABASE_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL ||
    process.env.DATABASE_URL_UNPOOLED,
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const CATEGORY_MAP = {
  games: 'games',
  business: 'business',
  apps: 'utilities',
  desktop: 'productivity',
};

async function seedOneC(categoryId) {
  // A stable ID recognizes the listing even after an admin changes its slug and package ID.
  const id = '8d29cc4b-8754-4446-91bf-bc460948a227';
  for (const { url } of onecAssets) {
    fs.accessSync(path.join(__dirname, '..', 'public', url), fs.constants.R_OK);
  }

  await prisma.$transaction(async (tx) => {
    const { count } = await tx.app.createMany({
      skipDuplicates: true,
      data: {
        id,
        slug: 'onec',
        name: 'OneC',
        packageId: 'com.onec.app',
        shortDescription: 'See your class schedule, homework, exams, and notices in one app.',
        fullDescription: [
          'OneC is an academic companion for students. Sign in and request access to your classroom to see updates from your class representative.',
          '',
          '**What you can do**',
          '• Check today’s classes and browse the weekly routine for times, rooms, and schedule changes.',
          '• Track homework deadlines, class tests, and exams.',
          '• Read classroom notices and open attached PDFs in the app.',
          '• Choose which classroom updates you want to receive as notifications.',
          '• Find classmates in your classroom directory.',
        ].join('\n'),
        developerName: 'Silver Byte Studios',
        categoryId,
        tags: 'student,classroom,class schedule,homework,exams,notices',
        status: 'PUBLISHED',
      },
    });

    if (count === 0) return;

    await tx.appAsset.createMany({
      data: onecAssets.map((asset, order) => ({
        ...asset,
        appId: id,
        fileName: path.basename(asset.url),
        order,
      })),
    });
    await tx.appVersion.create({
      data: {
        appId: id,
        versionName: '1.0.0',
        versionCode: 1,
        platform: 'Android',
        minOsVersion: 'Android 6.0',
        status: 'DRAFT',
        changelog: 'Initial release with class routines, homework and assessment tracking, classroom notices, and notifications.',
      },
    });
  });
}

async function main() {
  console.log('🌱 Syncing Silverbyte Studio unified database...\n');

  // ─── Admin User ───
  const existingAdmin = await prisma.user.findFirst({ where: { role: 'ADMIN' } });
  if (existingAdmin) {
    if (!existingAdmin.username) {
      await prisma.user.update({
        where: { id: existingAdmin.id },
        data: {
          username: 'admin',
          passwordHash: hashPassword('1234'),
        },
      });
      console.log('✅ Admin user initialized with default login ID: admin');
    } else if (!existingAdmin.passwordHash) {
      await prisma.user.update({
        where: { id: existingAdmin.id },
        data: {
          passwordHash: hashPassword('1234'),
        },
      });
      console.log('✅ Admin password initialized for:', existingAdmin.username);
    } else {
      console.log('✅ Admin user ready:', existingAdmin.username);
    }
  } else {
    const admin = await prisma.user.create({
      data: {
        id: uuid(),
        username: 'admin',
        email: 'admin@silverbytestudios.com',
        name: 'Admin',
        passwordHash: hashPassword('1234'),
        role: 'ADMIN',
      },
    });
    console.log('✅ Admin user created:', admin.username);
  }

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

  // ─── Sync Studio Products into Store App Catalogue ───
  for (const [index, product] of (siteData.products || []).entries()) {
    const catSlug = CATEGORY_MAP[product.category] || 'utilities';
    const category = categoriesBySlug[catSlug];
    const slug = product.id;
    const packageId = `com.silverbyte.${slug.replace(/[^a-z0-9]/gi, '')}`;
    const linkUrl = product.link?.url || '';
    const playStoreUrl = linkUrl.includes('play.google.com') ? linkUrl : null;
    const website = !playStoreUrl && linkUrl ? linkUrl : `https://silverbytestudio.com/${slug}`;

    const existing = await prisma.app.findUnique({ where: { slug } });
    if (!existing) {
      const app = await prisma.app.create({
        data: {
          id: uuid(),
          slug,
          name: product.name,
          packageId,
          shortDescription: product.description || product.navDesc || product.name,
          fullDescription: product.description || '',
          developerType: 'SILVER_BYTE',
          developerName: 'Silverbyte Studio',
          developerWebsite: 'https://silverbytestudio.com',
          appType: 'NORMAL',
          categoryId: category?.id || null,
          tags: [product.category, product.shippedCategory, product.audience].filter(Boolean).join(','),
          status: 'PUBLISHED',
          featured: Boolean(product.show?.showcase),
          featuredOrder: index,
          website,
          playStoreUrl,
        },
      });

      const assets = [];
      if (product.icon) {
        assets.push({
          id: uuid(),
          appId: app.id,
          type: 'ICON',
          url: `/${product.icon.replace(/^\//, '')}`,
          fileName: path.basename(product.icon),
          order: 0,
        });
      }
      if (product.banner) {
        assets.push({
          id: uuid(),
          appId: app.id,
          type: 'FEATURE',
          url: `/${product.banner.replace(/^\//, '')}`,
          fileName: path.basename(product.banner),
          order: 1,
        });
      }
      if (assets.length > 0) {
        await prisma.appAsset.createMany({ data: assets });
      }
    }
  }
  console.log('✅ Studio products synced to App catalogue:', (siteData.products || []).length);

  await seedOneC(categoriesBySlug.education.id);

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

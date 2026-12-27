import fs from 'node:fs';
import path from 'node:path';
import { unstable_cache } from 'next/cache';
import prisma from '@/lib/db';
import { renderPage, validate } from '../../public/assets/js/cms-render.js';

import { PORTFOLIO_SETTING_KEY } from '@/lib/constants';
import { getStoreProducts, mergeStoreProducts, isStoreProduct } from '@/lib/portfolioFromStore';
import { revalidatePortfolio } from '@/lib/revalidate';

const templateCache = new Map();
let fallbackSiteJsonCache = null;

function readFallbackSiteJson() {
  if (fallbackSiteJsonCache) return fallbackSiteJsonCache;
  const filePath = path.join(process.cwd(), 'public', 'content', 'site.json');
  const raw = fs.readFileSync(filePath, 'utf8');
  fallbackSiteJsonCache = JSON.parse(raw);
  return fallbackSiteJsonCache;
}

function readTemplateHtml(safeName) {
  if (process.env.NODE_ENV === 'production' && templateCache.has(safeName)) {
    return templateCache.get(safeName);
  }
  const templatePath = path.join(process.cwd(), 'public', safeName);
  if (!fs.existsSync(templatePath)) {
    return null;
  }
  const html = fs.readFileSync(templatePath, 'utf8');
  if (process.env.NODE_ENV === 'production') {
    templateCache.set(safeName, html);
  }
  return html;
}

const getCachedPortfolioWithStore = unstable_cache(
  async () => {
    const base = await getStoredPortfolioData();
    try {
      return mergeStoreProducts(base, await getStoreProducts());
    } catch (err) {
      console.warn('Store apps unavailable for portfolio:', err.message);
      return base;
    }
  },
  ['portfolio-data-with-store-v1'],
  { tags: ['portfolio', 'store-apps'], revalidate: 300 }
);

/**
 * Load portfolio data from PostgreSQL (Setting.portfolio_site_data).
 * Falls back to public/content/site.json if the database does not have it yet.
 */
export async function getPortfolioData({ includeStore = true, fresh = false } = {}) {
  if (includeStore && !fresh) {
    return getCachedPortfolioWithStore();
  }
  const base = await getStoredPortfolioData();
  if (!includeStore) return base;
  try {
    return mergeStoreProducts(base, await getStoreProducts());
  } catch (err) {
    console.warn('Store apps unavailable for portfolio:', err.message);
    return base;
  }
}

async function getStoredPortfolioData() {
  try {
    const row = await prisma.setting.findUnique({
      where: { key: PORTFOLIO_SETTING_KEY },
    });
    if (row?.value) {
      return JSON.parse(row.value);
    }
  } catch (err) {
    console.warn('Portfolio DB read failed, using site.json fallback:', err.message);
  }
  return readFallbackSiteJson();
}

/**
 * Validate and persist portfolio data into PostgreSQL.
 */
export async function savePortfolioData(input) {
  // Store apps are derived live from the App table; never persist them.
  const data = { ...input, products: (input.products || []).filter((p) => !isStoreProduct(p)) };
  const problems = validate(data);
  if (problems.length > 0) {
    const error = new Error(problems.join('; '));
    error.validationErrors = problems;
    throw error;
  }

  const serialized = JSON.stringify(data);
  await prisma.setting.upsert({
    where: { key: PORTFOLIO_SETTING_KEY },
    update: { value: serialized },
    create: { key: PORTFOLIO_SETTING_KEY, value: serialized },
  });

  revalidatePortfolio();
  return data;
}

/**
 * Render a portfolio HTML template from public/<fileName> using cached DB data.
 */
export async function renderPortfolioHtml(fileName, preloadedData = null) {
  const safeName = path.basename(fileName);
  const html = readTemplateHtml(safeName);
  if (!html) {
    return null;
  }
  const data = preloadedData || (await getPortfolioData());
  return renderPage(html, data, safeName);
}

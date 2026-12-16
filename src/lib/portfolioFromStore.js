import prisma from '@/lib/db';

/**
 * Published Silverbyte store apps become portfolio products automatically.
 * They are merged in at read time (never stored in the portfolio JSON) and
 * carry `source: 'store'` so the admin and save path can tell them apart.
 */

export const STORE_SOURCE = 'store';
export const isStoreProduct = (p) => p?.source === STORE_SOURCE;

function categoryOf(app) {
  const slug = `${app.category?.slug || ''} ${app.category?.name || ''}`.toLowerCase();
  if (slug.includes('game')) return 'game';
  if (slug.includes('business')) return 'business';
  const platform = (app.versions?.[0]?.platform || '').toLowerCase();
  if (['windows', 'mac', 'macos', 'linux', 'desktop'].includes(platform)) return 'desktop';
  return 'app';
}

function linkOf(app) {
  const play = app.playStoreWebUrl || app.playStoreUrl;
  if (play && /^https?:\/\//.test(play) && !app.isTesting) return { type: 'play', url: play };
  if (app.webAppUrl && /^https?:\/\//.test(app.webAppUrl)) return { type: 'web', url: app.webAppUrl };
  return { type: 'none', url: '' };
}

export function appToProduct(app) {
  const asset = (type) => app.assets?.find((a) => a.type === type)?.url || '';
  const category = categoryOf(app);
  return {
    id: `store-${app.slug}`,
    source: STORE_SOURCE,
    storeSlug: app.slug,
    name: app.name,
    category,
    page: `apps/${app.slug}`,
    icon: asset('ICON'),
    banner: asset('FEATURE') || asset('PROMO') || asset('SCREENSHOT'),
    navDesc: app.shortDescription,
    navPill: '',
    showcaseTag: app.category?.name || '',
    showcaseMeta: app.category?.name || '',
    shippedMeta: app.versions?.[0]?.platform || '',
    audience: category === 'business' ? 'b2b' : 'b2c',
    shippedCategory: category,
    cardTitle: app.name,
    bannerAlt: app.name,
    badges: [],
    description: app.shortDescription,
    detailsLabel: 'View Details',
    link: linkOf(app),
    pendingLabel: '',
    show: { nav: true, showcase: false, shipped: false, grid: true, footer: false },
  };
}

/** Portfolio products for every published, opted-in Silverbyte app. */
export async function getStoreProducts() {
  const apps = await prisma.app.findMany({
    where: { status: 'PUBLISHED', showInPortfolio: true, developerType: 'SILVER_BYTE' },
    include: {
      category: true,
      assets: { orderBy: { order: 'asc' } },
      versions: { where: { status: 'PUBLISHED' }, orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: [{ featured: 'desc' }, { featuredOrder: 'asc' }, { createdAt: 'desc' }],
  });
  return apps.map(appToProduct);
}

/**
 * Add store products after the hand-made ones. A manual product wins when its
 * id or page already refers to the same app (e.g. "linko" ↔ store slug "linko").
 */
export function mergeStoreProducts(data, storeProducts) {
  const manual = (data.products || []).filter((p) => !isStoreProduct(p));
  const taken = new Set();
  manual.forEach((p) => {
    if (p.id) taken.add(String(p.id).toLowerCase());
    if (p.page) taken.add(String(p.page).replace(/\.html$/, '').replace(/^\/?(apps\/)?/, '').toLowerCase());
  });
  const extra = storeProducts.filter((p) => !taken.has(p.storeSlug.toLowerCase()));
  return { ...data, products: [...manual, ...extra] };
}

/**
 * Pinterest product catalog feed.
 *
 * Pinterest only ingests products whose `link` sits on a domain claimed in the business
 * account. `silverbytestudio.com` is claimed; `mahadi.itch.io` cannot be, so the feed
 * points at the `/assets-store/<slug>` pack pages, each of which links on to itch.io.
 *
 * Pinterest then refetches the landing page and compares its price with the feed's. A
 * disagreement gets the product disapproved, so the price here is never written down:
 * it is read from the same `GameAsset` row that renders the landing page, via
 * `priceLabel`. Fix a price in the admin console and both move together.
 *
 * What is written down is only what the database does not hold: the stable Pinterest
 * `id` for each pack, a feed-length description, the product group, and the image.
 * A pack with no entry below is left out of the feed on purpose — a product needs a
 * stable id that survives a rename, and inventing one per run would orphan the product
 * and its engagement on the next fetch.
 */

/** The claimed domain. Landing-page links must sit on it or Pinterest drops the row. */
export const CATALOG_SITE_ORIGIN = (
  process.env.PINTEREST_CATALOG_ORIGIN || 'https://silverbytestudio.com'
).replace(/\/+$/, '');

export const CATALOG_COLUMNS = [
  'id',
  'title',
  'description',
  'link',
  'image_link',
  'price',
  'availability',
  'condition',
  'brand',
  'product_type',
  'google_product_category',
  'adult',
];

export const CATALOG_BRAND = 'Silver Byte Games';
export const CATALOG_GOOGLE_CATEGORY = 'Software > Video Game Software';

/**
 * Per-pack feed copy, keyed by the `GameAsset.slug` that renders the landing page.
 *
 * Descriptions state real sprite counts, say the art is AI-assisted, and claim no
 * engine that was not tested. `image_link` is each pack's first itch.io screenshot;
 * only the `link` domain needs claiming, so the image host does not matter.
 */
export const CATALOG_ENTRIES = {
  'medieval-fantasy-gui-complete-750-rpg-ui-sprites': {
    id: 'SBG-MED-COMPLETE',
    title: 'Medieval Fantasy GUI Complete - 750 RPG UI Sprites',
    description:
      '750 matching fantasy RPG UI sprites for menus, inventory, shops, crafting and combat HUDs. Transparent PNGs plus four 4K atlases, ready for Unity, Godot and other 2D engines. Art is AI-assisted and edited by hand.',
    imageLink:
      'https://img.itch.zone/aW1hZ2UvNTY5MjczNi8zNDQxMDQ0OC5wbmc=/original/e3vdBz.png',
    productType: 'GUI Packs',
  },
  'weapon-arsenal-244-painted-rpg-weapon-icons': {
    id: 'SBG-WEAPON-PAINTED',
    title: 'Weapon Arsenal Painted - 244 Weapon Icons',
    description:
      '244 painted weapon and gear icons for RPG inventories, shops and loot screens: swords, axes, bows, staves and more, with upgrade tiers. Transparent PNGs for any 2D engine. Art is AI-assisted and edited by hand.',
    imageLink:
      'https://img.itch.zone/aW1hZ2UvNTc1MzQ3MC8zNDgzNjQyNy5wbmc=/original/%2BEw8yY.png',
    productType: 'Icon Packs',
  },
  'rogue-s-card-den-complete-257-pixel-card-game-sprites': {
    id: 'SBG-CARDDEN-COMPLETE',
    title: "Rogue's Card Den Complete - 257 Card Game UI Sprites",
    description:
      '257 card game UI sprites: card frames, backs, suits, chips, panels, buttons and HUD pieces for deckbuilders and casual card games. Transparent PNGs for any 2D engine. Art is AI-assisted and edited by hand.',
    imageLink:
      'https://img.itch.zone/aW1hZ2UvNTc1NjEwNy8zNDg1Mzk4Ny5wbmc=/original/VL25X2.png',
    productType: 'GUI Packs',
  },
  'prize-counter-icons-complete-240-casual-game-sprites': {
    id: 'SBG-PRIZE-COMPLETE',
    title: 'Prize Counter Icons Complete - 240 Casual Game Icons',
    description:
      '240 bright casual game icons for rewards, shops, daily bonuses and slot or arcade HUDs: coins, gems, chests, boosters and prize counters. Transparent PNGs for any 2D engine. Art is AI-assisted and edited by hand.',
    imageLink:
      'https://img.itch.zone/aW1hZ2UvNTc1Nzc0NC8zNDg2NTU0MC5wbmc=/original/hc7Jay.png',
    productType: 'Icon Packs',
  },
  'field-ledger-farming-gui-complete-2-250-farm-ui-sprites': {
    id: 'SBG-FIELDLEDGER-COMPLETE',
    title: 'Field Ledger Farming GUI Complete - 2250 Cozy Farm UI Sprites',
    description:
      '2,250 PNGs from 1,527 cozy farming UI designs: panels, banners, buttons, HUD, inventory, crops, food, fishing, mining and crafting icons for farming and life sim games. Transparent PNGs for any 2D engine. Art is AI-assisted and edited by hand.',
    imageLink:
      'https://img.itch.zone/aW1hZ2UvNTg3Mjc1NC8zNTYzODY4Mi5wbmc=/original/nCgclv.png',
    productType: 'GUI Packs',
  },
  // Enters the feed by itself once the pack page exists in the database. Its itch.io
  // page says the pack was not tested in any engine, so this description claims none.
  'cozy-food-cooking-icons-123-food-game-icons': {
    id: 'SBG-COZYFOOD',
    title: 'Cozy Food & Cooking Icons - 123 Food Icons',
    description:
      '123 transparent PNG icons for cooking, restaurant, farming, survival and RPG games: 42 meals, 37 bakes and sweets, 18 pantry items, 17 drinks and 9 kitchen tools. Each icon is a separate 256 x 256 design, with no recolors or size copies in the count. Cut from Field Ledger Farming GUI Complete. Art is AI-assisted and edited by hand.',
    imageLink:
      'https://img.itch.zone/aW1hZ2UvNTg3MzM1NS8zNTY0MzE5NS5wbmc=/original/36B62h.png',
    productType: 'Icon Packs',
  },
};

/** Slugs the feed knows about — the `where` clause the route queries with. */
export const CATALOG_SLUGS = Object.keys(CATALOG_ENTRIES);

/**
 * Turn a stored `priceLabel` ("$4.99", "4.99", "Free") into a Pinterest price.
 *
 * Pinterest rejects a price of zero, which is how the free packs and the
 * name-your-own-price symbols pack stay out of the feed without a second list.
 *
 * @param {string} priceLabel
 * @returns {string|null} e.g. "4.99 USD", or null when there is no positive price
 */
export function pinterestPrice(priceLabel) {
  const match = String(priceLabel || '').match(/\d+(?:\.\d+)?/);
  if (!match) return null;
  const amount = Number(match[0]);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return `${amount.toFixed(2)} USD`;
}

/** RFC 4180: quote a field, and double any quote inside it. */
function csvField(value) {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

/**
 * Build the feed from pack rows as the database holds them.
 *
 * @param {Array<{slug: string, priceLabel: string, pricing?: string, status?: string}>} assets
 * @returns {{ csv: string, rows: Array<Record<string, string>>, skipped: Array<{slug: string, reason: string}> }}
 */
export function buildPinterestCatalog(assets) {
  const rows = [];
  const skipped = [];

  // Fixed order, so a row's position does not shuffle between fetches.
  for (const slug of CATALOG_SLUGS) {
    const entry = CATALOG_ENTRIES[slug];
    const asset = (assets || []).find((a) => a && a.slug === slug);

    if (!asset) {
      skipped.push({ slug, reason: 'no published pack page' });
      continue;
    }
    const price = pinterestPrice(asset.priceLabel);
    if (!price) {
      skipped.push({ slug, reason: `no positive price (priceLabel: ${asset.priceLabel || 'empty'})` });
      continue;
    }

    rows.push({
      id: entry.id,
      title: entry.title,
      description: entry.description,
      link: `${CATALOG_SITE_ORIGIN}/assets-store/${slug}`,
      image_link: entry.imageLink,
      price,
      availability: 'in stock',
      condition: 'new',
      brand: CATALOG_BRAND,
      product_type: entry.productType,
      google_product_category: CATALOG_GOOGLE_CATEGORY,
      adult: 'no',
    });
  }

  const lines = [CATALOG_COLUMNS.join(',')];
  for (const row of rows) {
    lines.push(CATALOG_COLUMNS.map((column) => csvField(row[column])).join(','));
  }

  return { csv: `${lines.join('\r\n')}\r\n`, rows, skipped };
}

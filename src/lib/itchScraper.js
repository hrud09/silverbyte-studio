/**
 * Server-side itch.io asset pack fetcher & parser.
 *
 * Fetches both the public `<url>/data.json` endpoint and the public HTML page,
 * extracts structured metadata, graphics (cover, banner, full-res screenshots),
 * included files, pricing/sale info, and a sanitized rich HTML description.
 */

import { VALID_ASSET_CATEGORIES } from '@/lib/gameAssets';

const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

const FETCH_TIMEOUT_MS = 12000;

/** Decode common HTML entities (named + numeric). */
function decodeHtmlEntities(str) {
  if (!str) return '';
  return String(str)
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : _;
    });
}

function stripTags(html) {
  return decodeHtmlEntities(
    String(html || '')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|div|li|h[1-6]|tr)>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Validate and normalize an itch.io project URL (with SSRF guard). */
export function normalizeItchUrl(rawUrl) {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    throw new Error('Please provide an itch.io URL.');
  }

  let parsed;
  try {
    parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
  } catch {
    throw new Error('Invalid URL format. Example: https://creator.itch.io/your-asset-pack');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only http/https itch.io URLs are supported.');
  }

  const host = parsed.hostname.toLowerCase();
  const isItchHost = host === 'itch.io' || host.endsWith('.itch.io');
  if (!isItchHost) {
    throw new Error('Please paste an itch.io page link (e.g., https://creator.itch.io/pack-name).');
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '').replace(/\/data\.json$/i, '');
  if (!cleanPath || cleanPath === '/') {
    throw new Error('Please paste a specific itch.io asset pack page URL, not a profile homepage.');
  }

  return `https://${host}${cleanPath}`;
}

/** Extract the inner HTML of a <div ...> starting at `openTagIndex` using balanced div depth. */
function extractBalancedElement(html, openTagIndex, tagName = 'div') {
  if (openTagIndex < 0) return '';
  const openEnd = html.indexOf('>', openTagIndex);
  if (openEnd === -1) return '';

  const tagRegex = new RegExp(`<(\\/)?${tagName}\\b[^>]*>`, 'gi');
  tagRegex.lastIndex = openEnd + 1;
  let depth = 1;
  let match;
  while ((match = tagRegex.exec(html)) !== null) {
    const isClosing = Boolean(match[1]);
    const isSelfClosing = match[0].endsWith('/>');
    if (isSelfClosing) continue;
    if (isClosing) {
      depth -= 1;
      if (depth === 0) {
        return html.slice(openEnd + 1, match.index);
      }
    } else {
      depth += 1;
    }
  }
  return '';
}

function getMetaContent(html, attrName, attrValue) {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const p1 = new RegExp(
    `<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']*)["'][^>]*>`,
    'i'
  );
  const p2 = new RegExp(
    `<meta[^>]+content=["']([^"']*)["'][^>]+${attrName}=["']${escaped}["'][^>]*>`,
    'i'
  );
  const m = html.match(p1) || html.match(p2);
  return m ? decodeHtmlEntities(m[1]).trim() : '';
}

/**
 * Sanitize itch.io formatted_description HTML into clean, safe HTML
 * that renders beautifully on our own asset pack page.
 */
export function sanitizeItchHtml(rawHtml) {
  if (!rawHtml) return '';

  let html = String(rawHtml)
    // Remove dangerous blocks completely
    .replace(/<(script|style|iframe|object|embed|form|input|button|textarea|select)[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|input|button|meta|link)[^>]*\/?>/gi, '')
    // Remove HTML comments
    .replace(/<!--[\s\S]*?-->/g, '');

  const ALLOWED_TAGS = new Set([
    'p', 'br', 'hr',
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'ul', 'ol', 'li',
    'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'small', 'sub', 'sup',
    'code', 'pre', 'blockquote',
    'a', 'img',
    'table', 'thead', 'tbody', 'tr', 'th', 'td',
    'figure', 'figcaption', 'div', 'span',
  ]);

  html = html.replace(/<(\/?)([a-z0-9-]+)([^>]*)>/gi, (full, slash, rawTag, rawAttrs) => {
    const tag = rawTag.toLowerCase();
    if (!ALLOWED_TAGS.has(tag)) return '';
    if (slash) return `</${tag}>`;

    if (tag === 'br' || tag === 'hr') return `<${tag} />`;

    if (tag === 'a') {
      const hrefMatch = rawAttrs.match(/\bhref=["']([^"']+)["']/i);
      const href = hrefMatch ? decodeHtmlEntities(hrefMatch[1]).trim() : '';
      if (!/^https?:\/\//i.test(href) && !/^mailto:/i.test(href)) {
        return '<span>';
      }
      const safeHref = href.replace(/"/g, '&quot;');
      return `<a href="${safeHref}" target="_blank" rel="noopener noreferrer">`;
    }

    if (tag === 'img') {
      const srcMatch =
        rawAttrs.match(/\bdata-lazy_src=["']([^"']+)["']/i) ||
        rawAttrs.match(/\bsrc=["']([^"']+)["']/i);
      const src = srcMatch ? decodeHtmlEntities(srcMatch[1]).trim() : '';
      if (!/^https?:\/\//i.test(src)) return '';
      const altMatch = rawAttrs.match(/\balt=["']([^"']*)["']/i);
      const alt = altMatch ? altMatch[1].replace(/"/g, '&quot;') : '';
      const safeSrc = src.replace(/"/g, '&quot;');
      return `<img src="${safeSrc}" alt="${alt}" loading="lazy" />`;
    }

    return `<${tag}>`;
  });

  // Clean up excessive empty paragraphs
  html = html
    .replace(/<p>\s*(?:&nbsp;|\s)*<\/p>/gi, '')
    .trim();

  return html;
}

/** Infer Silverbyte Assets Store category from itch.io tags, title, and description. */
function inferCategory({ tags = [], title = '', summary = '', genre = '' }) {
  const hay = `${title} ${summary} ${genre} ${tags.join(' ')}`.toLowerCase();

  if (/\b(ai agent|agent skill|llm|prompt|mcp)\b/.test(hay)) return 'AI Agent Skills';
  if (/\b(shader|vfx|hlsl|glsl|material)\b/.test(hay)) return 'Shaders';
  if (/\b(music|sound|sfx|audio|soundtrack|chiptune|foley)\b/.test(hay) && !/\b(sprites?|tileset|ui|3d)\b/.test(hay)) {
    return 'Audio';
  }
  if (/\b(gui|hud|user-interface|ui|icon-pack|icons|buttons|cursor|font|fonts)\b/.test(hay) && !/\b(tileset|3d)\b/.test(hay)) {
    return 'UI';
  }
  if (/\b(plugin|addon|add-on|tool|editor|script|sdk|library)\b/.test(hay)) return 'Plugins';
  if (/\b(template|starter|kit|boilerplate|engine-template|project-file)\b/.test(hay)) return 'Game Templates';
  if (/\b(3d|low-poly|lowpoly|voxel|blender|fbx|gltf|glb|obj|model|models)\b/.test(hay)) return '3D';
  if (/\b(2d|pixel-art|pixel|sprite|sprites|tileset|tilemap|character|platformer|top-down|isometric|vector)\b/.test(hay)) {
    return '2D';
  }

  return VALID_ASSET_CATEGORIES.has('2D') ? '2D' : 'Other';
}

function parsePriceNumber(priceStr) {
  if (!priceStr) return 0;
  const cleaned = String(priceStr).replace(/[^0-9.]/g, '');
  const val = parseFloat(cleaned);
  return Number.isFinite(val) ? val : 0;
}

function extractScreenshots(html, dataJsonScreenshots = []) {
  const seen = new Set();
  const list = [];

  const pushImage = (url, thumbUrl, alt = '', caption = '') => {
    const cleanUrl = decodeHtmlEntities(String(url || '')).trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return;
    if (seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    list.push({
      url: cleanUrl,
      thumbUrl: decodeHtmlEntities(String(thumbUrl || cleanUrl)).trim(),
      alt: decodeHtmlEntities(String(alt || '')).trim(),
      caption: decodeHtmlEntities(String(caption || '')).trim(),
    });
  };

  // 1. Parse .screenshot_list for full-res original links + thumbnails + alt/title
  const listIdx = html.search(/<div[^>]+class=["'][^"']*\bscreenshot_list\b[^"']*["'][^>]*>/i);
  if (listIdx >= 0) {
    const block = extractBalancedElement(html, listIdx, 'div');
    const anchorRegex = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
    let m;
    while ((m = anchorRegex.exec(block)) !== null) {
      const aAttrs = m[1];
      const inner = m[2];
      const hrefMatch = aAttrs.match(/\bhref=["']([^"']+)["']/i);
      const imgMatch = inner.match(/<img\b([^>]*)>/i);
      const imgAttrs = imgMatch ? imgMatch[1] : '';
      const srcMatch =
        imgAttrs.match(/\bdata-lazy_src=["']([^"']+)["']/i) ||
        imgAttrs.match(/\bsrc=["']([^"']+)["']/i);
      const altMatch = imgAttrs.match(/\balt=["']([^"']*)["']/i);
      const titleMatch = imgAttrs.match(/\btitle=["']([^"']*)["']/i);

      const fullUrl = hrefMatch?.[1] || srcMatch?.[1];
      const thumbUrl = srcMatch?.[1] || fullUrl;
      if (fullUrl) {
        pushImage(fullUrl, thumbUrl, altMatch?.[1] || '', titleMatch?.[1] || '');
      }
    }
  }

  // 2. Fallback / merge with data.json screenshots if screenshot_list missed any
  if (list.length === 0 && Array.isArray(dataJsonScreenshots)) {
    for (const s of dataJsonScreenshots) {
      pushImage(s, s);
    }
  }

  return list;
}

function extractInfoPanel(html) {
  const info = {};
  const panelIdx = html.search(/<div[^>]+id=["']game_info_panel_[^"']*["'][^>]*>/i);
  if (panelIdx < 0) return info;

  const block = extractBalancedElement(html, panelIdx, 'div');
  if (!block) return info;

  // Rating microdata
  const ratingValMatch = block.match(/itemprop=["']ratingValue["'][^>]*content=["']([^"']+)["']/i);
  const ratingCountMatch = block.match(/itemprop=["']ratingCount["'][^>]*content=["']([^"']+)["']/i);
  if (ratingValMatch) info.ratingValue = parseFloat(ratingValMatch[1]) || null;
  if (ratingCountMatch) info.ratingCount = parseInt(ratingCountMatch[1], 10) || 0;

  const rowRegex = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
  let m;
  while ((m = rowRegex.exec(block)) !== null) {
    const cells = [...m[1].matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => c[1]);
    if (cells.length < 2) continue;
    const key = stripTags(cells[0]).toLowerCase();
    const valText = stripTags(cells[1]);
    if (!key || !valText) continue;

    if (key === 'status') info.status = valText;
    else if (key === 'genre') info.genre = valText;
    else if (key === 'made with') info.madeWith = valText;
    else if (key === 'platforms') info.platforms = valText;
    else if (key.includes('license')) info.license = valText;
    else if (key === 'published' || key === 'release date') info.releaseDate = valText;
    else if (key === 'updated') info.updatedDate = valText;
    else if (key === 'author') {
      info.authorName = valText;
      const authorLink = cells[1].match(/\bhref=["']([^"']+)["']/i);
      if (authorLink) info.authorUrl = decodeHtmlEntities(authorLink[1]);
    } else if (key === 'tags') {
      info.panelTags = valText
        .split(/,\s*/)
        .map((t) => t.trim())
        .filter(Boolean);
    }
  }

  return info;
}

function extractUploads(html) {
  const files = [];
  const uploadsIdx = html.search(/<div[^>]+class=["'][^"']*\buploads\b[^"']*["'][^>]*>/i);
  if (uploadsIdx < 0) return files;

  const block = extractBalancedElement(html, uploadsIdx, 'div');
  if (!block) return files;

  const uploadRegex = /<div[^>]+class=["'][^"']*\bupload_name\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi;
  let m;
  while ((m = uploadRegex.exec(block)) !== null) {
    const inner = m[1];
    const nameMatch = inner.match(/<strong[^>]+class=["'][^"']*\bname\b[^"']*["'][^>]*>([\s\S]*?)<\/strong>/i);
    const sizeMatch = inner.match(/<span[^>]+class=["'][^"']*\bfile_size\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i);
    const name = stripTags(nameMatch?.[1] || '');
    const size = stripTags(sizeMatch?.[1] || '');
    if (name) {
      files.push({ name, size });
    }
  }

  return files.slice(0, 30);
}

function extractBanner(html) {
  const headerIdx = html.search(/<div[^>]+class=["'][^"']*\bheader_widget\b[^"']*["'][^>]*>/i);
  if (headerIdx < 0) return '';
  const block = extractBalancedElement(html, headerIdx, 'div');
  const imgMatch = block.match(/<img[^>]+src=["']([^"']+)["']/i);
  return imgMatch ? decodeHtmlEntities(imgMatch[1]).trim() : '';
}

function extractVideoEmbed(html) {
  const vidIdx = html.search(/<div[^>]+class=["'][^"']*\bvideo_embed\b[^"']*["'][^>]*>/i);
  if (vidIdx < 0) return '';
  const block = extractBalancedElement(html, vidIdx, 'div');
  const iframeMatch = block.match(/<iframe[^>]+src=["']([^"']+)["']/i);
  if (iframeMatch) {
    const src = decodeHtmlEntities(iframeMatch[1]).trim();
    if (/^https?:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com|player\.vimeo\.com)\//i.test(src)) {
      return src;
    }
  }
  const ytMatch = block.match(/https?:\/\/(?:www\.)?(?:youtube\.com\/embed\/|youtu\.be\/)([a-zA-Z0-9_-]{6,})/i);
  if (ytMatch) {
    return `https://www.youtube.com/embed/${ytMatch[1]}`;
  }
  return '';
}

async function fetchWithTimeout(url, accept) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: accept,
        'Accept-Language': 'en-US,en;q=0.9',
      },
      redirect: 'follow',
      signal: controller.signal,
      cache: 'no-store',
    });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetch and parse an itch.io asset pack page into Silverbyte GameAsset fields.
 */
export async function scrapeItchPage(rawUrl) {
  const cleanUrl = normalizeItchUrl(rawUrl);

  const [jsonRes, htmlRes] = await Promise.allSettled([
    fetchWithTimeout(`${cleanUrl}/data.json`, 'application/json'),
    fetchWithTimeout(cleanUrl, 'text/html,application/xhtml+xml'),
  ]);

  let dataJson = null;
  if (jsonRes.status === 'fulfilled' && jsonRes.value.ok) {
    try {
      dataJson = await jsonRes.value.json();
    } catch {
      dataJson = null;
    }
  }

  let html = '';
  if (htmlRes.status === 'fulfilled' && htmlRes.value.ok) {
    html = await htmlRes.value.text();
  }

  if (!dataJson && !html) {
    const status =
      htmlRes.status === 'fulfilled'
        ? htmlRes.value.status
        : jsonRes.status === 'fulfilled'
        ? jsonRes.value.status
        : 'network error';
    throw new Error(`Could not fetch itch.io page (${status}). Make sure the page is public.`);
  }

  // Title
  const ogTitle = getMetaContent(html, 'property', 'og:title');
  const h1Match = html.match(/<h1[^>]+class=["'][^"']*\bgame_title\b[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i);
  const titleTagMatch = html.match(/<title>([\s\S]*?)<\/title>/i);
  const rawTitle =
    dataJson?.title ||
    stripTags(h1Match?.[1] || '') ||
    ogTitle.replace(/\s+by\s+[^|]+$/i, '') ||
    stripTags(titleTagMatch?.[1] || '').replace(/\s+by\s+.*$/i, '');
  const title = String(rawTitle || '').trim();

  if (!title) {
    throw new Error('Could not read the asset pack title from that itch.io URL.');
  }

  // Description (formatted HTML + plain text)
  const descIdx = html.search(/<div[^>]+class=["'][^"']*\bformatted_description\b[^"']*["'][^>]*>/i);
  const rawDescHtml = descIdx >= 0 ? extractBalancedElement(html, descIdx, 'div') : '';
  const richHtml = sanitizeItchHtml(rawDescHtml);
  const details = stripTags(rawDescHtml);

  // Summary
  const ogDesc =
    getMetaContent(html, 'property', 'og:description') ||
    getMetaContent(html, 'name', 'description');
  const firstParagraph = details.split(/\n{2,}/)[0] || '';
  const summary = (ogDesc || firstParagraph).slice(0, 260).trim();

  // Cover / Thumbnail (prefer high-res og:image over 315x250 cover_image)
  const ogImage =
    getMetaContent(html, 'property', 'og:image') ||
    getMetaContent(html, 'name', 'twitter:image');
  const thumbnailUrl = ogImage || dataJson?.cover_image || '';
  const bannerUrl = extractBanner(html);

  // Screenshots gallery
  const gallery = extractScreenshots(html, dataJson?.screenshots || []);

  // Info panel metadata & uploads
  const infoPanel = extractInfoPanel(html);
  const files = extractUploads(html);
  const videoEmbedUrl = extractVideoEmbed(html);

  // Pricing & sale detection
  const rawPrice = dataJson?.price || '';
  const priceNum = parsePriceNumber(rawPrice);
  const isPaid = priceNum > 0;
  const pricing = isPaid ? 'PAID' : 'FREE';
  const priceLabel = isPaid ? rawPrice.trim() : 'Free';

  const originalPrice = dataJson?.original_price || '';
  const salePercent =
    dataJson?.sale?.rate != null
      ? Math.round(Number(dataJson.sale.rate))
      : originalPrice && isPaid && parsePriceNumber(originalPrice) > priceNum
      ? Math.round((1 - priceNum / parsePriceNumber(originalPrice)) * 100)
      : null;

  // Tags (deduplicate slug vs display label, preferring human-readable info panel labels)
  const tagMap = new Map();
  const normTag = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, '');
  for (const t of infoPanel.panelTags || []) {
    const clean = String(t || '').trim();
    if (clean) tagMap.set(normTag(clean), clean);
  }
  for (const t of dataJson?.tags || []) {
    const clean = String(t || '').trim();
    const key = normTag(clean);
    if (clean && !tagMap.has(key)) {
      tagMap.set(key, clean.replace(/-/g, ' '));
    }
  }
  const tagList = [...tagMap.values()];
  const tags = tagList.join(', ');

  // Category inference
  const category = inferCategory({
    tags: tagList,
    title,
    summary,
    genre: infoPanel.genre || '',
  });

  // Author
  const firstAuthor = Array.isArray(dataJson?.authors) ? dataJson.authors[0] : null;
  const authorName = firstAuthor?.name || infoPanel.authorName || '';
  const authorUrl = firstAuthor?.url || infoPanel.authorUrl || '';

  // Version hint from uploaded file names if present (e.g. "v1.2")
  let version = '1.0';
  for (const f of files) {
    const vm = f.name.match(/\bv(\d+(?:\.\d+){0,2})\b/i);
    if (vm) {
      version = vm[1];
      break;
    }
  }

  const itchMeta = {
    itchId: dataJson?.id || null,
    sourceUrl: dataJson?.links?.self || cleanUrl,
    authorName,
    authorUrl,
    ratingValue: infoPanel.ratingValue || null,
    ratingCount: infoPanel.ratingCount || 0,
    status: infoPanel.status || '',
    genre: infoPanel.genre || '',
    madeWith: infoPanel.madeWith || '',
    platforms: infoPanel.platforms || '',
    releaseDate: infoPanel.releaseDate || '',
    updatedDate: infoPanel.updatedDate || '',
    originalPrice: originalPrice || '',
    salePercent,
    suggestedPrice: dataJson?.suggested_price || '',
    files,
    videoEmbedUrl,
    syncedAt: new Date().toISOString(),
  };

  return {
    title,
    category,
    pricing,
    priceLabel,
    summary,
    details,
    richHtml,
    tags,
    version,
    license: infoPanel.license || '',
    thumbnailUrl,
    bannerUrl,
    gallery,
    itchMeta,
    deliveryType: 'EXTERNAL_URL',
    externalUrl: itchMeta.sourceUrl,
  };
}

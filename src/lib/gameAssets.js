import { isR2StorageConfigured, publicUrlFor, toR2Key } from '@/lib/r2Storage';

export const ASSET_CATEGORIES = [
  '2D',
  '3D',
  'UI',
  'Plugins',
  'AI Agent Skills',
  'Game Templates',
  'Audio',
  'Shaders',
  'Other',
];

export const VALID_ASSET_CATEGORIES = new Set(ASSET_CATEGORIES);

export function slugifyAsset(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function parseJsonSafe(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'object') return raw;
  try {
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

export function normalizeGalleryInput(input) {
  const arr = Array.isArray(input) ? input : parseJsonSafe(input, []);
  if (!Array.isArray(arr)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of arr) {
    const url = typeof item === 'string' ? item.trim() : String(item?.url || '').trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    clean.push({
      url,
      thumbUrl: typeof item === 'object' && item?.thumbUrl ? String(item.thumbUrl).trim() : url,
      alt: typeof item === 'object' && item?.alt ? String(item.alt).trim() : '',
      caption: typeof item === 'object' && item?.caption ? String(item.caption).trim() : '',
    });
  }
  return clean.slice(0, 40);
}

export function normalizeItchMetaInput(input) {
  const obj = typeof input === 'object' && input !== null ? input : parseJsonSafe(input, {});
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  return obj;
}

export function serializeGameAsset(asset) {
  if (!asset) return null;

  let downloadUrl = asset.externalUrl || '';
  if (asset.deliveryType === 'R2_UPLOAD' && asset.filePath) {
    if (/^https?:\/\//i.test(asset.filePath)) {
      downloadUrl = asset.filePath;
    } else if (isR2StorageConfigured()) {
      const key = toR2Key(asset.filePath) || asset.filePath;
      downloadUrl = publicUrlFor(key);
    } else {
      downloadUrl = asset.filePath;
    }
  }

  const gallery = normalizeGalleryInput(asset.galleryJson);
  const itchMeta = normalizeItchMetaInput(asset.itchMetaJson);

  return {
    ...asset,
    downloadUrl,
    pageUrl: `/assets-store/${asset.slug}`,
    gallery,
    itchMeta,
  };
}

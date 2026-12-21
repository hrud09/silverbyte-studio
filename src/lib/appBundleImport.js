import JSZip from 'jszip';

const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|svg)$/i;
const BUILD_EXT_RE = /\.(apk|aab)$/i;

function mimeFromName(name) {
  const lower = (name || '').toLowerCase();
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.gif')) return 'image/gif';
  if (lower.endsWith('.svg')) return 'image/svg+xml';
  if (lower.endsWith('.apk')) return 'application/vnd.android.package-archive';
  if (lower.endsWith('.aab')) return 'application/octet-stream';
  return 'application/octet-stream';
}

function stripMacJunk(path) {
  return path.startsWith('__MACOSX/') || path.split('/').some((seg) => seg.startsWith('._') || seg === '.DS_Store');
}

function stripCommonRoot(entries) {
  const nonEmpty = entries.filter((e) => !e.dir && !stripMacJunk(e.name));
  if (nonEmpty.length === 0) return { entries: [], prefix: '' };

  const firstSegs = new Set(nonEmpty.map((e) => e.name.split('/')[0]));
  const allNested = nonEmpty.every((e) => e.name.includes('/'));
  const prefix = firstSegs.size === 1 && allNested ? `${[...firstSegs][0]}/` : '';

  return {
    entries: nonEmpty.map((e) => ({
      entry: e,
      relPath: prefix ? e.name.slice(prefix.length) : e.name,
    })),
    prefix,
  };
}

async function entryToFile(entry, fileName) {
  const blob = await entry.async('blob');
  return new File([blob], fileName, { type: mimeFromName(fileName) });
}

/**
 * Parse a .json manifest or a .zip app bundle into structured metadata + File objects.
 *
 * Supported .zip structure (at root or inside a single wrapper folder):
 *   manifest.json          (required)
 *   icon.png / icon.webp   (optional)
 *   feature.png / ...      (optional)
 *   screenshots/*.png      (optional, sorted alphabetically, max 8)
 *   *.apk / *.aab          (optional, or path specified in manifest.release.file)
 *   privacy.md / .txt      (optional, overrides if manifest.privacyPolicyContent is empty)
 */
export async function parseAppBundle(file) {
  if (!file) throw new Error('No file selected.');

  const lowerName = file.name.toLowerCase();

  if (lowerName.endsWith('.json')) {
    const text = await file.text();
    let manifest;
    try {
      manifest = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON file. Could not parse manifest.');
    }
    return {
      manifest,
      iconFile: null,
      featureFile: null,
      screenshotFiles: [],
      buildFile: null,
      privacyText: null,
    };
  }

  if (!lowerName.endsWith('.zip')) {
    throw new Error('Please upload a .zip app bundle or a .json manifest file.');
  }

  const zip = await JSZip.loadAsync(file);
  const { entries } = stripCommonRoot(Object.values(zip.files));

  const manifestItem =
    entries.find((e) => e.relPath.toLowerCase() === 'manifest.json') ||
    entries.find((e) => e.relPath.toLowerCase().endsWith('.json') && !e.relPath.includes('/'));

  if (!manifestItem) {
    throw new Error('Bundle is missing manifest.json at the root.');
  }

  let manifest;
  try {
    manifest = JSON.parse(await manifestItem.entry.async('text'));
  } catch {
    throw new Error('manifest.json inside the bundle is not valid JSON.');
  }

  const iconItem = entries.find(
    (e) => !e.relPath.includes('/') && /^icon\./i.test(e.relPath) && IMAGE_EXT_RE.test(e.relPath)
  );
  const featureItem = entries.find(
    (e) => !e.relPath.includes('/') && /^feature\./i.test(e.relPath) && IMAGE_EXT_RE.test(e.relPath)
  );
  const screenshotItems = entries
    .filter((e) => /^screenshots\/[^/]+$/i.test(e.relPath) && IMAGE_EXT_RE.test(e.relPath))
    .sort((a, b) => a.relPath.localeCompare(b.relPath, undefined, { numeric: true }))
    .slice(0, 8);

  const explicitBuildPath = manifest?.release?.file?.toLowerCase();
  const buildItem =
    (explicitBuildPath && entries.find((e) => e.relPath.toLowerCase() === explicitBuildPath)) ||
    entries.find((e) => BUILD_EXT_RE.test(e.relPath));

  const privacyItem = entries.find(
    (e) => !e.relPath.includes('/') && /^privacy\.(md|markdown|txt|html?)$/i.test(e.relPath)
  );

  const [iconFile, featureFile, screenshotFiles, buildFile, privacyText] = await Promise.all([
    iconItem ? entryToFile(iconItem.entry, iconItem.relPath.split('/').pop()) : null,
    featureItem ? entryToFile(featureItem.entry, featureItem.relPath.split('/').pop()) : null,
    Promise.all(screenshotItems.map((s) => entryToFile(s.entry, s.relPath.split('/').pop()))),
    buildItem ? entryToFile(buildItem.entry, buildItem.relPath.split('/').pop()) : null,
    privacyItem ? privacyItem.entry.async('text') : null,
  ]);

  return {
    manifest,
    iconFile,
    featureFile,
    screenshotFiles,
    buildFile,
    privacyText,
  };
}

/**
 * Resolve a category ID from a manifest's `categoryId` or `category` (slug or name).
 */
export function resolveCategoryId(manifest, categories = []) {
  if (!manifest || !Array.isArray(categories) || categories.length === 0) return '';
  if (manifest.categoryId) {
    const byId = categories.find((c) => c.id === manifest.categoryId);
    if (byId) return byId.id;
  }
  const needle = (manifest.category || '').trim().toLowerCase();
  if (!needle) return '';
  const match = categories.find(
    (c) =>
      c.slug?.toLowerCase() === needle ||
      c.name?.toLowerCase() === needle ||
      c.name?.toLowerCase().includes(needle)
  );
  return match ? match.id : '';
}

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

export const AI_BUNDLE_PROMPT = `Inspect this app project (README, package.json, build.gradle/AndroidManifest.xml, pubspec.yaml, source code, changelog, privacy policy, etc.) and generate a SilverByte App Store Quick Import .zip bundle containing all text-based metadata and release details.

Do NOT include any images (no icon, feature graphic, or screenshots) — I will upload those manually.

### Output Requirements
Create a zip file named \`<app-slug>-store-bundle.zip\` in the project root containing:
1. \`manifest.json\` (required, at the root of the zip)
2. \`privacy.md\` (optional, at the root of the zip — include if a privacy policy exists or should be generated in Markdown; otherwise leave \`privacyPolicyContent\` in \`manifest.json\`)
3. Optional: if a release \`.apk\` or \`.aab\` already exists in the project, you may include it and reference its path in \`release.file\`; otherwise omit it.

### \`manifest.json\` Schema & Rules
Populate every field accurately based on the codebase. Omit or leave empty string \`""\` for optional URLs/fields that don't apply.

\`\`\`json
{
  "name": "App Display Name",
  "slug": "app-url-slug",
  "packageId": "com.example.app",
  "shortDescription": "Punchy 1-line summary (STRICT MAX 80 characters)",
  "fullDescription": "Full store description with features, highlights, and usage details. Plain text or Markdown with line breaks.",

  "developerType": "SILVER_BYTE",
  "developerName": "SilverByte Studio",
  "developerWebsite": "",
  "developerEmail": "",
  "developerDetails": "",

  "appType": "NORMAL",
  "modDetails": "",

  "category": "Tools",
  "tags": ["tag1", "tag2", "tag3"],

  "status": "DRAFT",
  "featured": false,
  "featuredOrder": 0,
  "showInPortfolio": true,

  "website": "",
  "supportUrl": "",
  "privacyPolicyUrl": "",
  "privacyPolicyFormat": "markdown",
  "playStoreUrl": "",
  "playStoreWebUrl": "",
  "webAppUrl": "",

  "isTesting": false,
  "testingTrack": "CLOSED_TESTING",
  "testingInstructions": "",

  "release": {
    "versionName": "1.0.0",
    "versionCode": 1,
    "platform": "Android",
    "minOsVersion": "Android 7.0",
    "status": "PUBLISHED",
    "changelog": "- Initial release\\n- Key features included"
  }
}
\`\`\`

### Field Constraints
- \`shortDescription\`: Must be **80 characters or fewer** (the importer truncates anything longer).
- \`slug\`: Lowercase kebab-case (e.g., \`my-cool-app\`).
- \`developerType\`: Must be \`"SILVER_BYTE"\` or \`"OTHER"\`.
- \`appType\`: Must be \`"NORMAL"\` or \`"MOD"\` (fill \`modDetails\` only if \`"MOD"\`).
- \`category\`: Category name or slug (e.g., \`"Games"\`, \`"Tools"\`, \`"Productivity"\`, \`"Utilities"\`).
- \`tags\`: Array of concise lowercase strings (3–8 relevant tags).
- \`status\`: \`"DRAFT"\`, \`"PUBLISHED"\`, or \`"ARCHIVED"\` (default to \`"DRAFT"\` so I can review and upload images before publishing).
- \`privacyPolicyFormat\`: \`"markdown"\`, \`"html"\`, or \`"text"\`. If you include \`privacy.md\` in the zip, you do not need \`privacyPolicyContent\` in \`manifest.json\`.
- \`testingTrack\`: \`"CLOSED_TESTING"\`, \`"OPEN_TESTING"\`, or \`"INTERNAL_TESTING"\` (only relevant if \`isTesting\` is \`true\`).
- \`release.versionCode\`: Integer (e.g., \`1\`, \`102\`).
- \`release.status\`: \`"PUBLISHED"\` or \`"DRAFT"\`.

### Verification Before Finishing
1. Validate that \`manifest.json\` is valid JSON.
2. Confirm \`shortDescription\` is <= 80 characters.
3. Zip \`manifest.json\` (and \`privacy.md\` if created) cleanly without \`__MACOSX\` or \`.DS_Store\` junk files.
4. Print the path to the generated \`.zip\` file and a brief summary of the extracted fields.`;


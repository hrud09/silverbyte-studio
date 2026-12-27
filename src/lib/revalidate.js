import { revalidatePath, revalidateTag } from 'next/cache';

/**
 * Central cache invalidation helpers called by admin mutation routes.
 * Uses Next.js 16 two-argument revalidateTag(tag, 'max') plus path revalidation
 * so public pages serve from CDN/ISR cache 99.9% of the time while admin edits
 * take effect immediately.
 */

function safeRevalidateTag(tag) {
  try {
    revalidateTag(tag, 'max');
  } catch (err) {
    console.warn(`[revalidate] Failed to revalidate tag "${tag}":`, err?.message || err);
  }
}

function safeRevalidatePath(path, type) {
  try {
    revalidatePath(path, type);
  } catch (err) {
    console.warn(`[revalidate] Failed to revalidate path "${path}":`, err?.message || err);
  }
}

export function revalidatePortfolio() {
  safeRevalidateTag('portfolio');
  safeRevalidatePath('/');
  safeRevalidatePath('/play');
  safeRevalidatePath('/appstore', 'layout');
  safeRevalidatePath('/assets-store', 'layout');
}

export function revalidateStore(slug = null) {
  safeRevalidateTag('store-apps');
  safeRevalidateTag('store-categories');
  safeRevalidateTag('portfolio');
  safeRevalidatePath('/appstore');
  safeRevalidatePath('/search');
  safeRevalidatePath('/category/[slug]', 'page');
  if (slug) {
    safeRevalidateTag(`app-${slug}`);
    safeRevalidatePath(`/apps/${slug}`);
  } else {
    safeRevalidatePath('/apps/[slug]', 'page');
  }
}

export function revalidateAssetsStore(slug = null) {
  safeRevalidateTag('assets-store');
  safeRevalidatePath('/assets-store');
  if (slug) {
    safeRevalidateTag(`asset-${slug}`);
    safeRevalidatePath(`/assets-store/${slug}`);
  } else {
    safeRevalidatePath('/assets-store/[slug]', 'page');
  }
}

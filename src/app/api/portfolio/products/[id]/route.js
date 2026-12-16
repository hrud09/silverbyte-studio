import { apiResponse, apiError } from '@/lib/utils';
import { requireAuth } from '@/lib/auth';
import { getPortfolioData, savePortfolioData } from '@/lib/portfolio';
import { deleteFile } from '@/lib/storage';

export const dynamic = 'force-dynamic';

// Images bundled with the site live under public/assets and are not ours to delete at runtime.
const isCloudRef = (ref) => typeof ref === 'string' && ref.trim() !== '' && !/^\/?assets\//.test(ref);

async function loadProduct(params) {
  const { id } = await params;
  // Store-derived products are managed from the App Store admin, not here.
  const data = await getPortfolioData({ includeStore: false });
  const index = (data.products || []).findIndex((p) => p.id === id);
  return { id, data, index };
}

/** PATCH { published: boolean } — publish or unpublish a product. */
export async function PATCH(request, { params }) {
  try {
    if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);
    const { published } = await request.json();
    if (typeof published !== 'boolean') return apiError('"published" must be true or false', 400);

    const { id, data, index } = await loadProduct(params);
    if (index === -1) return apiError(`Product "${id}" not found`, 404);

    const products = [...data.products];
    products[index] = { ...products[index], published };
    const saved = await savePortfolioData({ ...data, products });
    return apiResponse(saved);
  } catch (error) {
    console.error('Error updating portfolio product:', error);
    return apiError(error.message || 'Failed to update product', 500);
  }
}

/** DELETE — remove the product from the portfolio and its images from cloud storage. */
export async function DELETE(request, { params }) {
  try {
    if (!(await requireAuth())) return apiError('Unauthorized: Admin login required', 401);

    const { id, data, index } = await loadProduct(params);
    if (index === -1) return apiError(`Product "${id}" not found`, 404);

    const product = data.products[index];
    const products = data.products.filter((_, i) => i !== index);
    const saved = await savePortfolioData({ ...data, products });

    // The database is the source of truth; file cleanup is best-effort afterwards.
    const refs = [product.icon, product.banner].filter(isCloudRef);
    const results = await Promise.all(
      refs.map((ref) =>
        deleteFile(ref).catch((e) => {
          console.warn(`Could not delete stored file ${ref}:`, e.message);
          return false;
        })
      )
    );
    const failedFiles = refs.filter((_, i) => !results[i]);

    return apiResponse({ portfolio: saved, deletedFiles: refs.length - failedFiles.length, failedFiles });
  } catch (error) {
    console.error('Error deleting portfolio product:', error);
    return apiError(error.message || 'Failed to delete product', 500);
  }
}

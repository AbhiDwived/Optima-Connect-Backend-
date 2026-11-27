import mongoose, { FilterQuery } from 'mongoose';
import { IPageContent } from './pageContent.interface';
import { PageContent } from './pageContent.model';
import { httpCacheStore } from '../../../middlewares/httpCache';
import { triggerOnDemandRevalidation } from '../../../utils/revalidation';

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Upserts dynamic page content and SEO metadata for a specific route.
 * Normalizes route path, excludes immutable _id, provides fallback slug,
 * validates FAQs, and immediately flushes HTTP in-memory caches.
 *
 * @param payload - Partial page content fields (must include route)
 * @returns The updated or newly created PageContent document
 */
const upsertPageContentIntoDb = async (payload: Partial<IPageContent>) => {
  if (!payload.route) {
    throw new Error('Route is required');
  }

  const rawRoute = payload.route.trim();
  const cleanRoute = rawRoute.startsWith('/') ? rawRoute : `/${rawRoute}`;
  const slug = (payload.slug?.trim() || cleanRoute.replace(/^\/(category|stores|product|brand)\/?/, '').replace(/^\//, '') || cleanRoute).toLowerCase();

  // Strip _id to prevent MongoDB immutable field modification conflict
  const { _id, ...updateData } = payload;
  updateData.route = cleanRoute;
  updateData.slug = slug;

  // Clean and ensure valid IDs on FAQ sub-items
  if (Array.isArray(updateData.faqs)) {
    updateData.faqs = updateData.faqs
      .filter((f) => f && (f.question || f.answer))
      .map((f, i) => ({
        id: f.id || `faq-${Date.now()}-${i}`,
        question: f.question ? String(f.question).trim() : '',
        answer: f.answer ? String(f.answer).trim() : '',
      }));
  }

  const result = await PageContent.findOneAndUpdate(
    { route: cleanRoute },
    { $set: updateData },
    { upsert: true, new: true, runValidators: true }
  );

  // Invalidate in-memory caches across both module paths immediately
  try {
    httpCacheStore.deleteByPrefix('GET:/api/page-content');
    httpCacheStore.deleteByPrefix('GET:/api/marketing/page-content');
  } catch {}

  // Trigger on-demand ISR revalidation and Cloudflare purge for storefront
  try {
    triggerOnDemandRevalidation({
      paths: [cleanRoute],
      tags: [
        `page-content-${cleanRoute}`,
        `store-page-content-${slug}`,
        `category-page-content-${slug}`,
        `brand-content-${slug}`,
      ],
      source: 'upsertPageContentIntoDb',
    }).catch(() => {});
  } catch {}

  return result;
};

/**
 * Resolves page content by route using robust slug, path, and trailing-slash normalization.
 * Matches multiple route variations to handle trailing slashes, leading slashes,
 * and canonical category prefixes (e.g., matching '/power-tools' to '/category/power-tools').
 *
 * @param route - Raw URL route path or slug parameter
 * @returns Matching PageContent document or null if not configured
 */
const getPageContentByRouteFromDb = async (route: string) => {
  if (!route) return null;
  const decoded = decodeURIComponent(route.trim()).trim();
  const withoutTrailingSlash = decoded.replace(/\/+$/, '') || '/';
  const cleanRoute = withoutTrailingSlash.startsWith('/') ? withoutTrailingSlash : `/${withoutTrailingSlash}`;
  const withoutSlash = cleanRoute.replace(/^\//, '');
  const bareSlug = cleanRoute.replace(/^\/(category|stores|product|brand)\/?/, '').replace(/^\//, '');

  const result = await PageContent.findOne({
    $or: [
      { route: cleanRoute },
      { route: withoutSlash },
      { route: `${cleanRoute}/` },
      { route: `/brand/${bareSlug}` },
      { route: `/category/${bareSlug}` },
      { route: `/stores/${bareSlug}` },
      { route: `/${bareSlug}` },
      { route: bareSlug },
      { slug: cleanRoute },
      { slug: withoutSlash },
      { slug: bareSlug },
      { slug: `/brand/${bareSlug}` },
      { slug: `/category/${bareSlug}` },
      { slug: `/stores/${bareSlug}` },
    ],
  });
  return result;
};

/**
 * Retrieves page content documents matching admin filters.
 * Safely escapes regex special characters in searchTerm to prevent MongoServerError crash.
 *
 * @param filters - Query filters (contentType, status, searchTerm)
 * @returns Array of PageContent documents ordered newest first
 */
const getAllPageContentsFromDb = async (filters: Record<string, unknown> = {}) => {
  const query: FilterQuery<IPageContent> = {};
  if (filters.contentType) {
    query.contentType = filters.contentType;
  }
  if (filters.status) {
    query.status = filters.status;
  }
  if (filters.searchTerm && typeof filters.searchTerm === 'string' && filters.searchTerm.trim()) {
    const escaped = escapeRegex(filters.searchTerm.trim());
    query.$or = [
      { route: { $regex: escaped, $options: 'i' } },
      { slug: { $regex: escaped, $options: 'i' } },
      { metaTitle: { $regex: escaped, $options: 'i' } },
    ];
  }

  const result = await PageContent.find(query).sort({ updatedAt: -1 });
  return result;
};

/**
 * Deletes page content from the database by resolving either an ObjectId or a route/slug string.
 * Decodes URL parameters and verifies multiple slug combinations to guarantee clean deletion.
 * Immediately purges matching HTTP in-memory caches.
 *
 * @param idOrRoute - MongoDB ObjectId or URL path string
 * @returns The deleted document or null
 */
const deletePageContentFromDb = async (idOrRoute: string) => {
  if (!idOrRoute) return null;
  const decoded = decodeURIComponent(idOrRoute.trim()).trim();
  const cleanRoute = decoded.startsWith('/') ? decoded : `/${decoded}`;
  const withoutSlash = cleanRoute.replace(/^\//, '');
  const bareSlug = cleanRoute.replace(/^\/(category|stores|product|brand)\/?/, '').replace(/^\//, '');

  const isObjectId = mongoose.Types.ObjectId.isValid(decoded);

  const query: FilterQuery<IPageContent> = {
    $or: [
      ...(isObjectId ? [{ _id: decoded }] : []),
      { route: cleanRoute },
      { route: withoutSlash },
      { route: `/brand/${bareSlug}` },
      { route: `/category/${bareSlug}` },
      { route: `/stores/${bareSlug}` },
      { route: `/${bareSlug}` },
      { route: bareSlug },
      { slug: cleanRoute },
      { slug: withoutSlash },
      { slug: bareSlug },
      { slug: `/brand/${bareSlug}` },
      { slug: `/category/${bareSlug}` },
      { slug: `/stores/${bareSlug}` },
    ],
  };

  const result = await PageContent.findOneAndDelete(query);

  // Invalidate in-memory caches across both module paths immediately
  try {
    httpCacheStore.deleteByPrefix('GET:/api/page-content');
    httpCacheStore.deleteByPrefix('GET:/api/marketing/page-content');
  } catch {}

  // Trigger on-demand ISR revalidation and Cloudflare purge for storefront
  try {
    triggerOnDemandRevalidation({
      paths: [cleanRoute],
      tags: [
        `page-content-${cleanRoute}`,
        `store-page-content-${bareSlug}`,
        `category-page-content-${bareSlug}`,
        `brand-content-${bareSlug}`,
      ],
      source: 'deletePageContentFromDb',
    }).catch(() => {});
  } catch {}

  return result;
};

export const PageContentService = {
  upsertPageContentIntoDb,
  getPageContentByRouteFromDb,
  getAllPageContentsFromDb,
  deletePageContentFromDb,
};

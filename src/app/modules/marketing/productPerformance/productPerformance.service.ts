import Product from '../../product/product.model';
import Checkout from '../../checkout/checkout.model';

/**
 * Standard limit for top/bottom ranking leaderboards.
 */
const RANK_LIMIT = 10;

/**
 * Calculates a basic SEO completeness score (0% to 100%) for a product listing.
 * Evaluates three essential on-page merchandising factors:
 * 1. Has assigned brand (+33%)
 * 2. Has at least one product gallery image (+33%)
 * 3. Has a substantive product description of 20+ characters (+34%)
 * 
 * @param p Product fields object
 * @returns Integer score between 0 and 100
 */
const computeSeoScore = (p: { brand?: string; productImages?: string[]; description?: string }): number => {
  let checks = 0;
  if (p.brand) checks += 1;
  if (p.productImages && p.productImages.length > 0) checks += 1;
  if (p.description && p.description.trim().length >= 20) checks += 1;
  return Math.round((checks / 3) * 100);
};

/**
 * Aggregates lifetime sales revenue on a per-product basis across all non-canceled orders.
 * 
 * @returns Map where key is productId string and value is accumulated gross revenue
 */
const getRevenueByProduct = async (): Promise<Map<string, number>> => {
  const orders = await Checkout.find({ status: { $ne: 'Canceled' } }).select('items');
  const revenueByProduct = new Map<string, number>();
  orders.forEach((order) => {
    order.items?.forEach((item) => {
      if (!item.productId) return;
      revenueByProduct.set(
        item.productId,
        (revenueByProduct.get(item.productId) ?? 0) + (item.price ?? 0) * (item.quantity ?? 0)
      );
    });
  });
  return revenueByProduct;
};

/**
 * Evaluates catalog merchandising health and generates product leaderboards.
 * 
 * Computes:
 * - Most viewed and most wishlisted products.
 * - Highest grossing products.
 * - Low-performing products (has views but low cumulative revenue).
 * - Inventory risk analysis:
 *   - lowStock: Inventory at or below configured threshold.
 *   - deadStock: In stock, with fewer than 5 views and zero revenue.
 * 
 * @returns Comprehensive product rankings and inventory risk breakdown
 */
const getRankings = async () => {
  const products = await Product.find({ isDeleted: { $ne: true } }).select(
    'name viewCount wishlistCount stockQuantity lowStockThreshold brand productImages description sellerEmail'
  );
  const revenueByProduct = await getRevenueByProduct();

  const enriched = products.map((p) => ({
    _id: p._id,
    name: p.name,
    viewCount: p.viewCount ?? 0,
    wishlistCount: p.wishlistCount ?? 0,
    stockQuantity: p.stockQuantity ?? 0,
    lowStockThreshold: p.lowStockThreshold,
    revenue: revenueByProduct.get(p._id!.toString()) ?? 0,
    seoScore: computeSeoScore(p),
  }));

  const topBy = <T extends { [key: string]: unknown }>(arr: T[], key: keyof T, limit = RANK_LIMIT) =>
    [...arr].sort((a, b) => (b[key] as number) - (a[key] as number)).slice(0, limit);

  const mostViewed = topBy(enriched, 'viewCount');
  const mostWishlisted = topBy(enriched, 'wishlistCount');
  const highestRevenue = topBy(enriched, 'revenue');
  const lowPerforming = [...enriched]
    .filter((p) => p.viewCount > 0)
    .sort((a, b) => a.viewCount + a.revenue - (b.viewCount + b.revenue))
    .slice(0, RANK_LIMIT);

  const lowStock = enriched.filter(
    (p) => p.lowStockThreshold !== undefined && p.stockQuantity <= p.lowStockThreshold
  );
  const deadStock = enriched.filter((p) => p.viewCount < 5 && p.stockQuantity > 0 && p.revenue === 0);

  return {
    mostViewed,
    mostWishlisted,
    highestRevenue,
    lowPerforming,
    inventoryRisk: { lowStock, deadStock },
    untrackedMetrics: {
      mostShared: null,
      mostCompared: null,
      note: 'Share and compare events are not tracked anywhere in the storefront today — these rankings would require new client-side tracking calls (same M26 event-instrumentation gap), so no fabricated numbers are shown.',
    },
  };
};

/**
 * Computes high-level catalog summaries across all active products.
 * 
 * @returns Object with totalProducts, totalRevenue, lowStockCount, and totalViews
 */
const getSummary = async () => {
  const products = await Product.find({ isDeleted: { $ne: true } }).select(
    'viewCount stockQuantity lowStockThreshold'
  );
  const revenueByProduct = await getRevenueByProduct();
  const totalRevenue = Array.from(revenueByProduct.values()).reduce((sum, v) => sum + v, 0);
  const lowStockCount = products.filter(
    (p) => p.lowStockThreshold !== undefined && (p.stockQuantity ?? 0) <= p.lowStockThreshold
  ).length;

  return {
    totalProducts: products.length,
    totalRevenue,
    lowStockCount,
    totalViews: products.reduce((sum, p) => sum + (p.viewCount ?? 0), 0),
  };
};

export const ProductPerformanceService = {
  getRankings,
  getSummary,
};


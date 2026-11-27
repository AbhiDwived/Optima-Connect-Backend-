import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { MarketplaceSurface } from './marketplaceSeo.model';
import { IMarketplaceSurface } from './marketplaceSeo.interface';
import Product from '../../product/product.model';
import { Inquiry } from '../../inquiry/inquiry.model';
import { ActivityLogService } from '../activityLog/activityLog.service';

/**
 * Registers a new marketplace SEO surface template and records an activity audit entry.
 *
 * @param payload - Surface parameters (type, label, url, indexingStatus, schemaStatus, priority)
 * @param userId - ID of creating user
 * @param userName - Name or email of creating user
 * @returns The newly created MarketplaceSurface document
 */
const createSurface = async (
  payload: Partial<IMarketplaceSurface>,
  userId?: string,
  userName?: string
): Promise<IMarketplaceSurface> => {
  const surface = await MarketplaceSurface.create({ ...payload, createdBy: userId });
  await ActivityLogService.logActivity({
    module: 'marketplace-seo',
    action: 'created',
    entityType: 'marketplaceSurface',
    entityId: surface._id?.toString(),
    summary: `Added marketplace SEO surface "${surface.label}"`,
    actorId: userId,
    actorName: userName,
  });
  return surface;
};

/**
 * Retrieves all tracked marketplace surfaces, optionally filtered by surfaceType.
 *
 * @param filters - Query filters
 * @returns Array of MarketplaceSurface documents ordered newest first
 */
const getAllSurfaces = async (filters: { surfaceType?: string }): Promise<IMarketplaceSurface[]> => {
  const query: Record<string, unknown> = {};
  if (filters.surfaceType) query.surfaceType = filters.surfaceType;
  return await MarketplaceSurface.find(query).sort({ createdAt: -1 });
};

/**
 * Updates an existing marketplace surface configuration.
 *
 * @param id - Surface MongoDB document ID
 * @param payload - Updated surface attributes
 * @returns Updated surface document
 */
const updateSurface = async (id: string, payload: Partial<IMarketplaceSurface>): Promise<IMarketplaceSurface> => {
  const surface = await MarketplaceSurface.findByIdAndUpdate(id, payload, { new: true });
  if (!surface) {
    throw new AppError(httpStatus.NOT_FOUND, 'Marketplace surface not found');
  }
  return surface;
};

/**
 * Deletes a marketplace surface tracking entry.
 *
 * @param id - Surface MongoDB document ID
 */
const deleteSurface = async (id: string): Promise<void> => {
  const surface = await MarketplaceSurface.findByIdAndDelete(id);
  if (!surface) {
    throw new AppError(httpStatus.NOT_FOUND, 'Marketplace surface not found');
  }
};

/**
 * Audits active catalog products for Google Shopping and search indexation data quality:
 * - Flags missing brand attributes (critical for Product Schema.org).
 * - Flags products without productImages.
 * - Flags thin descriptions (< 20 characters).
 * - Calculates stock availability and schema coverage percentage.
 *
 * @returns Product data quality audit report
 */
const getProductDataQuality = async () => {
  const liveProducts = await Product.find({ status: 'active', isDeleted: { $ne: true } }).select(
    'name brand productImages description stockQuantity'
  );

  const total = liveProducts.length;
  const missingBrand = liveProducts.filter((p) => !p.brand).length;
  const missingImages = liveProducts.filter((p) => !p.productImages || p.productImages.length === 0).length;
  const missingDescription = liveProducts.filter((p) => !p.description || p.description.trim().length < 20).length;
  const outOfStock = liveProducts.filter((p) => (p.stockQuantity ?? 0) <= 0).length;

  return {
    totalLiveProducts: total,
    missingBrand,
    missingImages,
    missingDescription,
    outOfStock,
    schemaCoveragePercent: total ? Math.round(((total - missingBrand) / total) * 100) : 0,
    note: 'GTIN/MPN/availability fields do not exist on the Product schema yet, so those specific checks cannot be computed from real data.',
  };
};

/**
 * Aggregates B2B Request For Quote (RFQ) / Inquiry volume from organic and direct traffic:
 * - Counts inquiries across statuses (pending, contacted, resolved).
 * - Identifies top 10 most inquired products via aggregation pipeline.
 *
 * @returns RFQ inquiry statistics and top product leaderboard
 */
const getRfqStats = async () => {
  const [total, pending, contacted, resolved] = await Promise.all([
    Inquiry.countDocuments(),
    Inquiry.countDocuments({ status: 'pending' }),
    Inquiry.countDocuments({ status: 'contacted' }),
    Inquiry.countDocuments({ status: 'resolved' }),
  ]);

  const topProductsAgg = await Inquiry.aggregate([
    { $group: { _id: '$productId', productName: { $first: '$productName' }, submissions: { $sum: 1 } } },
    { $sort: { submissions: -1 } },
    { $limit: 10 },
  ]);

  return {
    total,
    byStatus: { pending, contacted, resolved },
    topProducts: topProductsAgg.map((p) => ({
      productId: p._id,
      productName: p.productName,
      submissions: p.submissions,
    })),
  };
};

/**
 * Computes high-level marketplace SEO summary KPIs:
 * - Category indexation coverage (indexed vs total category templates)
 * - Product Schema.org compliance percentage
 * - Total RFQ submissions driving marketplace revenue
 *
 * @returns Summary metrics object
 */
const getSummary = async () => {
  const [surfaces, productQuality, rfq] = await Promise.all([
    MarketplaceSurface.find(),
    getProductDataQuality(),
    getRfqStats(),
  ]);
  const indexedCategories = surfaces.filter((s) => s.surfaceType === 'category' && s.indexingStatus === 'indexed').length;
  const totalCategories = surfaces.filter((s) => s.surfaceType === 'category').length;

  return {
    indexedCategories,
    totalCategories,
    schemaCoveragePercent: productQuality.schemaCoveragePercent,
    rfqSubmissions: rfq.total,
  };
};

export const MarketplaceSeoService = {
  createSurface,
  getAllSurfaces,
  updateSurface,
  deleteSurface,
  getProductDataQuality,
  getRfqStats,
  getSummary,
};


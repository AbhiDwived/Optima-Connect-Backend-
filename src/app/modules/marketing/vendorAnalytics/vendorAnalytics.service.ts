import Product from '../../product/product.model';
import Checkout from '../../checkout/checkout.model';
import { Inquiry } from '../../inquiry/inquiry.model';
import { VendorScoreWeights } from './vendorAnalytics.model';
import { IVendorMetric, IVendorScoreWeights } from './vendorAnalytics.interface';

/**
 * Retrieves the currently active algorithmic weights for vendor growth scoring.
 * Creates and returns default weights if none exist in the database.
 * 
 * @returns Weights configuration document
 */
const getWeights = async (): Promise<IVendorScoreWeights> => {
  const existing = await VendorScoreWeights.findOne();
  if (existing) return existing;
  return await VendorScoreWeights.create({});
};

/**
 * Updates or persists custom weights for the vendor growth algorithm.
 * 
 * @param payload Partial weights object to apply
 * @returns The updated weights document
 */
const updateWeights = async (payload: Partial<IVendorScoreWeights>): Promise<IVendorScoreWeights> => {
  const existing = await VendorScoreWeights.findOne();
  if (existing) {
    Object.assign(existing, payload);
    await existing.save();
    return existing;
  }
  return await VendorScoreWeights.create(payload);
};

/**
 * Standard Min-Max feature normalizer mapping arbitrary numerical values into a 0.0 to 1.0 scale.
 * 
 * @param value Raw metric value
 * @param min Minimum value in the dataset
 * @param max Maximum value in the dataset
 * @returns Normalized scalar between 0.0 and 1.0
 */
const normalize = (value: number, min: number, max: number): number => {
  if (max === min) return value > 0 ? 1 : 0;
  return (value - min) / (max - min);
};

/**
 * Computes individual performance metrics and algorithmic growth scores across all platform vendors.
 * 
 * Evaluation Procedure:
 * 1. Catalogs all active products to index product counts and view totals per seller.
 * 2. Cross-references orders within optional date bounds to aggregate seller revenue and order counts.
 * 3. Aggregates customer RFQ/inquiry volume linked to each seller's catalog items.
 * 4. Determines maximum values for revenue, impressions, inquiries, and conversion rates across the dataset.
 * 5. Applies min-max normalization to each dimension and multiplies by configured weights.
 * 6. Generates a composite 0-100 Vendor Growth Score and sorts merchants descending.
 * 
 * @param from Optional start date ISO string
 * @param to Optional end date ISO string
 * @returns Sorted array of vendor metrics with composite growth scores
 */
const getVendorAnalytics = async (from?: string, to?: string): Promise<IVendorMetric[]> => {
  const productIdToSellerEmail = new Map<string, string>();
  const productsBySeller = new Map<string, { name: string; productCount: number; views: number }>();

  const allProducts = await Product.find({ isDeleted: { $ne: true } }).select('sellerEmail sellerName viewCount');
  allProducts.forEach((p) => {
    if (!p.sellerEmail) return;
    productIdToSellerEmail.set(p._id!.toString(), p.sellerEmail);
    const entry = productsBySeller.get(p.sellerEmail) ?? { name: p.sellerName ?? p.sellerEmail, productCount: 0, views: 0 };
    entry.productCount += 1;
    entry.views += p.viewCount ?? 0;
    productsBySeller.set(p.sellerEmail, entry);
  });

  const dateQuery =
    from || to
      ? { orderDate: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) } }
      : {};
  const orders = await Checkout.find({ status: { $ne: 'Canceled' }, ...dateQuery }).select('items');

  const revenueBySeller = new Map<string, { revenue: number; orderCount: number }>();
  orders.forEach((order) => {
    order.items?.forEach((item) => {
      if (!item.sellerEmail) return;
      const entry = revenueBySeller.get(item.sellerEmail) ?? { revenue: 0, orderCount: 0 };
      entry.revenue += (item.price ?? 0) * (item.quantity ?? 0);
      entry.orderCount += 1;
      revenueBySeller.set(item.sellerEmail, entry);
    });
  });

  const inquiries = await Inquiry.find().select('productId');
  const inquiriesBySeller = new Map<string, number>();
  inquiries.forEach((inq) => {
    const pId = inq?.productId?.toString?.() || (typeof inq?.productId === 'string' ? inq.productId : '');
    const sellerEmail = pId ? productIdToSellerEmail.get(pId) : undefined;
    if (!sellerEmail) return;
    inquiriesBySeller.set(sellerEmail, (inquiriesBySeller.get(sellerEmail) ?? 0) + 1);
  });

  const weights = await getWeights();
  const sellerEmails = Array.from(productsBySeller.keys());

  const raw = sellerEmails.map((sellerEmail) => {
    const productInfo = productsBySeller.get(sellerEmail)!;
    const revenueInfo = revenueBySeller.get(sellerEmail) ?? { revenue: 0, orderCount: 0 };
    const inquiryCount = inquiriesBySeller.get(sellerEmail) ?? 0;
    const conversionRate = productInfo.views > 0 ? revenueInfo.orderCount / productInfo.views : 0;
    return {
      sellerEmail,
      sellerName: productInfo.name,
      productCount: productInfo.productCount,
      productsViewed: productInfo.views,
      inquiries: inquiryCount,
      revenue: revenueInfo.revenue,
      orderCount: revenueInfo.orderCount,
      conversionRate,
    };
  });

  const maxRevenue = Math.max(0, ...raw.map((r) => r.revenue));
  const maxViews = Math.max(0, ...raw.map((r) => r.productsViewed));
  const maxInquiries = Math.max(0, ...raw.map((r) => r.inquiries));
  const maxConversion = Math.max(0, ...raw.map((r) => r.conversionRate));

  return raw
    .map((r) => {
      const score =
        normalize(r.revenue, 0, maxRevenue) * weights.sales +
        normalize(r.productsViewed, 0, maxViews) * weights.productViews +
        normalize(r.inquiries, 0, maxInquiries) * weights.inquiries +
        normalize(r.conversionRate, 0, maxConversion) * weights.conversionRate;
      return { ...r, vendorGrowthScore: Math.round(score * 100) };
    })
    .sort((a, b) => b.vendorGrowthScore - a.vendorGrowthScore);
};

/**
 * Computes high-level summary of the vendor ecosystem.
 * 
 * @returns Object with totalVendors count, avgScore, and highest ranked merchant details
 */
const getSummary = async () => {
  const metrics = await getVendorAnalytics();
  const totalVendors = metrics.length;
  const avgScore = totalVendors
    ? Math.round(metrics.reduce((sum, m) => sum + m.vendorGrowthScore, 0) / totalVendors)
    : 0;
  const topVendor = metrics[0] ?? null;

  return { totalVendors, avgScore, topVendor };
};

export const VendorAnalyticsService = {
  getWeights,
  updateWeights,
  getVendorAnalytics,
  getSummary,
};


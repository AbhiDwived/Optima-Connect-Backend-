import { SellerRequest } from '../../sellerRequest/sellerRequest.model';
import { Seller } from '../../seller/seller.model';
import Product from '../../product/product.model';
import Checkout from '../../checkout/checkout.model';
import { Inquiry } from '../../inquiry/inquiry.model';
import { Lead } from '../lead/lead.model';
import { VendorAnalyticsService } from '../vendorAnalytics/vendorAnalytics.service';

/**
 * Retrieves the count of vendor onboarding requests by status (pending, approved, rejected)
 * along with the 15 most recent applications for admin review.
 */
const getVendorLifecycle = async () => {
  const [pending, approved, rejected] = await Promise.all([
    SellerRequest.countDocuments({ status: 'pending' }),
    SellerRequest.countDocuments({ status: 'approved' }),
    SellerRequest.countDocuments({ status: 'rejected' }),
  ]);
  const recent = await SellerRequest.find().sort({ createdAt: -1 }).limit(15);
  return { pending, approved, rejected, recent };
};

/**
 * Computes active vs inactive vendor engagement.
 * Note: Since seller authentication does not store last-login timestamps,
 * activity is proxied by whether the seller has active published products
 * or has fulfilled customer checkout orders within the last 30 days.
 */
const getVendorActivity = async () => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const products = await Product.find({ isDeleted: { $ne: true } }).select('sellerEmail status');
  const activeProductSellers = new Set<string>(
    products.filter((p) => p.status === 'active' && p.sellerEmail).map((p) => p.sellerEmail as string)
  );

  const recentOrders = await Checkout.find({ orderDate: { $gte: thirtyDaysAgo } }).select('items');
  const recentSellers = new Set<string>();
  recentOrders.forEach((o) => o.items?.forEach((i) => i.sellerEmail && recentSellers.add(i.sellerEmail)));

  const allProductSellers = new Set<string>(products.map((p) => p.sellerEmail).filter((e): e is string => Boolean(e)));
  const allSellers = new Set<string>([...activeProductSellers, ...recentSellers, ...allProductSellers]);
  const activeCount = Array.from(allSellers).filter(
    (email) => activeProductSellers.has(email) || recentSellers.has(email)
  ).length;

  return {
    totalVendors: allSellers.size,
    active: activeCount,
    inactive: allSellers.size - activeCount,
    note: 'Activity is proxied from having a live product listing or a recent (30-day) order — the platform does not track vendor last-login, so true login-based activity cannot be computed.',
  };
};

/**
 * Retrieves verified and unverified sellers ranked descending by their customer review rating.
 */
const getVendorRatings = async () => {
  const sellers = await Seller.find().select('userEmail brand.name brand.rating brand.totalReviews brand.verified');
  return sellers
    .map((s) => ({
      sellerEmail: s.userEmail,
      name: s.brand?.name,
      rating: s.brand?.rating ?? null,
      totalReviews: s.brand?.totalReviews ?? 0,
      verified: s.brand?.verified ?? false,
    }))
    .sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
};

/**
 * Maps inbound customer leads to specific sellers:
 * 1. Fetches leads generated from product inquiries.
 * 2. Resolves each inquiry to its target product.
 * 3. Maps the product to the responsible seller.
 * 4. Aggregates and ranks sellers by total inquiry leads generated.
 */
const getVendorLeads = async () => {
  const inquiryLeads = await Lead.find({ sourceType: 'inquiry', sourceInquiryId: { $exists: true, $ne: null } });
  const inquiryIds = inquiryLeads.map((l) => l.sourceInquiryId).filter(Boolean) as string[];
  const inquiries = await Inquiry.find({ _id: { $in: inquiryIds } }).select('productId');
  const inquiryProductMap = new Map(inquiries.map((i) => [i._id!.toString(), i.productId]));

  const productIds = Array.from(new Set(Array.from(inquiryProductMap.values())));
  const products = await Product.find({ _id: { $in: productIds } }).select('sellerEmail sellerName');
  const productSellerMap = new Map(products.map((p) => [p._id!.toString(), { email: p.sellerEmail, name: p.sellerName }]));

  const leadsBySeller = new Map<string, { sellerName?: string; count: number }>();
  inquiryLeads.forEach((lead) => {
    const productId = inquiryProductMap.get(lead.sourceInquiryId!);
    if (!productId) return;
    const seller = productSellerMap.get(productId);
    if (!seller?.email) return;
    const entry = leadsBySeller.get(seller.email) ?? { sellerName: seller.name, count: 0 };
    entry.count += 1;
    leadsBySeller.set(seller.email, entry);
  });

  return Array.from(leadsBySeller.entries())
    .map(([sellerEmail, v]) => ({ sellerEmail, sellerName: v.sellerName, leadCount: v.count }))
    .sort((a, b) => b.leadCount - a.leadCount);
};

/**
 * Fetches the top-performing marketplace vendors ordered by gross revenue.
 */
const getTopVendors = async (limit = 10) => {
  const metrics = await VendorAnalyticsService.getVendorAnalytics();
  return metrics.slice(0, limit);
};

/**
 * High-level marketplace summary combining pending onboarding count and active vendor ratio.
 */
const getSummary = async () => {
  const [lifecycle, activity] = await Promise.all([getVendorLifecycle(), getVendorActivity()]);
  return {
    pendingApprovals: lifecycle.pending,
    totalVendors: activity.totalVendors,
    activeVendors: activity.active,
  };
};

export const MarketplaceAnalyticsService = {
  getVendorLifecycle,
  getVendorActivity,
  getVendorRatings,
  getVendorLeads,
  getTopVendors,
  getSummary,
};

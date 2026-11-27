import Checkout from '../../checkout/checkout.model';
import { Campaign } from '../campaign/campaign.model';

/**
 * Calculates macro e-commerce business health, customer economics, and marketing efficiency KPIs.
 * 
 * Formulas & Logic:
 * 1. Revenue & Order Volume: Sums gross transaction totals for non-canceled orders in the period.
 * 2. Average Order Value (AOV): Gross revenue divided by order count.
 * 3. Repeat Purchase Rate: Percentage of distinct customers with >1 lifetime order.
 * 4. Customer Lifetime Value (CLV): Mean cumulative spend across all known customers.
 * 5. New Customer Acquisition: Customers whose very first platform order occurred within the date window.
 * 6. Customer Acquisition Cost (CAC): Total marketing campaign spend divided by newly acquired customers.
 * 7. LTV-to-CAC Ratio: CLV divided by CAC (measures long-term customer monetization efficiency).
 * 8. Marketing ROI: ((Period Revenue - Campaign Spend) / Campaign Spend) * 100.
 * 
 * @param from Optional start date ISO string
 * @param to Optional end date ISO string
 * @returns Comprehensive business intelligence metrics and diagnostic notes
 */
const getRevenueMetrics = async (from?: string, to?: string) => {
  const dateQuery =
    from || to
      ? { orderDate: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) } }
      : {};

  const periodOrders = await Checkout.find({ status: { $ne: 'Canceled' }, ...dateQuery }).select(
    'grandTotal totalAmount shippingDetails orderDate'
  );
  const allOrders = await Checkout.find({ status: { $ne: 'Canceled' } }).select('grandTotal totalAmount shippingDetails orderDate');

  const revenue = periodOrders.reduce((sum, o) => sum + (o.grandTotal ?? o.totalAmount ?? 0), 0);
  const orderCount = periodOrders.length;
  const avgOrderValue = orderCount ? Math.round((revenue / orderCount) * 100) / 100 : 0;

  const ordersByCustomer = new Map<string, { total: number; count: number; firstOrderAt: Date }>();
  allOrders.forEach((o) => {
    const email = o.shippingDetails?.email?.toLowerCase();
    if (!email) return;
    const amount = o.grandTotal ?? o.totalAmount ?? 0;
    const orderDate = new Date(o.orderDate);
    const entry = ordersByCustomer.get(email);
    if (entry) {
      entry.total += amount;
      entry.count += 1;
      if (orderDate < entry.firstOrderAt) entry.firstOrderAt = orderDate;
    } else {
      ordersByCustomer.set(email, { total: amount, count: 1, firstOrderAt: orderDate });
    }
  });

  const customers = Array.from(ordersByCustomer.values());
  const repeatCustomers = customers.filter((c) => c.count > 1).length;
  const repeatPurchaseRate = customers.length ? Math.round((repeatCustomers / customers.length) * 100) : 0;
  const clv = customers.length
    ? Math.round((customers.reduce((sum, c) => sum + c.total, 0) / customers.length) * 100) / 100
    : 0;

  const periodStart = from ? new Date(from) : null;
  const periodEnd = to ? new Date(to) : null;
  const newCustomerCount = Array.from(ordersByCustomer.values()).filter((c) => {
    if (periodStart && c.firstOrderAt < periodStart) return false;
    if (periodEnd && c.firstOrderAt > periodEnd) return false;
    return true;
  }).length;

  const campaigns = await Campaign.find(
    from || to
      ? { dateStart: { ...(from && { $gte: new Date(from) }), ...(to && { $lte: new Date(to) }) } }
      : {}
  ).select('spend');
  const campaignSpend = campaigns.reduce((sum, c) => sum + c.spend, 0);

  const cac = newCustomerCount > 0 ? Math.round((campaignSpend / newCustomerCount) * 100) / 100 : null;
  const ltvToCacRatio = cac && cac > 0 ? Math.round((clv / cac) * 100) / 100 : null;
  const marketingRoi = campaignSpend > 0 ? Math.round(((revenue - campaignSpend) / campaignSpend) * 100) / 100 : null;

  return {
    revenue,
    profit: null,
    profitNote: 'Product cost/COGS is not tracked in the Product schema, so profit cannot be computed from real data.',
    orderCount,
    avgOrderValue,
    repeatPurchaseRate,
    clv,
    cac,
    ltvToCacRatio,
    marketingRoi,
    campaignSpend,
    newCustomerCount,
  };
};

export const RevenueAnalyticsService = {
  getRevenueMetrics,
};


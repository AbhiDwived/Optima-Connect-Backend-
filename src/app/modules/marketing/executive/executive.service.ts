import Checkout from '../../checkout/checkout.model';
import { RevenueAnalyticsService } from '../revenueAnalytics/revenueAnalytics.service';
import { TrafficService } from '../traffic/traffic.service';
import { LeadService } from '../lead/lead.service';
import { VendorAnalyticsService } from '../vendorAnalytics/vendorAnalytics.service';
import { GeoAiService } from '../geoAi/geoAi.service';
import { SeoTask } from '../seoTask/seoTask.model';

/**
 * Computes a directional revenue forecast for the upcoming 30 days.
 * 
 * Algorithm:
 * 1. Fetches non-cancelled orders over the previous 90 days.
 * 2. Divides the window into two halves (first 45 days vs recent 45 days).
 * 3. Calculates the period-over-period growth rate between the halves.
 * 4. Applies that momentum to project directional revenue for the next month.
 */
const getRevenueForecast = async () => {
  const ninetyDaysAgo = new Date();
  ninetyDaysAgo.setDate(ninetyDaysAgo.getDate() - 90);
  const fortyFiveDaysAgo = new Date();
  fortyFiveDaysAgo.setDate(fortyFiveDaysAgo.getDate() - 45);

  const orders = await Checkout.find({
    status: { $ne: 'Canceled' },
    orderDate: { $gte: ninetyDaysAgo },
  }).select('grandTotal totalAmount orderDate');

  const firstHalf = orders.filter((o) => new Date(o.orderDate) < fortyFiveDaysAgo);
  const secondHalf = orders.filter((o) => new Date(o.orderDate) >= fortyFiveDaysAgo);

  const firstHalfRevenue = firstHalf.reduce((sum, o) => sum + (o.grandTotal ?? o.totalAmount ?? 0), 0);
  const secondHalfRevenue = secondHalf.reduce((sum, o) => sum + (o.grandTotal ?? o.totalAmount ?? 0), 0);

  if (firstHalfRevenue === 0) {
    return { projectedNext30d: null, growthRate: null, method: 'linear trend, last 90 days', note: 'Not enough order history for a trend yet.' };
  }

  const growthRate = (secondHalfRevenue - firstHalfRevenue) / firstHalfRevenue;
  const projectedNext30d = Math.round(secondHalfRevenue * (1 + growthRate));

  return {
    projectedNext30d,
    growthRate: Math.round(growthRate * 100),
    method: 'linear trend, last 90 days',
    note: 'Naive trend projection, not a predictive model — treat as directional only.',
  };
};

/**
 * Aggregates all core marketing subsystems into a unified executive overview:
 * - 30-day net e-commerce revenue and order metrics.
 * - Organic and search traffic trends.
 * - Inbound CRM lead generation and conversion pipeline.
 * - Marketplace vendor counts and activity.
 * - AI visibility/mention score across LLM search engines.
 * - 30-day directional sales projection.
 * - Global SEO task completion percentage.
 */
const getExecutiveSummary = async () => {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const now = new Date();

  const [revenue, traffic, leads, vendors, aiVisibility, forecast, tasks] = await Promise.all([
    RevenueAnalyticsService.getRevenueMetrics(thirtyDaysAgo.toISOString(), now.toISOString()),
    TrafficService.getSummary(),
    LeadService.getSummary(),
    VendorAnalyticsService.getSummary(),
    GeoAiService.getSummary(),
    getRevenueForecast(),
    SeoTask.find(),
  ]);

  const tasksCompletedPercent = tasks.length
    ? Math.round((tasks.filter((t) => t.status === 'Done').length / tasks.length) * 100)
    : 0;

  return {
    revenue,
    traffic,
    leads,
    vendors,
    aiVisibility,
    forecast,
    seoTasksCompletedPercent: tasksCompletedPercent,
  };
};

export const ExecutiveService = {
  getExecutiveSummary,
};

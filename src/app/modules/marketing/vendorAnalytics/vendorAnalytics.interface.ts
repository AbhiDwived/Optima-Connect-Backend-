/**
 * Configuration weights used to calculate the composite Vendor Growth Score.
 * Allows marketing administrators to adjust the algorithmic balance between
 * raw sales revenue, product impressions, buyer RFQs/inquiries, and conversion rates.
 */
export interface IVendorScoreWeights {
  _id?: string;
  sales: number;
  productViews: number;
  inquiries: number;
  conversionRate: number;
  updatedAt?: Date;
}

/**
 * Aggregated merchandising and sales metrics for an individual platform merchant.
 * Used in vendor leaderboards, commission reviews, and merchant tiering.
 */
export interface IVendorMetric {
  sellerEmail: string;
  sellerName: string;
  productCount: number;
  productsViewed: number;
  inquiries: number;
  revenue: number;
  orderCount: number;
  conversionRate: number;
  vendorGrowthScore: number;
}


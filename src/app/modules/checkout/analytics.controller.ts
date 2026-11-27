import { Request, Response } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { AnalyticsService } from "./analytics.service";

/**
 * Controller: Retrieves sales, revenue, and product performance analytics for the authenticated seller.
 * 
 * Tenant security:
 * - Reads seller identity directly from `req.user.email` so sellers can never see another vendor's data.
 * - Parses time filters from `req.query` (defaulting to current 'month').
 */
const getSellerAnalytics = catchAsync(async (req: Request, res: Response) => {
  const { period = 'month', quarter, year } = req.query;
  const sellerEmail = req.user?.email;

  if (!sellerEmail) {
    return sendResponse(res, {
      statusCode: 401,
      success: false,
      message: "Seller email not found",
      data: null,
    });
  }

  const analytics = await AnalyticsService.getSellerAnalytics({
    sellerEmail,
    period: period as 'today' | 'week' | 'month' | 'quarter' | 'half-year' | 'year',
    quarter: quarter ? parseInt(quarter as string) : undefined,
    year: year ? parseInt(year as string) : undefined,
  });

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: "Seller analytics retrieved successfully",
    data: analytics,
  });
});

export const AnalyticsController = {
  getSellerAnalytics,
};
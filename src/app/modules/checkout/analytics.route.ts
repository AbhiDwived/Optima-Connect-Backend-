import { Request, Response, Router } from "express";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { AnalyticsService } from "./analytics.service";
import { auth } from "../../middlewares/auth";

const router = Router();

/**
 * Route handler: Fetches sales metrics, revenue, and product volumes for the authenticated seller.
 * Strictly checks `req.user?.email` to isolate analytics to the calling seller.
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

/**
 * GET /seller-analytics
 * Allowed roles: Authenticated seller only ('seller').
 * Returns: Revenue, total orders, product breakdown, and average order value for the selected period.
 */
router.get("/seller-analytics", auth('seller'), getSellerAnalytics);

export default router;
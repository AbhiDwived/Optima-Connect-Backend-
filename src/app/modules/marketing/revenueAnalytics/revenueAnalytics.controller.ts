import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { RevenueAnalyticsService } from './revenueAnalytics.service';

/**
 * Controller: Calculates macro financial and marketing ROI metrics over a specified date range.
 * Request: req.query containing optional ISO date boundary strings (from, to).
 * Response: 200 OK with revenue, order count, AOV, repeat purchase percentage, CLV, CAC, and ROI.
 */
const getRevenueMetrics = catchAsync(async (req: Request, res: Response) => {
  const { from, to } = req.query as { from?: string; to?: string };
  const result = await RevenueAnalyticsService.getRevenueMetrics(from, to);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Revenue metrics retrieved successfully', data: result });
});

export const RevenueAnalyticsController = {
  getRevenueMetrics,
};


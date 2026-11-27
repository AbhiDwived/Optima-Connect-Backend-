import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { VendorAnalyticsService } from './vendorAnalytics.service';

/**
 * Controller: Retrieves ranked analytics for all merchants based on their composite growth score.
 * Request: req.query containing optional ISO date boundary strings (from, to).
 * Response: 200 OK with array of vendor metrics sorted descending by vendorGrowthScore.
 */
const getVendorAnalytics = catchAsync(async (req: Request, res: Response) => {
  const { from, to } = req.query as { from?: string; to?: string };
  const result = await VendorAnalyticsService.getVendorAnalytics(from, to);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Vendor analytics retrieved successfully', data: result });
});

/**
 * Controller: Retrieves summary metrics across the vendor ecosystem.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with total vendor count, average platform score, and highest-ranked vendor.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await VendorAnalyticsService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller: Retrieves currently configured scoring weights for vendor evaluation.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with weights document (sales, productViews, inquiries, conversionRate).
 */
const getWeights = catchAsync(async (req: Request, res: Response) => {
  const result = await VendorAnalyticsService.getWeights();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Weights retrieved successfully', data: result });
});

/**
 * Controller: Modifies scoring weights used to compute vendor growth rankings.
 * Request: req.body containing updated numerical weights.
 * Response: 200 OK with updated weights document.
 */
const updateWeights = catchAsync(async (req: Request, res: Response) => {
  const result = await VendorAnalyticsService.updateWeights(req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Weights updated successfully', data: result });
});

export const VendorAnalyticsController = {
  getVendorAnalytics,
  getSummary,
  getWeights,
  updateWeights,
};


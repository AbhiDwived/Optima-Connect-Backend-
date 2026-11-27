import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { ProductPerformanceService } from './productPerformance.service';

/**
 * Controller: Retrieves segmented rankings and leaderboards for catalog products.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with top viewed, top wishlisted, top grossing, underperforming, and inventory risk segments.
 */
const getRankings = catchAsync(async (req: Request, res: Response) => {
  const result = await ProductPerformanceService.getRankings();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Product rankings retrieved successfully', data: result });
});

/**
 * Controller: Retrieves catalog-wide summary metrics.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with total active products, gross platform revenue, low-stock counts, and lifetime product views.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await ProductPerformanceService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

export const ProductPerformanceController = {
  getRankings,
  getSummary,
};


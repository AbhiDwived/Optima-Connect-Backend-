import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { MarketplaceAnalyticsService } from './marketplaceAnalytics.service';

/**
 * Retrieves summary metrics for marketplace seller operations (pending, total, active).
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceAnalyticsService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Retrieves vendor onboarding lifecycle data (pending, approved, rejected counts)
 * along with recent application submissions.
 */
const getVendorLifecycle = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceAnalyticsService.getVendorLifecycle();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Vendor lifecycle retrieved successfully', data: result });
});

/**
 * Computes active vs dormant vendors based on catalog listings and 30-day orders.
 */
const getVendorActivity = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceAnalyticsService.getVendorActivity();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Vendor activity retrieved successfully', data: result });
});

/**
 * Retrieves marketplace vendors sorted descending by user review score and feedback volume.
 */
const getVendorRatings = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceAnalyticsService.getVendorRatings();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Vendor ratings retrieved successfully', data: result });
});

/**
 * Computes lead counts per seller originating from B2B customer inquiries.
 */
const getVendorLeads = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceAnalyticsService.getVendorLeads();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Vendor leads retrieved successfully', data: result });
});

/**
 * Returns the top revenue-generating vendors on the marketplace.
 */
const getTopVendors = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceAnalyticsService.getTopVendors();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Top vendors retrieved successfully', data: result });
});

export const MarketplaceAnalyticsController = {
  getSummary,
  getVendorLifecycle,
  getVendorActivity,
  getVendorRatings,
  getVendorLeads,
  getTopVendors,
};

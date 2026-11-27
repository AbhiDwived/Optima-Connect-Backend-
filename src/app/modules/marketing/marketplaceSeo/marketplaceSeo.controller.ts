import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { MarketplaceSeoService } from './marketplaceSeo.service';

/**
 * Controller handler to register a new marketplace surface layout template.
 * Extracts user identity from req.user for audit logging.
 */
const createSurface = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await MarketplaceSeoService.createSurface(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Surface created successfully', data: result });
});

/**
 * Controller handler to retrieve all tracked marketplace surfaces.
 * Optionally filters by surfaceType ('category' | 'productTemplate' | 'sellerProfile').
 */
const getAllSurfaces = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceSeoService.getAllSurfaces(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Surfaces retrieved successfully', data: result });
});

/**
 * Controller handler to update an existing marketplace surface configuration.
 */
const updateSurface = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceSeoService.updateSurface(req.params.id, req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Surface updated successfully', data: result });
});

/**
 * Controller handler to delete a marketplace surface record.
 */
const deleteSurface = catchAsync(async (req: Request, res: Response) => {
  await MarketplaceSeoService.deleteSurface(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Surface deleted successfully', data: null });
});

/**
 * Controller handler to audit marketplace product data quality for organic search readiness.
 * Identifies active products with missing brand references, images, or thin descriptions (< 20 chars).
 */
const getProductDataQuality = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceSeoService.getProductDataQuality();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Product data quality retrieved successfully', data: result });
});

/**
 * Controller handler to retrieve B2B Request For Quote (RFQ) statistics.
 * Returns breakdown by status (pending, contacted, resolved) and the top 10 most inquired products.
 */
const getRfqStats = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceSeoService.getRfqStats();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'RFQ stats retrieved successfully', data: result });
});

/**
 * Controller handler to retrieve high-level marketplace SEO summary KPIs.
 * Combines indexed category count, catalog schema coverage percentage, and RFQ volume.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await MarketplaceSeoService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

export const MarketplaceSeoController = {
  createSurface,
  getAllSurfaces,
  updateSurface,
  deleteSurface,
  getProductDataQuality,
  getRfqStats,
  getSummary,
};


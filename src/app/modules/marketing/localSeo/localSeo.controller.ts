import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { LocalSeoService } from './localSeo.service';

/**
 * Controller handler to register a new local directory listing or citation.
 * Captures user identity from req.user for audit trail attribution.
 */
const createListing = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await LocalSeoService.createListing(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Listing created successfully', data: result });
});

/**
 * Controller handler to retrieve all tracked local citations.
 * Returns listings ordered newest first.
 */
const getAllListings = catchAsync(async (req: Request, res: Response) => {
  const result = await LocalSeoService.getAllListings();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Listings retrieved successfully', data: result });
});

/**
 * Controller handler to retrieve summary metrics for local SEO health.
 * Calculates Google Business Profile verification, NAP inconsistencies, total review count, and citation coverage.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await LocalSeoService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller handler to update an existing directory listing.
 * Accepts listing ID from req.params and updates audit metadata from req.user.
 */
const updateListing = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await LocalSeoService.updateListing(req.params.id, req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Listing updated successfully', data: result });
});

/**
 * Controller handler to delete a directory listing.
 * Preserves a copy in Trash before permanent database deletion.
 */
const deleteListing = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await LocalSeoService.deleteListing(req.params.id, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Listing moved to Trash', data: null });
});

export const LocalSeoController = {
  createListing,
  getAllListings,
  getSummary,
  updateListing,
  deleteListing,
};


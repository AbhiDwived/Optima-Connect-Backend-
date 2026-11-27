import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { ContentItemService } from './contentItem.service';

/**
 * Controller handler to create a new content item plan.
 * Captures user identity from req.user for authorship attribution and audit logging.
 */
const createItem = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await ContentItemService.createItem(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Content item created successfully', data: result });
});

/**
 * Controller handler to fetch all planned and linked content items.
 * Joins linked Blog post metadata to expose live status and view metrics.
 */
const getAllItems = catchAsync(async (req: Request, res: Response) => {
  const result = await ContentItemService.getAllItems();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Content items retrieved successfully', data: result });
});

/**
 * Controller handler to fetch aggregate editorial dashboard metrics.
 * Returns planned content count, linked blog count, and niche rework alerts.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await ContentItemService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller handler to calculate buying guide production and publishing progress.
 * Measures how many B2B buying guides have been successfully published to date.
 */
const getBuyingGuideCoverage = catchAsync(async (req: Request, res: Response) => {
  const result = await ContentItemService.getBuyingGuideCoverage();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Buying guide coverage retrieved successfully', data: result });
});

/**
 * Controller handler to update content item properties and track field revisions.
 * Accepts the content item ID from req.params and updater credentials from req.user.
 */
const updateItem = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await ContentItemService.updateItem(req.params.id, req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Content item updated successfully', data: result });
});

/**
 * Controller handler to retrieve the chronological revision audit log for an item.
 * Exposes field-level modifications, previous values, new values, and editors.
 */
const getRevisions = catchAsync(async (req: Request, res: Response) => {
  const result = await ContentItemService.getRevisions(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Revisions retrieved successfully', data: result });
});

/**
 * Controller handler to calculate automated SEO scores and readability analysis.
 * Analyzes the linked Blog post's HTML content for keyword density, headings, links, and freshness.
 */
const getItemScores = catchAsync(async (req: Request, res: Response) => {
  const result = await ContentItemService.getItemScores(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Scores computed successfully', data: result });
});

/**
 * Controller handler to delete a content item.
 * Preserves a snapshot of the item in Trash before removing it from the database.
 */
const deleteItem = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await ContentItemService.deleteItem(req.params.id, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Content item moved to Trash', data: null });
});

export const ContentItemController = {
  createItem,
  getAllItems,
  getSummary,
  getBuyingGuideCoverage,
  updateItem,
  getRevisions,
  getItemScores,
  deleteItem,
};


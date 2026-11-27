import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { KeywordService } from './keyword.service';

/**
 * Controller handler to create a new tracked SEO keyword.
 * Extracts the actor identity from req.user to associate creator metadata and audit logging.
 */
const createKeyword = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await KeywordService.createKeyword(req.body, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Keyword created successfully',
    data: result,
  });
});

/**
 * Controller handler to retrieve all tracked keywords matching query filters.
 * Query filters can include intent, country, device, search term, and watchlist flag.
 */
const getAllKeywords = catchAsync(async (req: Request, res: Response) => {
  const result = await KeywordService.getAllKeywords(req.query);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Keywords retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to retrieve aggregate keyword metrics.
 * Returns total tracked keywords, count on page 1, average ranking position, and watchlisted total.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await KeywordService.getSummary();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Keyword summary retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to detect search cannibalization issues.
 * Identifies instances where two or more distinct website URLs compete for the same query.
 */
const getCannibalization = catchAsync(async (req: Request, res: Response) => {
  const result = await KeywordService.getCannibalization();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Cannibalization report retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to detect newly ranked and dropped/lost keywords.
 * Compares currentRank vs previousRank to highlight rank mobility.
 */
const getLostAndNew = catchAsync(async (req: Request, res: Response) => {
  const result = await KeywordService.getLostAndNew();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Lost/new keywords retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to update keyword details or update ranking positions.
 * Accepts the keyword ID from req.params and updates audit metadata from req.user.
 */
const updateKeyword = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await KeywordService.updateKeyword(id, req.body, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Keyword updated successfully',
    data: result,
  });
});

/**
 * Controller handler to toggle a keyword's watchlisted flag.
 * Used by marketers to quickly mark keywords for high-priority radar monitoring.
 */
const toggleWatchlist = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await KeywordService.toggleWatchlist(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Watchlist updated successfully',
    data: result,
  });
});

/**
 * Controller handler to delete a keyword.
 * Preserves historical data by moving the keyword snapshot to Trash before database removal.
 */
const deleteKeyword = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await KeywordService.deleteKeyword(id, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Keyword moved to Trash',
    data: null,
  });
});

/**
 * Controller handler for bulk importing keywords from CSV or spreadsheet arrays.
 * Upserts matching keywords and inserts new ones, logging the total count created and updated.
 */
const bulkImport = catchAsync(async (req: Request, res: Response) => {
  const { rows } = req.body;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await KeywordService.bulkImport(rows, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Keywords imported successfully',
    data: result,
  });
});

export const KeywordController = {
  createKeyword,
  getAllKeywords,
  getSummary,
  getCannibalization,
  getLostAndNew,
  updateKeyword,
  toggleWatchlist,
  deleteKeyword,
  bulkImport,
};


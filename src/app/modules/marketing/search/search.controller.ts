import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { SearchService } from './search.service';

/**
 * Executes a cross-module global search across all marketing databases.
 * Reads the search query parameter `q` and returns matching records.
 */
const globalSearch = catchAsync(async (req: Request, res: Response) => {
  const q = (req.query.q as string) || '';
  const result = await SearchService.globalSearch(q);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Search results retrieved successfully',
    data: result,
  });
});

export const SearchController = {
  globalSearch,
};

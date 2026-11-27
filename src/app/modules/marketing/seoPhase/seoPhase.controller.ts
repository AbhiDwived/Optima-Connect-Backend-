import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { SeoPhaseService } from './seoPhase.service';

/**
 * Controller handler to fetch all SEO roadmap phases.
 *
 * Context & Behavior:
 * - Invoked by marketing operators and managers to visualize the long-term SEO roadmap.
 * - Queries the database via `SeoPhaseService.getAllPhases()` which returns phases sorted by phase number.
 * - Wraps the response in the standard API response format with HTTP 200 OK status.
 */
const getAllPhases = catchAsync(async (req: Request, res: Response) => {
  const result = await SeoPhaseService.getAllPhases();

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'SEO phases retrieved successfully',
    data: result,
  });
});

export const SeoPhaseController = {
  getAllPhases,
};


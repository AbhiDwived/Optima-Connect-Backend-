import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { OverviewService } from './overview.service';

/**
 * Retrieves the comprehensive SEO operations overview.
 * Invokes OverviewService to calculate progress across all phases,
 * identify blockers, check Phase 0 readiness, and list recent team actions.
 */
const getOverview = catchAsync(async (req: Request, res: Response) => {
  const result = await OverviewService.getOverview();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Marketing overview retrieved successfully',
    data: result,
  });
});

export const OverviewController = {
  getOverview,
};

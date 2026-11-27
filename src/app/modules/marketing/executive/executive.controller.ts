import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { ExecutiveService } from './executive.service';

/**
 * Retrieves the consolidated executive leadership summary.
 * Calls ExecutiveService to compile cross-subsystem metrics and returns
 * a single structured JSON report.
 */
const getExecutiveSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await ExecutiveService.getExecutiveSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Executive summary retrieved successfully', data: result });
});

export const ExecutiveController = {
  getExecutiveSummary,
};

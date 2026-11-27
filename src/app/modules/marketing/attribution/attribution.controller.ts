import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { AttributionService } from './attribution.service';

/**
 * Controller: Computes marketing channel revenue attribution.
 * Request: req.query containing optional ISO date boundary strings (from, to).
 * Response: 200 OK with channel-attributed revenue, total orders, lead-matched order counts,
 *           and attribution model confidence metrics.
 */
const getRevenueByChannel = catchAsync(async (req: Request, res: Response) => {
  const { from, to } = req.query as { from?: string; to?: string };
  const result = await AttributionService.getRevenueByChannel(from, to);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Attribution retrieved successfully', data: result });
});

export const AttributionController = {
  getRevenueByChannel,
};


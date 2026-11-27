import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { CustomerJourneyService } from './customerJourney.service';

/**
 * Controller: Calculates conversion funnel volume and drop-off percentages between progression stages.
 * Request: req.query containing optional ISO date boundary strings (from, to).
 * Response: 200 OK with steps array showing absolute counts and stage-over-stage drop-off percentages.
 */
const getFunnel = catchAsync(async (req: Request, res: Response) => {
  const { from, to } = req.query as { from?: string; to?: string };
  const result = await CustomerJourneyService.getFunnel(from, to);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Journey funnel retrieved successfully', data: result });
});

/**
 * Controller: Assesses availability of entrance channel and client device breakdown data.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with feature availability flags and diagnostic instrumentation notes.
 */
const getEntryOverview = catchAsync(async (req: Request, res: Response) => {
  const result = await CustomerJourneyService.getEntryOverview();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Entry overview retrieved successfully', data: result });
});

export const CustomerJourneyController = {
  getFunnel,
  getEntryOverview,
};


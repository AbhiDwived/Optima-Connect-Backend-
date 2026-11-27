import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { AiAssistantService } from './aiAssistant.service';

/**
 * Controller handler to execute an on-demand full diagnostic audit scan.
 *
 * Context & Behavior:
 * - Concurrently audits rank drops, WoW traffic declines, underperforming products, and stale content.
 * - Idempotently creates recommendations without duplicating unresolved issues.
 * - Returns HTTP 200 OK with null data upon successful completion.
 */
const runScan = catchAsync(async (req: Request, res: Response) => {
  await AiAssistantService.runScan();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Scan completed successfully', data: null });
});

/**
 * Controller handler to fetch a list of AI recommendations.
 *
 * Context & Behavior:
 * - Supports filtering by `req.query.status` ('open' or 'actioned').
 * - Returns up to 100 newest recommendations with HTTP 200 OK.
 */
const getRecommendations = catchAsync(async (req: Request, res: Response) => {
  const result = await AiAssistantService.getRecommendations(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Recommendations retrieved successfully', data: result });
});

/**
 * Controller handler to update the status of an AI recommendation.
 *
 * Context & Behavior:
 * - Target recommendation identified by `req.params.id`.
 * - Desired status ('open' | 'actioned') extracted from `req.body.status`.
 * - Returns updated recommendation with HTTP 200 OK.
 */
const updateStatus = catchAsync(async (req: Request, res: Response) => {
  const { status } = req.body;
  const result = await AiAssistantService.updateStatus(req.params.id, status);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Status updated successfully', data: result });
});

/**
 * Controller handler to fetch summary counts of open vs actioned recommendations.
 *
 * Context & Behavior:
 * - Returns `{ open: number, actioned: number }` with HTTP 200 OK.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await AiAssistantService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

export const AiAssistantController = {
  runScan,
  getRecommendations,
  updateStatus,
  getSummary,
};


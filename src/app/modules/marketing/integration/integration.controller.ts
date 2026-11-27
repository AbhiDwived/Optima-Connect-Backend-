import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { IntegrationService } from './integration.service';

/**
 * Retrieves the connection statuses of all integrated third-party marketing services.
 */
const getConnections = catchAsync(async (req: Request, res: Response) => {
  const result = await IntegrationService.getConnections();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Connections retrieved successfully', data: result });
});

/**
 * Returns a static reference list of recommended free third-party SEO and marketing tools.
 */
const getFreeToolsReference = catchAsync(async (req: Request, res: Response) => {
  const result = IntegrationService.getFreeToolsReference();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Free tools reference retrieved successfully', data: result });
});

export const IntegrationController = {
  getConnections,
  getFreeToolsReference,
};

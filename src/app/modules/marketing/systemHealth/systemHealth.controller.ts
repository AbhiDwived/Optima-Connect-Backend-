import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { SystemHealthService } from './systemHealth.service';

/**
 * Controller: Handles requests for platform and marketing infrastructure health.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with server uptime, memory usage in MB, database connection state, and scheduled cron jobs.
 */
const getSystemHealth = catchAsync(async (req: Request, res: Response) => {
  const result = SystemHealthService.getSystemHealth();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'System health retrieved successfully', data: result });
});

export const SystemHealthController = {
  getSystemHealth,
};


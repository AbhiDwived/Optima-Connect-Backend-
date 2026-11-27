import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { getRecentAdminActions } from './adminAuditLog.service';

// Get recent admin audit logs (default limit is 100). Only accessible by admin
const getAuditLog = catchAsync(async (req: Request, res: Response) => {
  const limit = req.query.limit ? Number(req.query.limit) : 100;
  const logs = await getRecentAdminActions(limit);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Admin audit log retrieved successfully',
    data: logs,
  });
});

export const AdminAuditLogController = { getAuditLog };

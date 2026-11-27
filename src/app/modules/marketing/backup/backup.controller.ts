import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { BackupService } from './backup.service';

/**
 * Controller: Initiates an immediate backup dump across all marketing collections.
 * Request Context:
 * - req.user._id: Admin user triggering the export.
 * - req.user.name / req.user.email: Used for human-readable audit trails.
 * Response: 201 Created on success, or 500 Internal Server Error if the backup failed.
 */
const createBackup = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await BackupService.createBackup(userId, userName);
  sendResponse(res, {
    statusCode: result.status === 'completed' ? httpStatus.CREATED : httpStatus.INTERNAL_SERVER_ERROR,
    success: result.status === 'completed',
    message: result.status === 'completed' ? 'Backup created successfully' : 'Backup failed',
    data: result,
  });
});

/**
 * Controller: Fetches the history of past backup attempts.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with the 50 most recent backup log records.
 */
const getHistory = catchAsync(async (req: Request, res: Response) => {
  const result = await BackupService.getHistory();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Backup history retrieved successfully',
    data: result,
  });
});

/**
 * Controller: Fetches a single backup record by its database ID.
 * Request: req.params.id - The ObjectId of the target backup document.
 * Response: 200 OK with the backup record details.
 */
const getById = catchAsync(async (req: Request, res: Response) => {
  const result = await BackupService.getById(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Backup retrieved successfully',
    data: result,
  });
});

export const BackupController = {
  createBackup,
  getHistory,
  getById,
};


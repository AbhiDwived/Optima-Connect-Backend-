import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { ActivityLogService } from './activityLog.service';
import { TrashService } from '../trash/trash.service';

/**
 * Retrieves marketing activity logs with optional query filters (module, from, to).
 * Accessible to marketing operators; returns HTTP 200.
 */
const getActivity = catchAsync(async (req: Request, res: Response) => {
  const { module, from, to } = req.query as { module?: string; from?: string; to?: string };
  const result = await ActivityLogService.getActivity({ module, from, to });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Activity log retrieved successfully',
    data: result,
  });
});

/**
 * Retrieves all soft-deleted marketing items stored in the recycling trash bin.
 * Returns HTTP 200 with soft-deleted records.
 */
const getTrash = catchAsync(async (req: Request, res: Response) => {
  const result = await TrashService.getTrash();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Trash retrieved successfully',
    data: result,
  });
});

/**
 * Restores a previously soft-deleted marketing item from the trash bin back to its original collection.
 * Takes the trash record ID from route parameters (req.params.id) and returns HTTP 200.
 */
const restoreFromTrash = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await TrashService.restore(id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Record restored successfully',
    data: result,
  });
});

export const ActivityLogController = {
  getActivity,
  getTrash,
  restoreFromTrash,
};

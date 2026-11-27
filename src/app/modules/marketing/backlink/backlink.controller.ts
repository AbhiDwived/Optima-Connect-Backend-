import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { BacklinkService } from './backlink.service';

/**
 * Controller handler to create a new backlink record.
 * Extracts the authenticated user's ID and name/email from req.user to associate audit trail logs.
 */
const createBacklink = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await BacklinkService.createBacklink(req.body, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Backlink created successfully',
    data: result,
  });
});

/**
 * Controller handler to retrieve all tracked backlinks.
 * Supports query parameters for status ('live' | 'lost' | 'toxic' | 'disavowed'),
 * linkType ('dofollow' | 'nofollow'), and text search.
 */
const getAllBacklinks = catchAsync(async (req: Request, res: Response) => {
  const result = await BacklinkService.getAllBacklinks(req.query);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Backlinks retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to retrieve aggregate backlink KPIs.
 * Returns unique referring domains, latest domain rating snapshot, toxic count, and lost count.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await BacklinkService.getSummary();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Backlink summary retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to update a backlink record.
 * If status changes, automatically logs the transition in the activity audit log.
 */
const updateBacklink = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await BacklinkService.updateBacklink(id, req.body, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Backlink updated successfully',
    data: result,
  });
});

/**
 * Controller handler to delete a backlink.
 * Preserves the backlink payload in Trash before hard deleting from the primary collection.
 */
const deleteBacklink = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await BacklinkService.deleteBacklink(id, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Backlink moved to Trash',
    data: null,
  });
});

/**
 * Controller handler to export the Google Disavow text file.
 * Formats toxic and disavowed domains as 'domain:example.com' per Google Search Console specs
 * and returns it as a downloadable plain text file attachment.
 */
const getDisavowExport = catchAsync(async (req: Request, res: Response) => {
  const content = await BacklinkService.getDisavowExport();
  res.setHeader('Content-Type', 'text/plain');
  res.setHeader('Content-Disposition', 'attachment; filename="disavow-links.txt"');
  res.send(content);
});

export const BacklinkController = {
  createBacklink,
  getAllBacklinks,
  getSummary,
  updateBacklink,
  deleteBacklink,
  getDisavowExport,
};


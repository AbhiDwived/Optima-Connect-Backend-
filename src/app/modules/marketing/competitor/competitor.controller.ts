import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import AppError from '../../../errors/AppError';
import { uploadSingleImageToS3 } from '../../../utils/s3Upload';
import { CompetitorService } from './competitor.service';

/**
 * Controller handler to create a new competitor intelligence profile.
 * Captures user identity from req.user for authorship attribution and audit logging.
 */
const createCompetitor = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await CompetitorService.createCompetitor(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Competitor created successfully', data: result });
});

/**
 * Controller handler to retrieve all tracked competitors.
 * Each document includes a dynamic `isStale` flag indicating if review is > 90 days overdue.
 */
const getAllCompetitors = catchAsync(async (req: Request, res: Response) => {
  const result = await CompetitorService.getAllCompetitors();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Competitors retrieved successfully', data: result });
});

/**
 * Controller handler to retrieve aggregate competitor monitoring statistics.
 * Returns total competitors, count of stale reviews, and total discovered keyword gaps.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await CompetitorService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller handler to update a competitor profile.
 * Automatically appends to traffic history if estMonthlyTraffic has changed.
 */
const updateCompetitor = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await CompetitorService.updateCompetitor(req.params.id, req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Competitor updated successfully', data: result });
});

/**
 * Controller handler to delete a competitor record.
 * Moves the competitor snapshot to Trash before deleting from active collection.
 */
const deleteCompetitor = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await CompetitorService.deleteCompetitor(req.params.id, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Competitor moved to Trash', data: null });
});

/**
 * Controller handler to upload a competitor website or ad screenshot to AWS S3.
 * Accepts a single multipart file upload from memory storage.
 */
const uploadScreenshot = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(httpStatus.BAD_REQUEST, 'No file uploaded');
  }
  const url = await uploadSingleImageToS3(req.file, 'marketing/competitor-screenshots');
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Screenshot uploaded successfully', data: { url } });
});

/**
 * Controller handler to record a page spot-check against a competitor domain.
 * Tracks page reindexing, catalog additions, or page removals.
 */
const addPageSpotCheck = catchAsync(async (req: Request, res: Response) => {
  const result = await CompetitorService.addPageSpotCheck(req.params.id, req.body);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Spot-check logged successfully', data: result });
});

export const CompetitorController = {
  createCompetitor,
  getAllCompetitors,
  getSummary,
  updateCompetitor,
  deleteCompetitor,
  uploadScreenshot,
  addPageSpotCheck,
};


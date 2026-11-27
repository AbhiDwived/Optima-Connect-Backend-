import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import AppError from '../../../errors/AppError';
import { uploadSingleImageToS3 } from '../../../utils/s3Upload';
import { GeoAiService } from './geoAi.service';

/**
 * Controller handler to record a new AI visibility audit check.
 *
 * Context & Behavior:
 * - Accepts query text, AI engine, citation URLs, and notes in `req.body`.
 * - Attaches operator ID `req.user._id` and operator display name `req.user.name`/`req.user.email`.
 * - Returns the saved audit check document with HTTP 201 CREATED status.
 */
const createCheck = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await GeoAiService.createCheck(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'AI visibility check logged successfully', data: result });
});

/**
 * Controller handler to fetch all AI visibility checks with optional engine filtering.
 *
 * Context & Behavior:
 * - Accepts filter query parameters in `req.query` (e.g. `engine: 'chatgpt' | 'perplexity'`).
 * - Returns matching audits ordered chronologically with HTTP 200 OK.
 */
const getAllChecks = catchAsync(async (req: Request, res: Response) => {
  const result = await GeoAiService.getAllChecks(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'AI visibility checks retrieved successfully', data: result });
});

/**
 * Controller handler to delete an AI visibility check record.
 *
 * Context & Behavior:
 * - Target check identified via `req.params.id`.
 * - Permanently removes record and returns HTTP 200 OK with null payload.
 */
const deleteCheck = catchAsync(async (req: Request, res: Response) => {
  await GeoAiService.deleteCheck(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'AI visibility check deleted successfully', data: null });
});

/**
 * Controller handler to upload a screenshot of an AI engine's answer to AWS S3.
 *
 * Context & Behavior:
 * - Expects multipart file in `req.file`.
 * - Validates file presence and uploads to S3 bucket prefix `marketing/geo-ai-screenshots`.
 * - Returns the public CDN image URL with HTTP 200 OK.
 */
const uploadScreenshot = catchAsync(async (req: Request, res: Response) => {
  if (!req.file) {
    throw new AppError(httpStatus.BAD_REQUEST, 'No file uploaded');
  }
  const url = await uploadSingleImageToS3(req.file, 'marketing/geo-ai-screenshots');
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Screenshot uploaded successfully', data: { url } });
});

/**
 * Controller handler to add a prompt template to the GEO prompt library.
 *
 * Context & Behavior:
 * - Accepts `promptText`, `engine`, and `category` in `req.body`.
 * - Attaches creator ID `req.user._id`.
 * - Returns the saved prompt item with HTTP 201 CREATED status.
 */
const createPromptLibraryItem = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await GeoAiService.createPromptLibraryItem(req.body, userId);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Prompt saved successfully', data: result });
});

/**
 * Controller handler to fetch all curated GEO test prompts.
 *
 * Context & Behavior:
 * - Supplies marketing testers with standardized queries.
 * - Returns list of prompt templates with HTTP 200 OK.
 */
const getPromptLibrary = catchAsync(async (req: Request, res: Response) => {
  const result = await GeoAiService.getPromptLibrary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Prompt library retrieved successfully', data: result });
});

/**
 * Controller handler to delete a prompt template from the library.
 *
 * Context & Behavior:
 * - Removes template specified by `req.params.id`.
 * - Returns HTTP 200 OK with null payload.
 */
const deletePromptLibraryItem = catchAsync(async (req: Request, res: Response) => {
  await GeoAiService.deletePromptLibraryItem(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Prompt deleted successfully', data: null });
});

/**
 * Controller handler to log an actionable optimization recommendation for an AI visibility check.
 *
 * Context & Behavior:
 * - Accepts `aiVisibilityCheckId` and `recommendation` in `req.body`.
 * - Attaches creator ID `req.user._id`.
 * - Returns created recommendation with HTTP 201 CREATED status.
 */
const createRecommendation = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await GeoAiService.createRecommendation(req.body, userId);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Recommendation logged successfully', data: result });
});

/**
 * Controller handler to list all GEO optimization recommendations.
 *
 * Context & Behavior:
 * - Populates parent visibility check details to give context on the failure.
 * - Returns array of recommendations with HTTP 200 OK.
 */
const getRecommendations = catchAsync(async (req: Request, res: Response) => {
  const result = await GeoAiService.getRecommendations();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Recommendations retrieved successfully', data: result });
});

/**
 * Controller handler to update a recommendation's status or description.
 *
 * Context & Behavior:
 * - Identifies recommendation via `req.params.id`.
 * - Modifies status ('open' | 'actioned') or text via `req.body`.
 * - Returns updated recommendation with HTTP 200 OK.
 */
const updateRecommendation = catchAsync(async (req: Request, res: Response) => {
  const result = await GeoAiService.updateRecommendation(req.params.id, req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Recommendation updated successfully', data: result });
});

/**
 * Controller handler to compile an executive GEO summary.
 *
 * Context & Behavior:
 * - Calculates total visibility audits, percentage where Optima Connect was mentioned,
 *   engine-by-engine breakdown, and open recommendation counts.
 * - Returns composite metrics with HTTP 200 OK.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await GeoAiService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

export const GeoAiController = {
  createCheck,
  getAllChecks,
  deleteCheck,
  uploadScreenshot,
  createPromptLibraryItem,
  getPromptLibrary,
  deletePromptLibraryItem,
  createRecommendation,
  getRecommendations,
  updateRecommendation,
  getSummary,
};


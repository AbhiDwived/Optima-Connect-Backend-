import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { TechnicalSeoService } from './technicalSeo.service';

/**
 * Controller handler to record a new technical SEO snapshot.
 *
 * Context & Behavior:
 * - Accepts Core Web Vitals, index counts, and crawl health metrics in `req.body`.
 * - Attaches operator ID `req.user._id` and operator display name `req.user.name`/`req.user.email`.
 * - Returns the saved snapshot record with HTTP 201 CREATED status.
 */
const createSnapshot = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await TechnicalSeoService.createSnapshot(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Snapshot logged successfully', data: result });
});

/**
 * Controller handler to fetch the most recent technical SEO snapshot.
 *
 * Context & Behavior:
 * - Supplies dashboard gauges with latest Core Web Vitals and index coverage numbers.
 * - Returns the latest snapshot or empty payload with HTTP 200 OK.
 */
const getLatestSnapshot = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getLatestSnapshot();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Latest snapshot retrieved successfully', data: result });
});

/**
 * Controller handler to retrieve the chronological history of technical snapshots.
 *
 * Context & Behavior:
 * - Fetches snapshots ordered by date to render historical performance charts.
 * - Returns the array of snapshots with HTTP 200 OK.
 */
const getSnapshotHistory = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getSnapshotHistory();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Snapshot history retrieved successfully', data: result });
});

/**
 * Controller handler to check if a data accuracy banner should be displayed.
 *
 * Context & Behavior:
 * - Checks whether Phase 0 SSR fixes or critical crawler blockers are still pending.
 * - Returns warning metadata if crawler metrics might be skewed by client-side hydration.
 */
const getDataAccuracyBanner = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getDataAccuracyBanner();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Banner status retrieved successfully', data: result });
});

/**
 * Controller handler to compile a high-level Technical SEO executive summary.
 *
 * Context & Behavior:
 * - Aggregates snapshot health, open issues tally, active redirect rules count, and schema completion rate.
 * - Returns composite summary with HTTP 200 OK.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller handler to register a technical or on-page defect.
 *
 * Context & Behavior:
 * - Accepts issue parameters in `req.body` (type, pageUrl, targetUrl, detail, taskRef).
 * - Saves issue in 'open' status and returns the created document with HTTP 201 CREATED status.
 */
const createIssue = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.createIssue(req.body);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Issue logged successfully', data: result });
});

/**
 * Controller handler to retrieve a filtered list of on-page defects.
 *
 * Context & Behavior:
 * - Supports filtering by status ('open' | 'fixed') and issue type via `req.query`.
 * - Returns array of defects with HTTP 200 OK.
 */
const getIssues = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getIssues(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Issues retrieved successfully', data: result });
});

/**
 * Controller handler to update an on-page defect's details or status.
 *
 * Context & Behavior:
 * - Identifies target issue via `req.params.id`.
 * - Applies changes from `req.body` (e.g. marking issue 'fixed').
 * - Returns updated issue document with HTTP 200 OK.
 */
const updateIssue = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.updateIssue(req.params.id, req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Issue updated successfully', data: result });
});

/**
 * Controller handler to delete an on-page defect record.
 *
 * Context & Behavior:
 * - Target issue specified by `req.params.id`.
 * - Permanently removes defect record and returns HTTP 200 OK with null payload.
 */
const deleteIssue = catchAsync(async (req: Request, res: Response) => {
  await TechnicalSeoService.deleteIssue(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Issue deleted successfully', data: null });
});

/**
 * Controller handler to create a new URL redirect rule.
 *
 * Context & Behavior:
 * - Receives `fromPath`, `toPath`, `statusCode`, and `isActive` in `req.body`.
 * - Attaches creator ID `req.user._id`.
 * - Returns the created redirect rule with HTTP 201 CREATED status.
 */
const createRedirect = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await TechnicalSeoService.createRedirect(req.body, userId);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Redirect rule created successfully', data: result });
});

/**
 * Controller handler to list all configured URL redirect rules.
 *
 * Context & Behavior:
 * - Returns list of 301 and 302 redirection paths with HTTP 200 OK.
 */
const getRedirects = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getRedirects();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Redirect rules retrieved successfully', data: result });
});

/**
 * Controller handler to update a URL redirect rule.
 *
 * Context & Behavior:
 * - Target redirect identified via `req.params.id`.
 * - Updates target path or toggles active status based on `req.body`.
 * - Returns updated redirect document with HTTP 200 OK.
 */
const updateRedirect = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.updateRedirect(req.params.id, req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Redirect rule updated successfully', data: result });
});

/**
 * Controller handler to delete a URL redirect rule.
 *
 * Context & Behavior:
 * - Removes rule specified by `req.params.id` and returns HTTP 200 OK with null payload.
 */
const deleteRedirect = catchAsync(async (req: Request, res: Response) => {
  await TechnicalSeoService.deleteRedirect(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Redirect rule deleted successfully', data: null });
});

/**
 * Controller handler to fetch Schema.org structured data coverage across all supported types.
 *
 * Context & Behavior:
 * - Returns implementation status checklist (implemented, partial, missing) with HTTP 200 OK.
 */
const getSchemaCoverage = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getSchemaCoverage();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Schema coverage retrieved successfully', data: result });
});

/**
 * Controller handler to update the implementation status of a Schema.org type.
 *
 * Context & Behavior:
 * - Identifies schema by `req.params.schemaType`.
 * - Applies status and notes from `req.body`.
 * - Returns updated coverage record with HTTP 200 OK.
 */
const updateSchemaCoverage = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.updateSchemaCoverage(req.params.schemaType, req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Schema coverage updated successfully', data: result });
});

/**
 * Controller handler to append a client-side JavaScript execution error to the latest snapshot.
 *
 * Context & Behavior:
 * - Ingests `message` and optional `pageUrl` from `req.body`.
 * - Appends error into `TechnicalSnapshot.jsErrors` array.
 * - Returns HTTP 201 CREATED status with updated error list.
 */
const logJsError = catchAsync(async (req: Request, res: Response) => {
  const { message, pageUrl } = req.body;
  const result = await TechnicalSeoService.logJsError(message, pageUrl);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'JS error logged successfully', data: result });
});

/**
 * Controller handler to record a structured data test result for a page.
 *
 * Context & Behavior:
 * - Accepts `pageUrl`, `schemaType`, `passed`, and notes in `req.body`.
 * - Returns the logged test record with HTTP 201 CREATED status.
 */
const addStructuredDataTest = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.addStructuredDataTest(req.body);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Structured data test logged successfully', data: result });
});

/**
 * Controller handler to list recent structured data verification tests.
 *
 * Context & Behavior:
 * - Fetches testing history to audit rich snippet validation outcomes.
 * - Returns test results with HTTP 200 OK.
 */
const getStructuredDataTests = catchAsync(async (req: Request, res: Response) => {
  const result = await TechnicalSeoService.getStructuredDataTests();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Structured data tests retrieved successfully', data: result });
});

/**
 * Controller handler to validate robots.txt live against target host with SSRF protection.
 *
 * Context & Behavior:
 * - Target domain extracted from `req.query.baseUrl` (defaults to 'https://optimaconnect.in').
 * - Validates URL format and blocks loopback/private subnets before fetching.
 * - Parses directives and returns validation report with HTTP 200 OK.
 */
const validateRobotsTxt = catchAsync(async (req: Request, res: Response) => {
  const baseUrl = (req.query.baseUrl as string) || 'https://optimaconnect.in';
  const result = await TechnicalSeoService.validateRobotsTxt(baseUrl);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'robots.txt validated successfully', data: result });
});

/**
 * Controller handler to inspect XML sitemap live against target host with SSRF protection.
 *
 * Context & Behavior:
 * - Target domain extracted from `req.query.baseUrl`.
 * - Validates URL format and blocks private IP ranges before fetching.
 * - Confirms XML payload and URL count, returning inspection report with HTTP 200 OK.
 */
const validateSitemap = catchAsync(async (req: Request, res: Response) => {
  const baseUrl = (req.query.baseUrl as string) || 'https://optimaconnect.in';
  const result = await TechnicalSeoService.validateSitemap(baseUrl);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Sitemap validated successfully', data: result });
});

export const TechnicalSeoController = {
  createSnapshot,
  getLatestSnapshot,
  getSnapshotHistory,
  getDataAccuracyBanner,
  getSummary,
  createIssue,
  getIssues,
  updateIssue,
  deleteIssue,
  createRedirect,
  getRedirects,
  updateRedirect,
  deleteRedirect,
  getSchemaCoverage,
  updateSchemaCoverage,
  logJsError,
  addStructuredDataTest,
  getStructuredDataTests,
  validateRobotsTxt,
  validateSitemap,
};


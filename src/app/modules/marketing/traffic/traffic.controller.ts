import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { TrafficService } from './traffic.service';

/**
 * Controller handler to record a KPI traffic metric data point.
 *
 * Context & Behavior:
 * - Accepts metricKey, date, numeric value, unit, and source in `req.body`.
 * - Attaches operator ID `req.user._id` and operator display name `req.user.name`/`req.user.email`.
 * - Returns the created metric record with HTTP 201 CREATED status.
 */
const createKpiMetric = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await TrafficService.createKpiMetric(req.body, userId, userName);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'KPI metric logged successfully',
    data: result,
  });
});

/**
 * Controller handler to query KPI metrics filtered by key and date range.
 *
 * Context & Behavior:
 * - Accepts filter query parameters in `req.query` (e.g., metricKey, from, to).
 * - Returns matching time-series records ordered chronologically with HTTP 200 OK.
 */
const getKpiMetrics = catchAsync(async (req: Request, res: Response) => {
  const result = await TrafficService.getKpiMetrics(req.query);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'KPI metrics retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to delete an individual KPI metric record.
 *
 * Context & Behavior:
 * - Target record specified by route parameter `req.params.id`.
 * - Permanently removes metric and returns HTTP 200 OK with null payload.
 */
const deleteKpiMetric = catchAsync(async (req: Request, res: Response) => {
  await TrafficService.deleteKpiMetric(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'KPI metric deleted successfully',
    data: null,
  });
});

/**
 * Controller handler to upsert landing page behavioral metrics.
 *
 * Context & Behavior:
 * - Accepts URL, sessions, bounce rate, device, and conversion metrics in `req.body`.
 * - Attaches creator ID `req.user._id`.
 * - Inserts or updates metric record and returns HTTP 201 CREATED status.
 */
const upsertLandingPage = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await TrafficService.upsertLandingPage(req.body, userId);
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Landing page metric saved successfully',
    data: result,
  });
});

/**
 * Controller handler to fetch top landing pages ranked by traffic.
 *
 * Context & Behavior:
 * - Supplies marketing analytics dashboards with high-intent landing page reports.
 * - Returns array of landing page metrics with HTTP 200 OK.
 */
const getLandingPages = catchAsync(async (req: Request, res: Response) => {
  const result = await TrafficService.getLandingPages();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Landing page metrics retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to delete a landing page metric record.
 *
 * Context & Behavior:
 * - Target record specified by `req.params.id`.
 * - Permanently removes record and returns HTTP 200 OK with null payload.
 */
const deleteLandingPage = catchAsync(async (req: Request, res: Response) => {
  await TrafficService.deleteLandingPage(req.params.id);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Landing page metric deleted successfully',
    data: null,
  });
});

/**
 * Controller handler to fetch eCommerce conversion funnel drop-off metrics.
 *
 * Context & Behavior:
 * - Accepts optional date boundary query params `req.query.from` and `req.query.to`.
 * - Aggregates productViews -> addToCart -> checkout -> purchases stages.
 * - Returns funnel drop-off percentages with HTTP 200 OK.
 */
const getFunnel = catchAsync(async (req: Request, res: Response) => {
  const { from, to } = req.query as { from?: string; to?: string };
  const result = await TrafficService.getFunnel(from, to);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Funnel retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to fetch high-level traffic summary overview.
 *
 * Context & Behavior:
 * - Aggregates total sessions, organic search share, and aggregate conversion rate.
 * - Returns composite summary with HTTP 200 OK.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await TrafficService.getSummary();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Traffic summary retrieved successfully',
    data: result,
  });
});

/**
 * Controller handler to log Google PageSpeed Lighthouse audit scores.
 *
 * Context & Behavior:
 * - Accepts `pageUrl`, `mobileScore`, `desktopScore`, and `source` in `req.body`.
 * - Returns the created snapshot with HTTP 201 CREATED status.
 */
const logPageSpeed = catchAsync(async (req: Request, res: Response) => {
  const result = await TrafficService.logPageSpeed(req.body);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Page speed logged successfully', data: result });
});

/**
 * Controller handler to retrieve PageSpeed audit history.
 *
 * Context & Behavior:
 * - Supports filtering by specific URL via `req.query.pageUrl`.
 * - Returns audit history with HTTP 200 OK.
 */
const getPageSpeedHistory = catchAsync(async (req: Request, res: Response) => {
  const { pageUrl } = req.query as { pageUrl?: string };
  const result = await TrafficService.getPageSpeedHistory(pageUrl);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Page speed history retrieved successfully', data: result });
});

/**
 * Controller handler to configure Microsoft Clarity session recording deep links.
 *
 * Context & Behavior:
 * - Extracts `pageUrl`, `clarityViewUrl`, and `clarityProjectId` from `req.body`.
 * - Upserts link record and returns saved document with HTTP 200 OK.
 */
const setClarityLink = catchAsync(async (req: Request, res: Response) => {
  const { pageUrl, clarityViewUrl, clarityProjectId } = req.body;
  const result = await TrafficService.setClarityLink(pageUrl, clarityViewUrl, clarityProjectId);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Clarity link saved successfully', data: result });
});

/**
 * Controller handler to list configured Microsoft Clarity recording deep links.
 *
 * Context & Behavior:
 * - Supplies URL list and direct replay links with HTTP 200 OK.
 */
const getClarityLinks = catchAsync(async (req: Request, res: Response) => {
  const result = await TrafficService.getClarityLinks();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Clarity links retrieved successfully', data: result });
});

/**
 * Controller handler to retrieve entry vs exit URL behavioral breakdown.
 *
 * Context & Behavior:
 * - Aggregates landing page metric roles to contrast entry doorways against exit leaks.
 * - Returns segmented analysis with HTTP 200 OK.
 */
const getEntryExitBreakdown = catchAsync(async (req: Request, res: Response) => {
  const result = await TrafficService.getEntryExitBreakdown();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Entry/exit breakdown retrieved successfully', data: result });
});

export const TrafficController = {
  createKpiMetric,
  getKpiMetrics,
  deleteKpiMetric,
  upsertLandingPage,
  getLandingPages,
  deleteLandingPage,
  getFunnel,
  getSummary,
  logPageSpeed,
  getPageSpeedHistory,
  setClarityLink,
  getClarityLinks,
  getEntryExitBreakdown,
};


import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { CampaignService } from './campaign.service';

/**
 * Controller: Creates a new marketing campaign entry.
 * Request: req.body containing campaign specifications and metrics; req.user for audit attribution.
 * Response: 201 Created with the created campaign document.
 */
const createCampaign = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await CampaignService.createCampaign(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Campaign created successfully', data: result });
});

/**
 * Controller: Retrieves marketing campaigns filtered by channel and date range.
 * Request: req.query containing optional channel, from, to strings.
 * Response: 200 OK with array of campaign documents.
 */
const getAllCampaigns = catchAsync(async (req: Request, res: Response) => {
  const result = await CampaignService.getAllCampaigns(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Campaigns retrieved successfully', data: result });
});

/**
 * Controller: Generates cumulative cross-channel summary of ad investments and returns.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with totalSpend, totalSales, avgRoas, and channel breakdowns.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await CampaignService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller: Updates an existing campaign record.
 * Request: req.params.id - Campaign ID; req.body - Updated fields; req.user - Actor tracking.
 * Response: 200 OK with the updated campaign document.
 */
const updateCampaign = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await CampaignService.updateCampaign(req.params.id, req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Campaign updated successfully', data: result });
});

/**
 * Controller: Soft-deletes a campaign by archiving it into the trash collection.
 * Request: req.params.id - Campaign ID; req.user - Actor tracking.
 * Response: 200 OK with confirmation message.
 */
const deleteCampaign = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await CampaignService.deleteCampaign(req.params.id, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Campaign moved to Trash', data: null });
});

export const CampaignController = {
  createCampaign,
  getAllCampaigns,
  getSummary,
  updateCampaign,
  deleteCampaign,
};


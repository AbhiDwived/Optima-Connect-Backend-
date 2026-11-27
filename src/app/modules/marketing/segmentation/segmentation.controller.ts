import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { SegmentationService } from './segmentation.service';

/**
 * Controller: Manually assigns a commercial classification tag (e.g. distributor, dealer) to a customer.
 * Request: req.body - { userId, segment }; req.user - Admin ID performing the assignment.
 * Response: 201 Created with the new segment tag document.
 */
const setBusinessTypeTag = catchAsync(async (req: Request, res: Response) => {
  const { userId, segment } = req.body;
  const assignedBy = req.user?._id;
  const result = await SegmentationService.setBusinessTypeTag(userId, segment, assignedBy);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Segment tag set successfully', data: result });
});

/**
 * Controller: Re-analyzes order history to automatically update behavioral segments (VIP, repeat, inactive).
 * Request: req.body - Optional custom thresholds { vipThreshold, inactiveDays }.
 * Response: 200 OK with counts of recomputed segments.
 */
const recompute = catchAsync(async (req: Request, res: Response) => {
  const { vipThreshold, inactiveDays } = req.body;
  const result = await SegmentationService.recomputeBehavioralSegments(vipThreshold, inactiveDays);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Behavioral segments recomputed successfully', data: result });
});

/**
 * Controller: Retrieves list of customer segment tags with optional segment filter.
 * Request: req.query containing optional segment string.
 * Response: 200 OK with populated customer details.
 */
const getTags = catchAsync(async (req: Request, res: Response) => {
  const result = await SegmentationService.getTags(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Segment tags retrieved successfully', data: result });
});

/**
 * Controller: Generates summary of segmented buyer populations.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with totalTagged buyer count and counts by segment type.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await SegmentationService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

export const SegmentationController = {
  setBusinessTypeTag,
  recompute,
  getTags,
  getSummary,
};


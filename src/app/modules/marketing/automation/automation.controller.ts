import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { AutomationService } from './automation.service';

/**
 * Controller: Creates a new marketing automation rule.
 * Request: req.body containing trigger and action configurations; req.user for audit attribution.
 * Response: 201 Created with the created rule document.
 */
const createRule = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const result = await AutomationService.createRule(req.body, userId);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Rule created successfully', data: result });
});

/**
 * Controller: Retrieves all configured marketing automation rules.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with array of rule documents.
 */
const getAllRules = catchAsync(async (req: Request, res: Response) => {
  const result = await AutomationService.getAllRules();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Rules retrieved successfully', data: result });
});

/**
 * Controller: Modifies an existing automation rule.
 * Request: req.params.id - Rule ID; req.body - Updated parameters.
 * Response: 200 OK with updated rule document.
 */
const updateRule = catchAsync(async (req: Request, res: Response) => {
  const result = await AutomationService.updateRule(req.params.id, req.body);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Rule updated successfully', data: result });
});

/**
 * Controller: Deletes an automation rule by its database ID.
 * Request: req.params.id - Rule ID.
 * Response: 200 OK with confirmation message.
 */
const deleteRule = catchAsync(async (req: Request, res: Response) => {
  await AutomationService.deleteRule(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Rule deleted successfully', data: null });
});

/**
 * Controller: Triggers immediate batch evaluation of all active automation rules.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with number of triggered rules.
 */
const runRules = catchAsync(async (req: Request, res: Response) => {
  const result = await AutomationService.runRules();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Rules evaluated successfully', data: result });
});

export const AutomationController = {
  createRule,
  getAllRules,
  updateRule,
  deleteRule,
  runRules,
};


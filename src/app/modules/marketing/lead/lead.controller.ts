import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { LeadService } from './lead.service';

/**
 * Controller: Creates a new lead manually.
 * Request: req.body - Lead information; req.user - Actor tracking.
 * Response: 201 Created with the created lead document.
 */
const createLead = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await LeadService.createLead(req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Lead created successfully', data: result });
});

/**
 * Controller: Retrieves a filtered list of CRM leads.
 * Request: req.query containing optional stage, sourceType, search strings.
 * Response: 200 OK with matching leads.
 */
const getAllLeads = catchAsync(async (req: Request, res: Response) => {
  const result = await LeadService.getAllLeads(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Leads retrieved successfully', data: result });
});

/**
 * Controller: Retrieves high-level pipeline funnel statistics and recent velocity.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with total leads, counts by stage, and new leads added this week.
 */
const getSummary = catchAsync(async (req: Request, res: Response) => {
  const result = await LeadService.getSummary();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Summary retrieved successfully', data: result });
});

/**
 * Controller: Retrieves complete profile and chronological interaction history for a lead.
 * Request: req.params.id - The lead document ID.
 * Response: 200 OK with lead profile and activities array.
 */
const getLeadDetail = catchAsync(async (req: Request, res: Response) => {
  const result = await LeadService.getLeadDetail(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Lead detail retrieved successfully', data: result });
});

/**
 * Controller: Modifies lead fields or updates pipeline stage.
 * Request: req.params.id - Lead ID; req.body - Updated fields; req.user - Actor tracking.
 * Response: 200 OK with updated lead document.
 */
const updateLead = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const result = await LeadService.updateLead(req.params.id, req.body, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Lead updated successfully', data: result });
});

/**
 * Controller: Adds a sales activity note or schedules a follow-up reminder for a lead.
 * Request: req.params.id - Lead ID; req.body - { type, body, remindAt }; req.user - Actor tracking.
 * Response: 201 Created with new activity record.
 */
const addActivity = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  const { type, body, remindAt } = req.body;
  const result = await LeadService.addActivity(req.params.id, type, body, remindAt, userId, userName);
  sendResponse(res, { statusCode: httpStatus.CREATED, success: true, message: 'Activity logged successfully', data: result });
});

/**
 * Controller: Soft-deletes a lead by moving it to the trash collection.
 * Request: req.params.id - Lead ID; req.user - Actor tracking.
 * Response: 200 OK with confirmation message.
 */
const deleteLead = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  const userName = req.user?.name || req.user?.email;
  await LeadService.deleteLead(req.params.id, userId, userName);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Lead moved to Trash', data: null });
});

export const LeadController = {
  createLead,
  getAllLeads,
  getSummary,
  getLeadDetail,
  updateLead,
  addActivity,
  deleteLead,
};


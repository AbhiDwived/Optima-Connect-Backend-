import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { SubscriptionService } from './subscription.service';

/**
 * Retrieve all subscription plans.
 * Used by the merchant portal to display available subscription tiers and feature matrices.
 *
 * @param _req Express Request
 * @param res Express Response returning array of subscription plans
 */
const getPlans = catchAsync(async (_req: Request, res: Response) => {
	const result = await SubscriptionService.getAllPlans();
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Subscription plans retrieved successfully',
		data: result,
	});
});

/**
 * Create a new subscription plan tier.
 * Restricted to administrators to define pricing, duration, and feature packages.
 *
 * @param req Express Request containing plan attributes in body
 * @param res Express Response returning HTTP 201 with created plan document
 */
const createPlan = catchAsync(async (req: Request, res: Response) => {
	const result = await SubscriptionService.createPlan(req.body);

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: 'Subscription plan created successfully',
		data: result,
	});
});

/**
 * Submit a subscription payment request for administrative verification.
 * Automatically binds caller identity from session (`req.user.email` and `req.user.name`).
 *
 * @param req Express Request containing planId, planTitle, price, paymentMethod, and transactionId
 * @param res Express Response returning HTTP 201 with submitted request document
 */
const submitRequest = catchAsync(async (req: Request, res: Response) => {
	const sellerEmail = req.user.email;
	const sellerName = req.user.name;
	const result = await SubscriptionService.createRequest({ ...req.body, sellerEmail, sellerName });

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: 'Subscription request submitted successfully',
		data: result,
	});
});

/**
 * Submit a request to switch the merchant's monetization model to commission-based pricing.
 * Binds caller identity from session (`req.user.email` and `req.user.name`).
 *
 * @param req Express Request containing currentModel and reason in body
 * @param res Express Response returning HTTP 201 with submitted request document
 */
const submitCommissionRequest = catchAsync(async (req: Request, res: Response) => {
	const sellerEmail = req.user.email;
	const sellerName = req.user.name;
	const result = await SubscriptionService.createCommissionRequest({ ...req.body, sellerEmail, sellerName });

	sendResponse(res, {
		statusCode: httpStatus.CREATED,
		success: true,
		message: 'Commission request submitted successfully',
		data: result,
	});
});

/**
 * Retrieve the historical list of subscription requests submitted by the authenticated seller.
 * Enforces tenant isolation using `req.user.email`.
 *
 * @param req Express Request containing authenticated seller in `req.user`
 * @param res Express Response returning array of seller requests
 */
const getRequestsBySeller = catchAsync(async (req: Request, res: Response) => {
	const email = req.user.email;
	const result = await SubscriptionService.getRequestsBySeller(email);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Subscription requests retrieved for seller',
		data: result,
	});
});

/**
 * Retrieve all pending subscription and model-switch requests awaiting administrative review.
 * Restricted to administrator accounts.
 *
 * @param _req Express Request
 * @param res Express Response returning array of pending request documents
 */
const getPending = catchAsync(async (_req: Request, res: Response) => {
	const result = await SubscriptionService.getPendingRequests();
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Pending subscription requests fetched',
		data: result,
	});
});

/**
 * Approve a pending subscription or model-switch request by ID.
 * Restricted to administrators. For commission switch requests, requires `commissionPercentage`.
 * Extends seller validity or updates monetization model and dispatches confirmation email.
 *
 * @param req Express Request with param `id` and body `commissionPercentage`
 * @param res Express Response confirming approval
 */
const approveRequest = catchAsync(async (req: Request, res: Response) => {
	const { commissionPercentage } = req.body;
	const result = await SubscriptionService.approveRequest(req.params.id, commissionPercentage);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Request approved successfully',
		data: result,
	});
});

/**
 * Reject a pending subscription or model-switch request by ID.
 * Restricted to administrators. Marks status as 'rejected' and emails the seller.
 *
 * @param req Express Request with param `id`
 * @param res Express Response confirming rejection
 */
const rejectRequest = catchAsync(async (req: Request, res: Response) => {
	const result = await SubscriptionService.rejectRequest(req.params.id);
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Subscription request rejected',
		data: result,
	});
});

export const SubscriptionController = {
	getPlans,
	createPlan,
	submitRequest,
	submitCommissionRequest,
	getRequestsBySeller,
	getPending,
	approveRequest,
	rejectRequest,
};

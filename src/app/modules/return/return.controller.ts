import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import AppError from '../../errors/AppError';
import { ReturnRefundService } from './return.service';
import { Seller } from '../seller/seller.model';
import logger from '../../utils/logger';
import { AccessibleReturn, AccessRequestUser } from '../../interface/accessControl';

/**
 * Access control guard ensuring multi-tenant isolation on individual return requests:
 * 1. Admins have universal read access for customer support and dispute resolution.
 * 2. Customers are strictly restricted to return requests they personally created (`userId === reqUser._id`).
 * 3. Sellers can only view return requests for orders fulfilling their merchant products (`seller.userEmail === reqUser.email`).
 * Throws 403 Forbidden if the caller has no legitimate relationship to the RMA ticket.
 */
const assertCanAccessReturn = async (returnReq: AccessibleReturn | null | undefined, reqUser: AccessRequestUser | null | undefined) => {
  if (!returnReq) {
    throw new AppError(httpStatus.NOT_FOUND, 'Return request not found');
  }
  if (!reqUser) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Authentication required');
  }
  if (reqUser.role === 'admin') return;
  if (returnReq.userId?.toString() === reqUser._id?.toString()) return;
  if (reqUser.role === 'seller') {
    const sellerIdRef = (returnReq.sellerId as { _id?: unknown } | null | undefined)?._id ?? returnReq.sellerId;
    const seller = await Seller.findById(sellerIdRef);
    if (seller?.userEmail === reqUser.email) return;
  }
  throw new AppError(httpStatus.FORBIDDEN, 'You do not have access to this return request');
};

/**
 * Creates a new return or exchange request on behalf of the authenticated customer.
 * Binds `userId` directly from the authenticated session (`req.user._id`), preventing
 * impersonation. Validates items, reasons, and quantities against the checkout order.
 */
const createReturnRefundRequest = catchAsync(async (req: Request, res: Response) => {
  const userId = req.user?._id;
  logger.info('User ID:', userId);

  const result = await ReturnRefundService.createReturnRefundRequest({
    ...req.body,
    userId: userId
  });

  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Return & Refund request created successfully',
    data: result
  });
});

/**
 * Records the merchant's initial review decision on a return request.
 * Extracts `rmaId` from route params and decision details from request body.
 * If approved, automatically initiates reverse pickup booking via Shiprocket integration.
 */
const sellerResponse = catchAsync(async (req: Request, res: Response) => {
  const { rmaId } = req.params;
  const { decision, message } = req.body;
  const sellerId = req.user?._id;

  const result = await ReturnRefundService.sellerResponse(rmaId, sellerId, decision, message);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Seller response recorded successfully',
    data: result
  });
});

/**
 * Applies an administrative arbitration override to a return or exchange request.
 * Enables platform staff to approve or reject disputed returns overriding seller decisions.
 */
const adminOverride = catchAsync(async (req: Request, res: Response) => {
  const { rmaId } = req.params;
  const { decision, message } = req.body;
  const adminId = req.user?._id;

  const result = await ReturnRefundService.adminOverride(rmaId, adminId, decision, message);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Admin override applied successfully',
    data: result
  });
});

/**
 * Records a merchant's warehouse quality check (QC) verdict after inspecting returned goods.
 * A 'PASS' verdict automatically triggers financial refund processing or confirms replacement.
 * A 'FAIL' verdict transitions the RMA to 'QC_REJECTED' with inspection notes.
 */
const sellerQcDecision = catchAsync(async (req: Request, res: Response) => {
  const { rmaId } = req.params;
  const { decision, notes } = req.body;
  const sellerId = req.user?._id;

  const result = await ReturnRefundService.qcDecision(rmaId, sellerId, 'seller', decision, notes);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quality-check decision recorded successfully',
    data: result
  });
});

/**
 * Records an administrator's warehouse quality check (QC) verdict on an escalated return.
 */
const adminQcDecision = catchAsync(async (req: Request, res: Response) => {
  const { rmaId } = req.params;
  const { decision, notes } = req.body;
  const adminId = req.user?._id;

  const result = await ReturnRefundService.qcDecision(rmaId, adminId, 'admin', decision, notes);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Quality-check decision recorded successfully',
    data: result
  });
});

/**
 * Retrieves return and exchange requests with role-enforced tenancy filtering:
 * - Customers: Automatically filtered to `userId === req.user._id`.
 * - Sellers: Automatically filtered to `sellerId === seller._id` derived from `req.user.email`.
 * - Admins: Permitted to query globally or filter by a specific `userId`.
 */
const getReturnRefundRequests = catchAsync(async (req: Request, res: Response) => {
  const { userId, status } = req.query;
  const filters: Record<string, unknown> = {};
  const reqUser = req.user;

  if (reqUser?.role === 'user') {

    filters.userId = reqUser._id;
  } else if (reqUser?.role === 'seller') {

    const seller = await Seller.findOne({ userEmail: reqUser.email });
    if (!seller) {
      throw new AppError(httpStatus.FORBIDDEN, 'No seller profile found for this account');
    }
    filters.sellerId = seller._id;
  } else if (reqUser?.role === 'admin' && userId) {
    filters.userId = userId;
  }

  if (status) filters.status = status;

  const result = await ReturnRefundService.getReturnRefundRequests(filters);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Return & Refund requests retrieved successfully',
    data: result
  });
});

/**
 * Fetches an individual return request by its ID, enforcing strict multi-tenant authorization
 * via `assertCanAccessReturn` so unauthorized users cannot view third-party tickets.
 */
const getReturnRefundById = catchAsync(async (req: Request, res: Response) => {
  const { rmaId } = req.params;
  const result = await ReturnRefundService.getReturnRefundById(rmaId);
  await assertCanAccessReturn(result, req.user);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Return & Refund request retrieved successfully',
    data: result
  });
});

/**
 * Administrative diagnostic endpoint querying live payment gateway refund status
 * for online transactions (HDFC SmartGateway / Juspay) associated with the return.
 */
const getGatewayRefundStatus = catchAsync(async (req: Request, res: Response) => {
  const { rmaId } = req.params;
  const result = await ReturnRefundService.getGatewayRefundStatus(rmaId);

  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Gateway refund status retrieved successfully',
    data: result
  });
});

export const ReturnRefundController = {
  createReturnRefundRequest,
  sellerResponse,
  adminOverride,
  sellerQcDecision,
  adminQcDecision,
  getReturnRefundRequests,
  getReturnRefundById,
  getGatewayRefundStatus
};
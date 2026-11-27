import { Router } from 'express';
import { ReturnRefundController } from './return.controller';
import { auth } from '../../middlewares/auth';
import { USER_ROLE } from '../user/user.constants';
import validateRequest from '../../middlewares/validateRequest';
import { ReturnValidation } from './return.validation';

const router = Router();

/**
 * POST /api/v1/return/create
 * Creates a new return or exchange request for a completed checkout order.
 * Allowed Roles: 'user'
 * Restrictions: Customer session required; validates requested products against original order items and quantities.
 */
router.post(
  '/create',
  auth(USER_ROLE.user),
  validateRequest(ReturnValidation.createReturnRefundValidationSchema),
  ReturnRefundController.createReturnRefundRequest,
);

/**
 * GET /api/v1/return/user
 * Retrieves the authenticated customer's return and exchange history.
 * Allowed Roles: 'user'
 * Restrictions: Automatically scoped to `req.user._id` to prevent cross-account data leakage.
 */
router.get('/user', auth(USER_ROLE.user), ReturnRefundController.getReturnRefundRequests);

/**
 * PUT /api/v1/return/seller/:rmaId/response
 * Records the merchant's decision ('APPROVED', 'REJECTED') on an open return request.
 * Allowed Roles: 'seller'
 * Restrictions: Restricted to the seller fulfilling the items; approving triggers automated Shiprocket reverse pickup.
 */
router.put(
  '/seller/:rmaId/response',
  auth(USER_ROLE.seller),
  validateRequest(ReturnValidation.decisionValidationSchema),
  ReturnRefundController.sellerResponse,
);

/**
 * PUT /api/v1/return/seller/:rmaId/qc-decision
 * Records the merchant's physical warehouse quality check verdict ('PASS', 'FAIL') upon package arrival.
 * Allowed Roles: 'seller'
 * Restrictions: Item must have arrived at warehouse; passing triggers financial refund or exchange confirmation.
 */
router.put(
  '/seller/:rmaId/qc-decision',
  auth(USER_ROLE.seller),
  validateRequest(ReturnValidation.qcDecisionValidationSchema),
  ReturnRefundController.sellerQcDecision,
);

/**
 * GET /api/v1/return/seller
 * Retrieves all return and exchange requests filed for the authenticated merchant's products.
 * Allowed Roles: 'seller'
 * Restrictions: Automatically scoped to the seller's merchant profile.
 */
router.get('/seller', auth(USER_ROLE.seller), ReturnRefundController.getReturnRefundRequests);

/**
 * PUT /api/v1/return/admin/:rmaId/override
 * Overrides a seller's rejection or review decision via administrative mediation.
 * Allowed Roles: 'admin'
 * Restrictions: Platform administrators only; can approve or reject contested buyer returns.
 */
router.put(
  '/admin/:rmaId/override',
  auth(USER_ROLE.admin),
  validateRequest(ReturnValidation.decisionValidationSchema),
  ReturnRefundController.adminOverride,
);

/**
 * PUT /api/v1/return/admin/:rmaId/qc-decision
 * Overrides or executes quality check inspection verdicts on behalf of the marketplace.
 * Allowed Roles: 'admin'
 * Restrictions: Platform administrators only.
 */
router.put(
  '/admin/:rmaId/qc-decision',
  auth(USER_ROLE.admin),
  validateRequest(ReturnValidation.qcDecisionValidationSchema),
  ReturnRefundController.adminQcDecision,
);

/**
 * GET /api/v1/return/admin
 * Lists all marketplace return and exchange requests across all sellers and buyers.
 * Allowed Roles: 'admin'
 * Restrictions: Platform administrators only; supports filtering by user ID and lifecycle status.
 */
router.get('/admin', auth(USER_ROLE.admin), ReturnRefundController.getReturnRefundRequests);

/**
 * GET /api/v1/return/admin/:rmaId/gateway-refund-status
 * Inspects real-time payment gateway refund reconciliation status for online payments.
 * Allowed Roles: 'admin'
 * Restrictions: Platform administrators only; queries HDFC SmartGateway / Juspay APIs.
 */
router.get('/admin/:rmaId/gateway-refund-status', auth(USER_ROLE.admin), ReturnRefundController.getGatewayRefundStatus);

/**
 * GET /api/v1/return/:rmaId
 * Fetches detailed information for an individual return & exchange ticket.
 * Allowed Roles: 'user', 'seller', 'admin'
 * Restrictions: Guarded by controller ownership assertion ensuring only the buyer, seller, or admin can access.
 */
router.get('/:rmaId', auth(USER_ROLE.user, USER_ROLE.seller, USER_ROLE.admin), ReturnRefundController.getReturnRefundById);

export const ReturnRefundRoutes = router;
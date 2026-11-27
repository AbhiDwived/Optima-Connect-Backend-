import express from 'express';
import {
	handleCreateSellerRequest,
	handleApproveSellerRequest,
	handleRejectSellerRequest,
	handleGetSellerRequests,
	handleGetOwnSellerRequests,
	handleDeleteSellerRequest,
} from './sellerRequest.controller';
import adminMiddleware from '../../middlewares/adminAuthorization';
import authenticate from '../../middlewares/authenticate';

const router = express.Router();

/**
 * Route: POST /api/v1/seller-request/create
 * Description: Submits a new merchant/vendor onboarding application.
 *              Validates that the user's phone number is already verified and ensures no duplicate
 *              pending request exists for this account.
 * Access / Role: Authenticated user.
 * Middleware: authenticate
 */
router.post('/create', authenticate, handleCreateSellerRequest);

/**
 * Route: GET /api/v1/seller-request/my-requests
 * Description: Retrieves all seller onboarding applications previously submitted by the caller.
 * Access / Role: Authenticated user.
 * Middleware: authenticate
 */
router.get('/my-requests', authenticate, handleGetOwnSellerRequests);

/**
 * Route: PUT /api/v1/seller-request/approve/:requestId
 * Description: Approves a pending seller application. Transitions status to 'approved' and dispatches
 *              automated multi-channel notifications (transactional HTML email + WhatsApp message).
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.put('/approve/:requestId', authenticate, adminMiddleware, handleApproveSellerRequest);

/**
 * Route: PUT /api/v1/seller-request/reject/:requestId
 * Description: Rejects a pending seller application. Transitions status to 'rejected' and dispatches
 *              explanatory email and WhatsApp notification with support contact instructions.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.put('/reject/:requestId', authenticate, adminMiddleware, handleRejectSellerRequest);

/**
 * Route: DELETE /api/v1/seller-request/:requestId
 * Description: Permanently deletes a seller onboarding application from admin view.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.delete('/:requestId', authenticate, adminMiddleware, handleDeleteSellerRequest);

/**
 * Route: GET /api/v1/seller-request/all
 * Description: Retrieves all seller onboarding requests platform-wide for administrative review,
 *              sorted reverse-chronologically with applicant name and email populated.
 * Access / Role: Authenticated Admin only.
 * Middleware: authenticate, adminMiddleware
 */
router.get('/all', authenticate, adminMiddleware, handleGetSellerRequests);

export const RoutesForSeller = router;


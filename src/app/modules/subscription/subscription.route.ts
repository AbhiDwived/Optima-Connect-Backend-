import express from 'express';
import { SubscriptionController } from './subscription.controller';
import authenticate from '../../middlewares/authenticate';
import adminMiddleware from '../../middlewares/adminAuthorization';
import sellerAdminMiddleware from '../../middlewares/sellerAdminAuthorization';

const router = express.Router();

/**
 * GET /api/subscription/plans
 * Retrieve all subscription plans.
 * Publicly accessible to show pricing options to prospective and registered sellers.
 */
router.get('/plans', SubscriptionController.getPlans);

/**
 * POST /api/subscription/request
 * Submit a subscription renewal or purchase request with payment transaction reference.
 * Restricted to authenticated sellers and administrators.
 */
router.post('/request', authenticate, sellerAdminMiddleware, SubscriptionController.submitRequest);

/**
 * POST /api/subscription/commission-request
 * Submit a request to transition merchant pricing model to commission-based rates.
 * Restricted to authenticated sellers and administrators.
 */
router.post('/commission-request', authenticate, sellerAdminMiddleware, SubscriptionController.submitCommissionRequest);

/**
 * GET /api/subscription/my-requests
 * Retrieve historical subscription and model-switch requests for the authenticated seller.
 * Restricted to authenticated sellers and administrators.
 */
router.get('/my-requests', authenticate, sellerAdminMiddleware, SubscriptionController.getRequestsBySeller);

/**
 * POST /api/subscription/plans
 * Create a new subscription tier with duration, pricing, and feature list.
 * Restricted strictly to platform administrators.
 */
router.post('/plans', authenticate, adminMiddleware, SubscriptionController.createPlan);

/**
 * GET /api/subscription/pending
 * Retrieve all pending subscription and switch requests awaiting audit.
 * Restricted strictly to platform administrators.
 */
router.get('/pending', authenticate, adminMiddleware, SubscriptionController.getPending);

/**
 * PATCH /api/subscription/approve/:id
 * Approve a subscription or model-switch request, extending validity or setting commission rate.
 * Restricted strictly to platform administrators.
 */
router.patch('/approve/:id', authenticate, adminMiddleware, SubscriptionController.approveRequest);

/**
 * PATCH /api/subscription/reject/:id
 * Reject a subscription or model-switch request and dispatch notification to seller.
 * Restricted strictly to platform administrators.
 */
router.patch('/reject/:id', authenticate, adminMiddleware, SubscriptionController.rejectRequest);

export const SubscriptionRoutes = router;

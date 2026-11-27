import express from 'express';
import { PaymentController } from './payment.controller';
import { paymentCreateOrderRateLimiter, paymentGatewayRateLimiter } from '../../middlewares/rateLimiter';
import validateRequest from '../../middlewares/validateRequest';
import { PaymentValidation } from './payment.validation';
import authenticate from '../../middlewares/authenticate';
import customerOnly from '../../middlewares/customerOnly';

const router = express.Router();

/**
 * POST /api/v1/payment/create-order
 * Creates a new payment gateway session (HDFC SmartGateway / Juspay).
 * Validates the requested amount against the true database order total,
 * enforces customer authentication, and applies anti-abuse rate limits.
 */
router.post(
	'/create-order',
	authenticate,
	customerOnly,
	paymentCreateOrderRateLimiter,
	validateRequest(PaymentValidation.createOrderValidationSchema),
	PaymentController.createOrder,
);

/**
 * POST /api/v1/payment/verify
 * Verifies the payment transaction status directly with the payment gateway.
 * Rate-limited to prevent brute-force order scanning.
 */
router.post(
	'/verify',
	paymentGatewayRateLimiter,
	validateRequest(PaymentValidation.verifyPaymentValidationSchema),
	PaymentController.verifyPayment,
);

/**
 * POST /api/v1/payment/verify-and-update
 * Verifies payment status and synchronously transitions matching checkout orders to 'Confirmed' or 'Canceled'.
 * Typically called via client AJAX upon returning to the checkout success/confirmation screen.
 */
router.post('/verify-and-update', authenticate, paymentGatewayRateLimiter, PaymentController.verifyAndUpdateOrder);

/**
 * GET /api/v1/payment/check-order/:orderId
 * Publicly accessible endpoint returning non-sensitive order summary data for post-payment redirect screens.
 * If the order is pending/processing, triggers real-time gateway verification.
 */
router.get('/check-order/:orderId', paymentGatewayRateLimiter, PaymentController.checkOrderStatus);

/**
 * POST & GET /api/v1/payment/callback
 * Browser return URLs invoked by the payment gateway after customer authorization.
 * Handles both GET and POST redirects, reconciles order status, releases inventory on failure,
 * and redirects the user's browser to the frontend confirmation page.
 */
router.post('/callback', paymentGatewayRateLimiter, PaymentController.handleCallback);
router.get('/callback', paymentGatewayRateLimiter, PaymentController.handleCallback);

/**
 * POST /api/v1/payment/webhook
 * Server-to-server webhook endpoint receiving asynchronous payment event notifications directly from the gateway.
 */
router.post('/webhook', paymentGatewayRateLimiter, PaymentController.handleWebhook);

export const PaymentRoutes = router;
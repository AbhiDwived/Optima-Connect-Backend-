import express from 'express';
import authenticate from '../../middlewares/authenticate';
import sellerAdminMiddleware from '../../middlewares/sellerAdminAuthorization';
import { getCourier, requestCourier, getServiceability, generateShipmentDocuments, getFulfillmentForOrder } from './courier.controller';
import logger from '../../utils/logger';
import config from '../../config';

const router = express.Router();

/**
 * POST /request
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Dispatches a courier pickup request via logistics partner (Shiprocket).
 * Creates shipment record, assigns AWB tracking number, and locks fulfillment to CREATING/IN_PROGRESS.
 */
router.post('/request', authenticate, sellerAdminMiddleware, requestCourier);

/**
 * GET /serviceability/:orderId
 * Allowed roles: Authenticated users (customer who owns order, seller, or admin).
 * Action: Evaluates delivery serviceability between seller pickup pincode and customer destination.
 * Returns available courier partners, estimated delivery times, and shipping freight rates.
 */
router.get('/serviceability/:orderId', authenticate, getServiceability);

/**
 * GET /fulfillment/for-order/:orderId
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Retrieves the vendor-specific fulfillment record and active shipment status for an order.
 */
router.get('/fulfillment/for-order/:orderId', authenticate, sellerAdminMiddleware, getFulfillmentForOrder);

/**
 * POST /fulfillment/:fulfillmentId/documents
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Generates and downloads shipping labels and package manifests from Shiprocket for printing.
 */
router.post('/fulfillment/:fulfillmentId/documents', authenticate, sellerAdminMiddleware, generateShipmentDocuments);

/**
 * GET /:orderId
 * Allowed roles: Authenticated users (order owner, seller, or admin).
 * Action: Retrieves courier shipment booking details and tracking information for an order.
 */
router.get('/:orderId', authenticate, getCourier);

/**
 * POST /test
 * Allowed roles: Public / testing utility.
 * Action: Debugging echo endpoint to verify logistics webhook payloads and server responsiveness.
 */
// Debug echo endpoint: only mounted outside production so it is never publicly reachable live.
if (config.NODE_ENV !== 'production') {
	router.post('/test', (req, res) => {
		logger.info('🧪 Test courier endpoint called');
		logger.info('📦 Request body:', JSON.stringify(req.body, null, 2));
		res.json({
			success: true,
			message: 'Test endpoint working',
			receivedData: req.body
		});
	});
}

export const CourierRoutes = router;

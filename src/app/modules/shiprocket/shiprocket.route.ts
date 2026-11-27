import express from 'express';
import { ShiprocketControllers } from './shiprocket.controller';
import { auth } from '../../middlewares/auth';

const router = express.Router();

/**
 * Route: POST /api/v1/shiprocket/webhook
 * Description: Primary webhook receiver for automated real-time shipment status updates from Shiprocket.
 * Access / Role: Webhook (Shiprocket dispatch engine, verified via token header).
 */
router.post('/webhook', ShiprocketControllers.webhookHandler);

/**
 * Route: GET /api/v1/shiprocket/public/track/:awbNumber
 * Description: Public tracking endpoint allowing buyers or recipients to view real-time courier milestones via AWB.
 * Access / Role: Public / Unauthenticated.
 */
router.get('/public/track/:awbNumber', ShiprocketControllers.trackShipmentHandler);

/**
 * Route: POST /api/v1/shiprocket/pickup-address/add
 * Description: Registers a new physical warehouse pickup address in the Shiprocket account.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/pickup-address/add', auth('admin', 'seller'), ShiprocketControllers.addPickupAddressHandler);

/**
 * Route: GET /api/v1/shiprocket/pickup-address/list
 * Description: Lists all registered warehouse pickup locations available for courier dispatch.
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/pickup-address/list', auth('admin', 'seller'), ShiprocketControllers.listPickupAddressesHandler);

/**
 * Route: GET /api/v1/shiprocket/courier/serviceability
 * Description: Checks courier delivery availability, rates, and estimated transit days (ETD) between pincodes.
 * Access / Role: Authenticated Admin, Seller, or User (Customer during checkout).
 */
router.get('/courier/serviceability', auth('admin', 'seller', 'user'), ShiprocketControllers.checkCourierServiceabilityHandler);

/**
 * Route: POST /api/v1/shiprocket/orders/create
 * Description: Books a new order shipment in Shiprocket for automated fulfillment and label generation.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/orders/create', auth('admin', 'seller'), ShiprocketControllers.createShiprocketOrderHandler);

/**
 * Route: GET /api/v1/shiprocket/orders
 * Description: Retrieves all booked orders from Shiprocket.
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/orders', auth('admin', 'seller'), ShiprocketControllers.getAllOrdersHandler);

/**
 * Route: GET /api/v1/shiprocket/orders/:orderId
 * Description: Retrieves single order details from Shiprocket by order ID.
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/orders/:orderId', auth('admin', 'seller'), ShiprocketControllers.getOrderByIdHandler);

/**
 * Route: POST /api/v1/shiprocket/courier/generate/label
 * Description: Generates and returns printable shipping labels and carrier manifests for shipments.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/courier/generate/label', auth('admin', 'seller'), ShiprocketControllers.generateLabelAndManifestHandler);

/**
 * Route: GET /api/v1/shiprocket/courier/track/:awbNumber
 * Description: Authenticated courier tracking endpoint via Air Waybill (AWB) number.
 * Access / Role: Authenticated Admin, Seller, or User.
 */
router.get('/courier/track/:awbNumber', auth('admin', 'seller', 'user'), ShiprocketControllers.trackShipmentHandler);

/**
 * Route: GET /api/v1/shiprocket/track/order/:orderId
 * Description: Tracks shipment status using the local checkout order ObjectId with ownership verification.
 * Access / Role: Authenticated Admin, Seller, or User (Order Owner).
 */
router.get('/track/order/:orderId', auth('admin', 'seller', 'user'), ShiprocketControllers.trackByLocalOrderIdHandler);

/**
 * Route: POST /api/v1/shiprocket/orders/cancel
 * Description: Requests cancellation of a booked shipment before courier pickup has occurred.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/orders/cancel', auth('admin', 'seller'), ShiprocketControllers.cancelShipmentHandler);

/**
 * Route: GET /api/v1/shiprocket/rates/calculate
 * Description: Calculates estimated courier shipping costs based on weight, dimensions, and pincode zones.
 * Access / Role: Authenticated Admin, Seller, or User.
 */
router.get('/rates/calculate', auth('admin', 'seller', 'user'), ShiprocketControllers.calculateShippingRatesHandler);

/**
 * Route: POST /api/v1/shiprocket/delivery-time/calculate
 * Description: Calculates estimated delivery transit time for a single item based on vendor pickup pincode and buyer delivery pincode.
 * Access / Role: Authenticated Admin, Seller, or User.
 */
router.post('/delivery-time/calculate', auth('admin', 'seller', 'user'), ShiprocketControllers.calculateDeliveryTimeHandler);

/**
 * Route: POST /api/v1/shiprocket/delivery-time/cart
 * Description: Calculates combined delivery dates across all multi-vendor items in a buyer's cart.
 * Access / Role: Authenticated Admin, Seller, or User.
 */
router.post('/delivery-time/cart', auth('admin', 'seller', 'user'), ShiprocketControllers.calculateCartDeliveryTimeHandler);

/**
 * Route: DELETE /api/v1/shiprocket/pickup-address/:addressId
 * Description: Deletes a registered pickup address from Shiprocket (administrative maintenance).
 * Access / Role: Authenticated Admin only.
 */
router.delete('/pickup-address/:addressId', auth('admin'), ShiprocketControllers.deletePickupAddressHandler);

/**
 * Route: PUT /api/v1/shiprocket/pickup-address/:addressId/status
 * Description: Activates or deactivates a registered pickup address in Shiprocket.
 * Access / Role: Authenticated Admin only.
 */
router.put('/pickup-address/:addressId/status', auth('admin'), ShiprocketControllers.updatePickupAddressStatusHandler);

/**
 * Route: POST /api/v1/shiprocket/pickup-address/vendor
 * Description: Registers a vendor's merchant address as a Shiprocket pickup location.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/pickup-address/vendor', auth('admin', 'seller'), ShiprocketControllers.createVendorPickupAddressHandler);

/**
 * Route: GET /api/v1/shiprocket/account/wallet-balance
 * Description: Checks current prepaid freight wallet balance in Shiprocket to ensure sufficient funds for automated dispatches.
 * Access / Role: Authenticated Admin only.
 */
router.get('/account/wallet-balance', auth('admin'), ShiprocketControllers.getWalletBalanceHandler);

/**
 * Route: GET /api/v1/shiprocket/courier/list
 * Description: Retrieves list of all integrated courier partner companies (Delhivery, BlueDart, EcomExpress, etc.).
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/courier/list', auth('admin', 'seller'), ShiprocketControllers.getCourierListHandler);

/**
 * Route: GET /api/v1/shiprocket/shipments
 * Description: Retrieves paginated shipment records from Shiprocket.
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/shipments', auth('admin', 'seller'), ShiprocketControllers.getAllShipmentsHandler);

/**
 * Route: POST /api/v1/shiprocket/courier/track/bulk
 * Description: Batch tracks multiple AWBs in a single request for logistics dashboard overviews.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/courier/track/bulk', auth('admin', 'seller'), ShiprocketControllers.trackMultipleShipmentsHandler);

/**
 * Route: POST /api/v1/shiprocket/shipments/cancel
 * Description: Batch cancels shipments by array of AWB codes.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/shipments/cancel', auth('admin', 'seller'), ShiprocketControllers.cancelShipmentByAwbsHandler);

/**
 * Route: POST /api/v1/shiprocket/manifests/generate
 * Description: Generates carrier pickup handover manifest for courier executives upon parcel collection.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/manifests/generate', auth('admin', 'seller'), ShiprocketControllers.generateManifestHandler);

/**
 * Route: POST /api/v1/shiprocket/manifests/print
 * Description: Generates printable PDF handover manifest URL for logistics records.
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/manifests/print', auth('admin', 'seller'), ShiprocketControllers.printManifestHandler);

/**
 * Route: GET /api/v1/shiprocket/ndr/all
 * Description: Retrieves Non-Delivery Reports (NDR) for shipments where delivery attempt failed (customer unavailable, wrong address, etc.).
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/ndr/all', auth('admin', 'seller'), ShiprocketControllers.getAllNdrHandler);

/**
 * Route: GET /api/v1/shiprocket/ndr/:awb
 * Description: Retrieves NDR details and failure history for a specific AWB.
 * Access / Role: Authenticated Admin or Seller.
 */
router.get('/ndr/:awb', auth('admin', 'seller'), ShiprocketControllers.getNdrByAwbHandler);

/**
 * Route: POST /api/v1/shiprocket/ndr/:awb/action
 * Description: Submits corrective action for an NDR failure (e.g. reattempt on specific date, update delivery phone number).
 * Access / Role: Authenticated Admin or Seller.
 */
router.post('/ndr/:awb/action', auth('admin', 'seller'), ShiprocketControllers.actionNdrHandler);

/**
 * Route: GET /api/v1/shiprocket/admin/alerts
 * Description: Retrieves integration alerts generated when courier booking or API sync encounters exceptions.
 * Access / Role: Authenticated Admin only.
 */
router.get('/admin/alerts', auth('admin'), ShiprocketControllers.getIntegrationAlertsHandler);

/**
 * Route: PATCH /api/v1/shiprocket/admin/alerts/:alertId/resolve
 * Description: Marks an integration alert as resolved with administrative audit notes.
 * Access / Role: Authenticated Admin only.
 */
router.patch('/admin/alerts/:alertId/resolve', auth('admin'), ShiprocketControllers.resolveIntegrationAlertHandler);

/**
 * Route: GET /api/v1/shiprocket/admin/failed-fulfillments
 * Description: Lists fulfillments stuck in 'CREATE_UNKNOWN' ambiguous state requiring admin triage.
 * Access / Role: Authenticated Admin only.
 */
router.get('/admin/failed-fulfillments', auth('admin'), ShiprocketControllers.getFailedFulfillmentsHandler);

/**
 * Route: POST /api/v1/shiprocket/admin/fulfillments/:fulfillmentId/allow-retry
 * Description: Resets an ambiguous fulfillment from 'CREATE_UNKNOWN' back to 'PENDING_CREATION' to allow the seller to retry courier booking.
 * Access / Role: Authenticated Admin only.
 */
router.post('/admin/fulfillments/:fulfillmentId/allow-retry', auth('admin'), ShiprocketControllers.allowFulfillmentRetryHandler);

/**
 * Route: GET /api/v1/shiprocket/admin/rto
 * Description: Retrieves shipments currently in Return to Origin (RTO) transit or delivered back to merchant warehouses.
 * Access / Role: Authenticated Admin only.
 */
router.get('/admin/rto', auth('admin'), ShiprocketControllers.getRtoShipmentsHandler);

/**
 * Route: GET /api/v1/shiprocket/admin/courier-performance
 * Description: Aggregates carrier delivery performance analytics (delivery success rates, RTO rates, average transit days).
 * Access / Role: Authenticated Admin only.
 */
router.get('/admin/courier-performance', auth('admin'), ShiprocketControllers.getCourierPerformanceHandler);

export const ShiprocketRoutes = router;
import { Request, Response } from 'express';
import crypto from 'crypto';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import config from '../../config';
import logger from '../../utils/logger';
import Checkout from '../checkout/checkout.model';
import {
  addPickupAddress,
  listPickupAddresses,
  checkCourierServiceability,
  createShiprocketOrder,
  generateLabelAndManifest,
  trackShipment,
  trackByOrderId,
  cancelShipment,
  calculateShippingRates,
  getAllOrders,
  getOrderById,
  deletePickupAddress,
  updatePickupAddressStatus,
  createVendorPickupAddress,
  calculateDeliveryTime,
  calculateCartDeliveryTime,
  handleShiprocketWebhook,
  getWalletBalance,
  getCourierList,
  getAllShipments,
  trackMultipleShipments,
  cancelShipmentByAwbs,
  generateManifest,
  printManifest,
  getAllNdr,
  getNdrByAwb,
  actionNdr,
} from './shiprocket.service';
import { assertCanAccessOrder } from '../checkout/checkout.controller';
import AppError from '../../errors/AppError';
import Fulfillment from '../fulfillment/fulfillment.model';
import Shipment from '../fulfillment/shipment.model';
import IntegrationAlert from '../fulfillment/integrationAlert.model';

const addPickupAddressHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await addPickupAddress(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Pickup address added successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.listPickupAddressesHandler
 * Description: Retrieves the list of all registered warehouse pickup locations from Shiprocket.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with array of registered pickup locations.
 */
const listPickupAddressesHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await listPickupAddresses();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Pickup addresses retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.checkCourierServiceabilityHandler
 * Description: Checks courier availability, rates, and estimated delivery dates (ETD)
 *              between origin and destination pincodes.
 * Body: Pickup pincode, delivery pincode, weight (kg), dimensions, COD flag.
 * Access / Role: Authenticated Admin, Seller, or User (Buyer at checkout).
 * Response: 200 OK with list of available courier partners and transit estimates.
 */
const checkCourierServiceabilityHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await checkCourierServiceability(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Courier serviceability checked successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.createShiprocketOrderHandler
 * Description: Books a new order shipment in Shiprocket for automated parcel dispatch.
 * Body: Order reference, line items, buyer delivery address, pickup location nickname.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with Shiprocket order ID, shipment ID, and status message.
 */
const createShiprocketOrderHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await createShiprocketOrder(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Order created successfully in Shiprocket',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.generateLabelAndManifestHandler
 * Description: Generates carrier shipping labels and pickup manifests for specified shipments.
 * Body:
 *  - `shipmentIds`: Array of numeric Shiprocket shipment IDs.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with printable label URL and manifest details.
 */
const generateLabelAndManifestHandler = catchAsync(async (req: Request, res: Response) => {
  const { shipmentIds } = req.body;
  const result = await generateLabelAndManifest(shipmentIds);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Label and manifest generated successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.trackShipmentHandler
 * Description: Retrieves real-time courier tracking milestones using an Air Waybill (AWB) number.
 * URL Parameters:
 *  - `awbNumber`: Carrier tracking code.
 * Access / Role: Public or Authenticated User.
 * Response: 200 OK with tracking activity timeline and current parcel status.
 */
const trackShipmentHandler = catchAsync(async (req: Request, res: Response) => {
  const { awbNumber } = req.params;

  if (!awbNumber || typeof awbNumber !== 'string') {
    throw new AppError(httpStatus.BAD_REQUEST, 'Tracking or order identifier is required');
  }

  // 1. Try tracking via carrier AWB directly
  try {
    const result = await trackShipment(awbNumber);
    if (result && (result as any)?.tracking_data?.track_status === 1) {
      return sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Shipment tracked successfully',
        data: result,
      });
    }
  } catch {
    // Continue to check if it's an Order ID
  }

  // 2. Check if this is an Optima Connect local Order ID
  try {
    const { findOrderDocument } = await import("../checkout/checkout.service");
    const order = await findOrderDocument(awbNumber);
    if (order) {
      const resolvedAwb = order.awbNumber || order.manualShippingDetails?.awbNumber;
      if (resolvedAwb) {
        try {
          const result = await trackShipment(resolvedAwb);
          return sendResponse(res, {
            statusCode: httpStatus.OK,
            success: true,
            message: 'Shipment tracked successfully',
            data: result,
          });
        } catch {
          // Fall through to order snapshot
        }
      }

      if (order.shiprocketOrderId) {
        try {
          const result = await trackByOrderId(order.shiprocketOrderId);
          return sendResponse(res, {
            statusCode: httpStatus.OK,
            success: true,
            message: 'Shipment tracked successfully',
            data: result,
          });
        } catch {
          // Fall through to order snapshot
        }
      }

      // Return structured order status if courier AWB hasn't synced yet
      return sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: 'Order status retrieved successfully',
        data: {
          tracking_data: {
            track_status: 1,
            shipment_status: order.status,
            shipment_track: [
              {
                id: order._id,
                current_status: order.status,
                courier_name: order.courierName || order.manualShippingDetails?.courierName || 'Standard Delivery',
                origin: order.manualShippingDetails?.shippedDate ? 'Dispatched' : 'Warehouse Processing',
                destination: order.shippingDetails?.city || order.shippingDetails?.state || 'Customer Destination',
                edd: order.shiprocketTrackingSnapshot?.data?.tracking_data?.shipment_track?.[0]?.edd || '3-5 business days',
              }
            ],
            shipment_track_activities: [
              {
                date: order.orderDate ? new Date(order.orderDate).toISOString() : new Date().toISOString(),
                status: order.status,
                activity: `Order status is ${order.status}`,
                location: order.shippingDetails?.city || 'Warehouse'
              }
            ]
          }
        }
      });
    }
  } catch (err) {
    logger.warn('Order lookup during tracking failed:', err);
  }

  throw new AppError(httpStatus.NOT_FOUND, 'No tracking or order details found for this reference');
});

/**
 * Controller: ShiprocketControllers.trackByLocalOrderIdHandler
 * Description: Tracks parcel delivery using Optima Connect's local checkout order ID.
 * Tenancy & Access Guard:
 *  - Calls `assertCanAccessOrder(order, req.user)` to verify caller is either the customer
 *    who placed the order, a seller fulfilling items in the order, or an administrator.
 * URL Parameters:
 *  - `orderId`: MongoDB ObjectId of the checkout order.
 * Response: 200 OK with tracking data or 404 if order has no associated Shiprocket ID.
 */
const trackByLocalOrderIdHandler = catchAsync(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  const order = await Checkout.findById(orderId);
  assertCanAccessOrder(order, req.user);
  if (!order?.shiprocketOrderId) {
    return res.status(404).json({ success: false, message: 'No Shiprocket order found for this order' });
  }
  const result = await trackByOrderId(order.shiprocketOrderId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Shipment tracked successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.cancelShipmentHandler
 * Description: Requests cancellation of a booked parcel shipment in Shiprocket.
 * Body:
 *  - `shipmentId`: Numeric Shiprocket shipment ID.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with cancellation acknowledgement.
 */
const cancelShipmentHandler = catchAsync(async (req: Request, res: Response) => {
  const { shipmentId } = req.body;
  const result = await cancelShipment(shipmentId);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Shipment cancelled successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.calculateShippingRatesHandler
 * Description: Computes freight costs across available courier partners for a given shipment package.
 * Body: Origin pincode, destination pincode, package weight and dimensions.
 * Access / Role: Authenticated Admin, Seller, or User.
 * Response: 200 OK with freight rates per courier partner.
 */
const calculateShippingRatesHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await calculateShippingRates(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Shipping rates calculated successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getAllOrdersHandler
 * Description: Retrieves all booked orders from Shiprocket account.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with orders list.
 */
const getAllOrdersHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await getAllOrders();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Orders retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getOrderByIdHandler
 * Description: Retrieves detailed shipment metadata for a specific Shiprocket order ID.
 * URL Parameters:
 *  - `orderId`: Numeric Shiprocket order ID.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with order details.
 */
const getOrderByIdHandler = catchAsync(async (req: Request, res: Response) => {
  const { orderId } = req.params;
  const result = await getOrderById(Number(orderId));
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Order retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.deletePickupAddressHandler
 * Description: Deletes a registered warehouse pickup address.
 * URL Parameters:
 *  - `addressId`: Numeric Shiprocket pickup address ID.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with confirmation.
 */
const deletePickupAddressHandler = catchAsync(async (req: Request, res: Response) => {
  const { addressId } = req.params;
  const result = await deletePickupAddress(Number(addressId));
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Pickup address deleted successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.updatePickupAddressStatusHandler
 * Description: Activates or deactivates a pickup address in Shiprocket.
 * URL Parameters:
 *  - `addressId`: Numeric Shiprocket pickup address ID.
 * Body:
 *  - `status`: 0 (inactive) | 1 (active).
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with status update message.
 */
const updatePickupAddressStatusHandler = catchAsync(async (req: Request, res: Response) => {
  const { addressId } = req.params;
  const { status } = req.body;
  const result = await updatePickupAddressStatus(Number(addressId), status);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: `Pickup address ${status ? 'activated' : 'deactivated'} successfully`,
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.createVendorPickupAddressHandler
 * Description: Registers a vendor's merchant address as an authorized pickup location in Shiprocket.
 * Body: Vendor address details, contact person, phone, email, and location nickname.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with created address record.
 */
const createVendorPickupAddressHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await createVendorPickupAddress(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Vendor pickup address created successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.calculateDeliveryTimeHandler
 * Description: Estimates delivery date for a single item by matching seller warehouse pincode and customer delivery pincode.
 * Body: Seller email, delivery pincode, item weight.
 * Access / Role: Authenticated Admin, Seller, or User.
 * Response: 200 OK with estimated delivery date and transit business days.
 */
const calculateDeliveryTimeHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await calculateDeliveryTime(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Delivery time calculated successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.calculateCartDeliveryTimeHandler
 * Description: Estimates combined delivery dates for multi-vendor shopping carts where items ship from different seller warehouses.
 * Body: Cart items with seller references and customer delivery pincode.
 * Access / Role: Authenticated Admin, Seller, or User.
 * Response: 200 OK with split delivery date estimates.
 */
const calculateCartDeliveryTimeHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await calculateCartDeliveryTime(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Cart delivery time calculated successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.webhookHandler
 * Description: Receives real-time shipment status updates pushed by Shiprocket.
 * Security:
 *  - Verifies `x-api-key` or `x-webhook-token` against configured `SHIPROCKET_WEBHOOK_TOKEN`
 *    to guarantee that only authentic Shiprocket dispatch servers can trigger status updates.
 * Response: 200 OK with processed event summary.
 */
const webhookHandler = catchAsync(async (req: Request, res: Response) => {
  const expectedToken = process.env.SHIPROCKET_WEBHOOK_TOKEN;
  const providedToken = (req.headers['x-api-key'] || req.headers['x-webhook-token']) as string | undefined;

  const isTokenValid = Boolean(
    expectedToken &&
    providedToken &&
    typeof providedToken === 'string' &&
    Buffer.byteLength(providedToken) === Buffer.byteLength(expectedToken) &&
    crypto.timingSafeEqual(Buffer.from(providedToken), Buffer.from(expectedToken))
  );

  if (config.NODE_ENV === 'production') {
    if (!isTokenValid) {
      return res.status(401).json({ success: false, message: 'Invalid or missing webhook token' });
    }
  } else if (expectedToken && !isTokenValid) {
    return res.status(401).json({ success: false, message: 'Invalid webhook token' });
  }

  const result = await handleShiprocketWebhook(req.body);

  res.status(200).json({ success: true, ...result });
});

/**
 * Controller: ShiprocketControllers.getWalletBalanceHandler
 * Description: Checks prepaid shipping wallet balance in Shiprocket account.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with wallet balance amount.
 */
const getWalletBalanceHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await getWalletBalance();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Wallet balance retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getCourierListHandler
 * Description: Lists all courier companies integrated in the Shiprocket master account.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with list of courier partners.
 */
const getCourierListHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await getCourierList();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Courier list retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getAllShipmentsHandler
 * Description: Retrieves paginated shipment records from Shiprocket account.
 * Query Parameters:
 *  - `page`: Page index.
 *  - `per_page`: Shipments per page.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with shipments array.
 */
const getAllShipmentsHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await getAllShipments(req.query as { page?: number; per_page?: number });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Shipments retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.trackMultipleShipmentsHandler
 * Description: Batch tracks multiple AWBs in a single API call for bulk dashboard monitoring.
 * Body:
 *  - `awbNumbers`: Array of AWB strings.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with tracking milestones for each AWB.
 */
const trackMultipleShipmentsHandler = catchAsync(async (req: Request, res: Response) => {
  const { awbNumbers } = req.body;
  const result = await trackMultipleShipments(awbNumbers);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Shipments tracked successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.cancelShipmentByAwbsHandler
 * Description: Batch cancels shipments using an array of AWB codes.
 * Body:
 *  - `awbs`: Array of AWB strings.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with cancellation outcome for each AWB.
 */
const cancelShipmentByAwbsHandler = catchAsync(async (req: Request, res: Response) => {
  const { awbs } = req.body;
  const result = await cancelShipmentByAwbs(awbs);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Shipment(s) cancelled successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.generateManifestHandler
 * Description: Generates a handover manifest document for parcel collection by courier executives.
 * Body:
 *  - `shipmentIds`: Array of numeric shipment IDs.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with manifest registration details.
 */
const generateManifestHandler = catchAsync(async (req: Request, res: Response) => {
  const { shipmentIds } = req.body;
  const result = await generateManifest(shipmentIds);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Manifest generated successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.printManifestHandler
 * Description: Generates printable PDF URL for a handover manifest.
 * Body:
 *  - `orderIds`: Array of numeric order IDs.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with manifest PDF URL.
 */
const printManifestHandler = catchAsync(async (req: Request, res: Response) => {
  const { orderIds } = req.body;
  const result = await printManifest(orderIds);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Manifest print URL generated successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getAllNdrHandler
 * Description: Retrieves Non-Delivery Reports (NDR) for parcels that experienced delivery issues.
 * Query Parameters:
 *  - `page`: Page index.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with NDR parcel list.
 */
const getAllNdrHandler = catchAsync(async (req: Request, res: Response) => {
  const result = await getAllNdr(req.query as { page?: number });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'NDR shipments retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getNdrByAwbHandler
 * Description: Retrieves specific NDR details and failed delivery attempts for an AWB.
 * URL Parameters:
 *  - `awb`: Air Waybill code.
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with NDR details.
 */
const getNdrByAwbHandler = catchAsync(async (req: Request, res: Response) => {
  const { awb } = req.params;
  const result = await getNdrByAwb(awb);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'NDR details retrieved successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.actionNdrHandler
 * Description: Submits instructions for NDR parcels (rescheduling delivery, updating customer phone/address).
 * URL Parameters:
 *  - `awb`: Air Waybill code.
 * Body: Corrective action details (reattempt date, alternate phone, delivery instructions).
 * Access / Role: Authenticated Admin or Seller.
 * Response: 200 OK with action submission confirmation.
 */
const actionNdrHandler = catchAsync(async (req: Request, res: Response) => {
  const { awb } = req.params;
  const result = await actionNdr(awb, req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'NDR action submitted successfully',
    data: result,
  });
});

/**
 * Controller: ShiprocketControllers.getIntegrationAlertsHandler
 * Description: Retrieves system alerts raised when courier API booking or webhook processing encounters exceptions.
 * Query Parameters:
 *  - `resolved`: 'true' | 'false' filter.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with up to 200 recent integration alerts.
 */
const getIntegrationAlertsHandler = catchAsync(async (req: Request, res: Response) => {
  const { resolved } = req.query;
  const filter: { resolved?: boolean } = {};
  if (resolved === 'true') filter.resolved = true;
  if (resolved === 'false') filter.resolved = false;

  const alerts = await IntegrationAlert.find(filter).sort({ createdAt: -1 }).limit(200);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Integration alerts retrieved successfully',
    data: alerts,
  });
});

/**
 * Controller: ShiprocketControllers.resolveIntegrationAlertHandler
 * Description: Marks an integration alert as resolved with administrator notes.
 * URL Parameters:
 *  - `alertId`: Target alert ObjectId.
 * Body:
 *  - `note`: Administrative resolution explanation.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with resolved alert document.
 */
const resolveIntegrationAlertHandler = catchAsync(async (req: Request, res: Response) => {
  const { alertId } = req.params;
  const { note } = req.body;

  const alert = await IntegrationAlert.findByIdAndUpdate(
    alertId,
    {
      resolved: true,
      resolvedAt: new Date(),
      resolvedBy: req.user?.email || 'admin',
      resolutionNote: note,
    },
    { new: true }
  );

  if (!alert) {
    throw new AppError(httpStatus.NOT_FOUND, 'Alert not found');
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Alert marked resolved',
    data: alert,
  });
});

/**
 * Controller: ShiprocketControllers.getFailedFulfillmentsHandler
 * Description: Retrieves fulfillments stuck in 'CREATE_UNKNOWN' ambiguous state where
 *              an outbound API call timed out and requires administrator verification before retry.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with failed fulfillment documents.
 */
const getFailedFulfillmentsHandler = catchAsync(async (req: Request, res: Response) => {
  const fulfillments = await Fulfillment.find({ status: 'CREATE_UNKNOWN' })
    .sort({ updatedAt: -1 })
    .limit(200);

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Failed fulfillments retrieved successfully',
    data: fulfillments,
  });
});

/**
 * Controller: ShiprocketControllers.allowFulfillmentRetryHandler
 * Description: Resets a 'CREATE_UNKNOWN' fulfillment back to 'PENDING_CREATION' after
 *              an administrator manually verifies on Shiprocket dashboard that no duplicate order was booked.
 * URL Parameters:
 *  - `fulfillmentId`: Target fulfillment ObjectId.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with reset fulfillment document.
 */
const allowFulfillmentRetryHandler = catchAsync(async (req: Request, res: Response) => {
  const { fulfillmentId } = req.params;

  const fulfillment = await Fulfillment.findOneAndUpdate(
    { _id: fulfillmentId, status: 'CREATE_UNKNOWN' },
    { status: 'PENDING_CREATION' },
    { new: true }
  );

  if (!fulfillment) {
    throw new AppError(httpStatus.NOT_FOUND, 'Fulfillment not found or not in a CREATE_UNKNOWN state');
  }

  await IntegrationAlert.updateMany(
    { fulfillmentId, resolved: false },
    {
      resolved: true,
      resolvedAt: new Date(),
      resolvedBy: req.user?.email || 'admin',
      resolutionNote: 'Retry allowed after manual Shiprocket verification',
    }
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Fulfillment reset to PENDING_CREATION - the seller can retry shipping',
    data: fulfillment,
  });
});

/**
 * Controller: ShiprocketControllers.getRtoShipmentsHandler
 * Description: Retrieves shipments that have entered Return to Origin (RTO) workflow
 *              due to repeated delivery failure or customer refusal.
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with RTO shipment documents.
 */
const getRtoShipmentsHandler = catchAsync(async (req: Request, res: Response) => {
  const shipments = await Shipment.find({ status: { $in: ['RTO_IN_TRANSIT', 'RTO_DELIVERED'] } })
    .sort({ updatedAt: -1 })
    .limit(200)
    .populate({ path: 'fulfillmentId', select: 'orderId sellerEmail status' });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'RTO shipments retrieved successfully',
    data: shipments,
  });
});

/**
 * Controller: ShiprocketControllers.getCourierPerformanceHandler
 * Description: Aggregates carrier performance metrics across all completed shipments
 *              (delivered percentage, RTO percentage, average delivery transit days).
 * Access / Role: Authenticated Admin only.
 * Response: 200 OK with courier performance leaderboard.
 */
const getCourierPerformanceHandler = catchAsync(async (req: Request, res: Response) => {
  const rows = await Shipment.aggregate([
    { $match: { courierName: { $exists: true, $ne: null } } },
    {
      $group: {
        _id: '$courierName',
        totalShipments: { $sum: 1 },
        delivered: { $sum: { $cond: [{ $eq: ['$status', 'DELIVERED'] }, 1, 0] } },
        rto: { $sum: { $cond: [{ $in: ['$status', ['RTO_IN_TRANSIT', 'RTO_DELIVERED']] }, 1, 0] } },
        cancelled: { $sum: { $cond: [{ $eq: ['$status', 'CANCELLED'] }, 1, 0] } },

        avgDeliveryDays: {
          $avg: {
            $cond: [
              { $ifNull: ['$deliveredAt', false] },
              { $divide: [{ $subtract: ['$deliveredAt', '$createdAt'] }, 1000 * 60 * 60 * 24] },
              null,
            ],
          },
        },
      },
    },
    { $sort: { totalShipments: -1 } },
  ]);

  const performance = rows.map((row) => ({
    courierName: row._id,
    totalShipments: row.totalShipments,
    delivered: row.delivered,
    rto: row.rto,
    cancelled: row.cancelled,
    deliveryRate: row.totalShipments > 0 ? row.delivered / row.totalShipments : 0,
    rtoRate: row.totalShipments > 0 ? row.rto / row.totalShipments : 0,
    avgDeliveryDays: row.avgDeliveryDays ?? null,
  }));

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Courier performance retrieved successfully',
    data: performance,
  });
});

export const ShiprocketControllers = {
  addPickupAddressHandler,
  listPickupAddressesHandler,
  checkCourierServiceabilityHandler,
  createShiprocketOrderHandler,
  generateLabelAndManifestHandler,
  trackShipmentHandler,
  trackByLocalOrderIdHandler,
  cancelShipmentHandler,
  calculateShippingRatesHandler,
  getAllOrdersHandler,
  getOrderByIdHandler,
  deletePickupAddressHandler,
  updatePickupAddressStatusHandler,
  createVendorPickupAddressHandler,
  calculateDeliveryTimeHandler,
  calculateCartDeliveryTimeHandler,
  webhookHandler,
  getWalletBalanceHandler,
  getCourierListHandler,
  getAllShipmentsHandler,
  trackMultipleShipmentsHandler,
  cancelShipmentByAwbsHandler,
  generateManifestHandler,
  printManifestHandler,
  getAllNdrHandler,
  getNdrByAwbHandler,
  actionNdrHandler,
  getIntegrationAlertsHandler,
  resolveIntegrationAlertHandler,
  getFailedFulfillmentsHandler,
  allowFulfillmentRetryHandler,
  getRtoShipmentsHandler,
  getCourierPerformanceHandler,
};
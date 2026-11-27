import express from "express";
import authenticate from "../../middlewares/authenticate";
import { CheckoutController } from "./checkout.controller";
import adminMiddleware from "../../middlewares/adminAuthorization";
import sellerAdminMiddleware from "../../middlewares/sellerAdminAuthorization";
import customerOnly from "../../middlewares/customerOnly";
import { addOrderFilter } from "../../middlewares/orderFilter";
import validateRequest from "../../middlewares/validateRequest";
import { CheckoutValidation } from "./checkout.validation";

const router = express.Router();

/**
 * POST /
 * Allowed roles: Authenticated customer only ('customerOnly'). Sellers/admins cannot place orders here.
 * Action: Validates payload, verifies product prices server-side, reserves stock, computes GST,
 *         and creates the order document.
 */
router.post(
	"/",
	authenticate,
	customerOnly,
	validateRequest(CheckoutValidation.createOrderValidationSchema),
	CheckoutController.createOrder,
);

/**
 * POST /cod-otp/request
 * Allowed roles: Authenticated customer only ('customerOnly').
 * Action: Sends an SMS OTP to user's registered phone number to verify Cash on Delivery requests.
 */
router.post("/cod-otp/request", authenticate, customerOnly, CheckoutController.requestCodOtp);

/**
 * POST /cod-otp/confirm
 * Allowed roles: Authenticated customer only ('customerOnly').
 * Action: Verifies the COD SMS OTP and unlocks a 10-minute window to place a COD order.
 */
router.post("/cod-otp/confirm", authenticate, customerOnly, CheckoutController.confirmCodOtp);

/**
 * POST /check-first-order/:userId
 * Allowed roles: Authenticated user or admin.
 * Action: Checks if the user has any prior orders to determine eligibility for first-order discounts.
 */
router.post("/check-first-order/:userId", authenticate, CheckoutController.getFirstOrderCheckByUserId);

/**
 * GET /
 * Allowed roles: Authenticated users ('user', 'seller', 'admin').
 * Action: Fetches orders list. Filtered by role via `addOrderFilter`:
 *         - Customers only see their own orders.
 *         - Sellers only see orders containing their products.
 *         - Admins can view all orders across the entire platform.
 */
router.get("/", authenticate, addOrderFilter, CheckoutController.getAllOrders);

/**
 * GET /order/:userId
 * Allowed roles: Authenticated customer (matching userId) or admin.
 * Action: Retrieves all historical orders placed by a specific user account.
 */
router.get("/order/:userId", authenticate, CheckoutController.getOrdersByUserId);

/**
 * GET /invoice/:orderId
 * Allowed roles: Authenticated customer owner, involved seller, or admin.
 * Action: Retrieves structured GST tax invoice data for the specified order.
 */
router.get("/invoice/:orderId", authenticate, CheckoutController.getInvoice);

/**
 * GET /invoice-pdf/:orderId
 * Allowed roles: Authenticated customer owner, involved seller, or admin.
 * Action: Generates or downloads a GST-compliant tax invoice in PDF format. Blocked if order is canceled.
 */
router.get("/invoice-pdf/:orderId", authenticate, CheckoutController.downloadInvoicePDF);

/**
 * GET /invoice-html/:orderId
 * Allowed roles: Authenticated customer owner, involved seller, or admin.
 * Action: Renders an HTML version of the GST tax invoice suitable for web viewing and browser printing.
 */
router.get("/invoice-html/:orderId", authenticate, CheckoutController.downloadInvoiceHTML);

/**
 * GET /shipping-label-pdf/:orderId
 * Allowed roles: Authenticated seller or admin.
 * Action: Generates and downloads the PDF courier shipping label with barcodes and destination address.
 */
router.get("/shipping-label-pdf/:orderId", authenticate, CheckoutController.downloadShippingLabelPDF);

/**
 * GET /shipping-label-html/:orderId
 * Allowed roles: Authenticated seller or admin.
 * Action: Renders an HTML version of the shipping label for thermal or standard printer printing.
 */
router.get("/shipping-label-html/:orderId", authenticate, CheckoutController.downloadShippingLabelHTML);

/**
 * GET /:orderId/fulfillments
 * Allowed roles: Authenticated order customer, involved seller, or admin.
 * Action: Retrieves multi-vendor fulfillment splits, shipment legs, and courier tracking milestones.
 */
router.get("/:orderId/fulfillments", authenticate, CheckoutController.getOrderFulfillments);

/**
 * GET /:orderId
 * Allowed roles: Authenticated order owner, involved seller, or admin (`assertCanAccessOrder`).
 * Action: Fetches complete order details and status by ID.
 */
router.get("/:orderId", authenticate, CheckoutController.getOrderById);

/**
 * PATCH /update-status/:id
 * Allowed roles: Authenticated seller or admin ('sellerAdminMiddleware').
 * Action: Updates the order's fulfillment status (e.g. Processing -> Shipped -> Delivered).
 */
router.patch("/update-status/:id", authenticate, sellerAdminMiddleware, CheckoutController.updateOrderStatus);

/**
 * PATCH /:orderId/item-purchase-price
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Updates the purchase price / cost price for an item within an order.
 */
router.patch("/:orderId/item-purchase-price", authenticate, adminMiddleware, CheckoutController.updateItemPurchasePrice);

/**
 * PATCH /:orderId/delivery-cost
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Updates the actual delivery charge / courier cost for an order (e.g. self-shipping).
 */
router.patch("/:orderId/delivery-cost", authenticate, adminMiddleware, CheckoutController.updateOrderDeliveryCost);

/**
 * PATCH /:orderId/packing-charge
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Updates packing charge for an order (default: 25).
 */
router.patch("/:orderId/packing-charge", authenticate, adminMiddleware, CheckoutController.updateOrderPackingCharge);
router.patch("/:orderId/packing-charges", authenticate, adminMiddleware, CheckoutController.updateOrderPackingCharge);

/**
 * PATCH /:orderId/additional-charges
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Updates additional charges/expenses for an order (e.g. special handling).
 */
router.patch("/:orderId/additional-charges", authenticate, adminMiddleware, CheckoutController.updateOrderAdditionalCharges);
router.patch("/:orderId/additional-charge", authenticate, adminMiddleware, CheckoutController.updateOrderAdditionalCharges);

/**
 * PATCH /:orderId/remarks
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Updates admin/purchase remarks or notes for an order.
 */
router.patch("/:orderId/remarks", authenticate, adminMiddleware, CheckoutController.updateOrderRemarks);
router.patch("/:orderId/remark", authenticate, adminMiddleware, CheckoutController.updateOrderRemarks);

/**
 * PATCH /cancel/:orderId
 * Allowed roles: Authenticated customer owner or admin.
 * Action: Cancels an order, releases reserved product inventory, and starts the refund process for prepaid orders.
 */
router.patch("/cancel/:orderId", authenticate, CheckoutController.cancelOrder);

/**
 * PATCH /seller-refund-response/:orderId
 * Allowed roles: Authenticated seller or admin ('sellerAdminMiddleware').
 * Action: Allows the seller to APPROVE or REJECT a customer's refund request for their items.
 */
router.patch("/seller-refund-response/:orderId", authenticate, sellerAdminMiddleware, CheckoutController.sellerRespondToRefund);

/**
 * PATCH /approve-refund/:orderId
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Authorizes and triggers payment gateway refund (or records manual payout) for a cancelled order.
 */
router.patch("/approve-refund/:orderId", authenticate, adminMiddleware, CheckoutController.approveRefund);

/**
 * PATCH /manual-refund/:orderId
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Records a manual NEFT / bank transfer refund directly in the database without calling payment gateway APIs.
 */
router.patch("/manual-refund/:orderId", authenticate, adminMiddleware, CheckoutController.recordManualRefund);

/**
 * PATCH /partial-dispatch/:orderId
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Dispatches a selected subset of items from an order with their own AWB number.
 *         Sets order status to 'Partially Fulfilled' if some items remain pending,
 *         or 'Shipped' if all items are now shipped.
 */
router.patch("/partial-dispatch/:orderId", authenticate, adminMiddleware, CheckoutController.partialDispatchItems);

/**
 * PATCH /ship/:orderId
 * Allowed roles: Authenticated seller or admin ('sellerAdminMiddleware').
 * Action: Attaches courier tracking (manual AWB or Shiprocket) and marks the shipment as Shipped.
 */
router.patch("/ship/:orderId", authenticate, sellerAdminMiddleware, CheckoutController.shipOrder);

/**
 * PATCH /pay-seller/:orderId
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Marks payment status as 'paidToSeller' after customer receives order and return window passes.
 */
router.patch("/pay-seller/:orderId", authenticate, adminMiddleware, CheckoutController.markOrderAsPaidToSeller);

/**
 * DELETE /:orderId
 * Allowed roles: Admin only ('adminMiddleware').
 * Action: Permanently deletes an order record from the system.
 */
router.delete("/:orderId", authenticate, adminMiddleware, CheckoutController.deleteOrder);

/**
 * PATCH /recalculate-gst/:orderId
 * Allowed roles: Authenticated user or admin.
 * Action: Recalculates GST tax amounts for an order if buyer/seller states or tax slabs need updating.
 */
router.patch("/recalculate-gst/:orderId", authenticate, CheckoutController.recalculateGST);

/**
 * POST /calculate-gst
 * Allowed roles: Public / all users (unauthenticated).
 * Action: Estimates itemized GST taxes for a proposed cart before actual checkout placement.
 */
router.post("/calculate-gst", CheckoutController.calculateGST);

/**
 * GET /debug/shiprocket
 * Allowed roles: Authenticated admin in non-production environments only.
 * Action: Diagnostic verification endpoint for Shiprocket shipping API credentials and connection.
 */
router.get(
	"/debug/shiprocket",
	(req, res, next) => {
		if (process.env.NODE_ENV === "production") {
			return res.status(404).json({ success: false, message: "Not found" });
		}
		next();
	},
	authenticate,
	adminMiddleware,
	CheckoutController.debugShiprocketIntegration,
);

export const CheckoutRoutes = router;


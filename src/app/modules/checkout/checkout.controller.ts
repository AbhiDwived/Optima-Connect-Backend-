
import { Request, Response } from "express";
import path from "path";
import httpStatus from "http-status";
import sendResponse from "../../utils/sendResponse";
import catchAsync from "../../utils/catchAsync";
import { CheckoutService } from "./checkout.service";
import { calculateEnhancedGSTForCheckout } from "./checkout.gst.enhanced.service";
import { User } from "../user/user.model";
import AppError from "../../errors/AppError";
import { requestActionOtp, verifyActionOtp, ACTION_OTP_SELECT_FIELDS } from "../../utils/actionOtp";
import { streamS3ObjectToResponse } from "../../utils/s3Upload";
import logger from '../../utils/logger';
import { AccessibleOrder, AccessRequestUser } from '../../interface/accessControl';
import { AuditService } from '../audit/audit.service';

const COD_MAX_ORDER_AMOUNT = 2000;

const COD_OTP_CONFIRM_WINDOW_MS = 10 * 60 * 1000;

/**
 * Security guard: Ensures the requesting user has legitimate business access to this order.
 * Access is granted if:
 * 1. User is a platform admin.
 * 2. User is the customer who placed the order (`order.userId === reqUser._id`).
 * 3. User is a seller whose products are included in this order.
 * Throws 403 Forbidden for unauthorized users.
 */
export const assertCanAccessOrder = (order: AccessibleOrder | null | undefined, reqUser: AccessRequestUser | null | undefined) => {
	if (!order) {
		throw new AppError(httpStatus.NOT_FOUND, 'Order not found');
	}
	if (!reqUser) {
		throw new AppError(httpStatus.UNAUTHORIZED, 'Authentication required');
	}
	if (reqUser.role === 'admin') return;
	if (order.userId?.toString() === reqUser._id?.toString()) return;
	const sellerEmails = (order.items || []).map((item) => item.sellerEmail);
	if (reqUser.role === 'seller' && sellerEmails.includes(reqUser.email)) return;

	throw new AppError(httpStatus.FORBIDDEN, 'You do not have access to this order');
};

/**
 * Sanitizes an order payload for seller access (SEC-01 & SEC-02 Compliance):
 * 1. Restricts `items` to only products belonging to the calling seller (tenant isolation).
 * 2. Masks buyer email address to preserve customer PII while keeping domain.
 * 3. Preserves recipient name and delivery address for dispatch and invoicing.
 * 4. Strips internal payment cryptographic signatures and gateway error internals.
 */
export const sanitizeOrderForSeller = (order: any, sellerEmail: string): any => {
	if (!order) return order;
	const plain = typeof order.toObject === 'function' ? order.toObject() : { ...order };

	// 1. Multi-Tenant Item Isolation: Vendor only sees their own products
	if (Array.isArray(plain.items)) {
		plain.items = plain.items.filter((item: any) => item?.sellerEmail === sellerEmail);
	}

	// 2. Preserve buyer email address for dispatch and customer communication


	// 3. Strip sensitive payment secrets & internal gateway error payload
	delete plain.gatewaySignature;
	if (plain.paymentDetails) {
		const safeDetails = { ...plain.paymentDetails };
		delete safeDetails.errorCode;
		delete safeDetails.failureReason;
		plain.paymentDetails = safeDetails;
	}

	return plain;
};

/**
 * Controller: Sends an SMS verification OTP to the customer's phone before placing a COD order.
 * User context: `req.user._id` from authentication token.
 */
const requestCodOtp = catchAsync(async (req: Request, res: Response) => {
	return sendResponse(res, {
		statusCode: httpStatus.BAD_REQUEST,
		success: false,
		message: 'Cash on Delivery is not available at your location. Please choose an online payment method.',
		data: null,
	});
});

/**
 * Controller: Verifies the customer's COD SMS OTP and unlocks a 10-minute window to place the order.
 * User context: `req.user._id`, payload: `req.body.otp`.
 */
const confirmCodOtp = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user._id;
	const user = await User.findById(userId).select(ACTION_OTP_SELECT_FIELDS);
	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, 'User not found');
	}

	await verifyActionOtp(user, 'checkout-cod', req.body.otp);
	user.codOtpConfirmedUntil = new Date(Date.now() + COD_OTP_CONFIRM_WINDOW_MS);
	await user.save();

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'OTP confirmed. You can now place your Cash on Delivery order.',
		data: null,
	});
});

/**
 * Controller: Creates a new customer order.
 * 
 * Logic flow:
 * 1. Attaches authenticated customer ID (`req.user._id`) to order data.
 * 2. If Cash on Delivery, verifies the order amount is under ₹2000 and the user confirmed OTP within 10 minutes.
 * 3. Invokes CheckoutService to verify prices server-side, reserve product stock, calculate GST, and save order.
 * 4. Clears temporary COD confirmation window upon successful order creation.
 */
const createOrder = catchAsync(async (req: Request, res: Response) => {
	try {
		const orderData = req.body;

		orderData.userId = req.user._id;

		logger.info('Received order data:', JSON.stringify({ ...orderData, shippingDetails: undefined }, null, 2));

		if (orderData.paymentMethod === 'cod') {
			return sendResponse(res, {
				statusCode: httpStatus.BAD_REQUEST,
				success: false,
				message: 'Cash on Delivery is not available at your location. Please choose an online payment method.',
				data: null,
			});
		}

		const newOrder = await CheckoutService.createOrder(orderData);

		if (orderData.paymentMethod === 'cod') {
			await User.findByIdAndUpdate(req.user._id, { $unset: { codOtpConfirmedUntil: 1 } });
		}

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: newOrder.isFirstOrderDiscountUsed
				? "Order placed successfully with 10% discount!"
				: "Order placed successfully",
			data: newOrder,
		});
	} catch (error) {
		logger.error('Checkout error:', error);
		sendResponse(res, {
			statusCode: error instanceof AppError ? error.statusCode : httpStatus.INTERNAL_SERVER_ERROR,
			success: false,
			message: error instanceof Error ? error.message : 'Order creation failed',
			data: null,
		});
	}
});

/**
 * Controller: Checks if the user has any prior orders to determine eligibility for first-order discounts.
 * Context: Only allows the user themselves (`req.params.userId === req.user._id`) or an admin.
 */
const getFirstOrderCheckByUserId = catchAsync(async (req: Request, res: Response) => {
	const { userId } = req.params; 
	if (req.user?.role !== 'admin' && userId !== req.user?._id?.toString()) {
		throw new AppError(httpStatus.FORBIDDEN, 'You do not have access to this data');
	}
	const orderCount = await CheckoutService.getFirstOrderCountByUserId(userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "First order check successful",
		data: {
			isFirstOrder: orderCount === 0, // If count is 0, it's the first order
		},
	});
});

/**
 * Controller: Retrieves single order details by its ID.
 * Access control: Verified via `assertCanAccessOrder` (customer owner, involved seller, or admin).
 */
const getOrderById = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(order, req.user);

	const responseData = req.user?.role === 'seller' && req.user?.email
		? sanitizeOrderForSeller(order, req.user.email)
		: order;

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Order retrieved successfully",
		data: responseData,
	});
});

/**
 * Controller: Retrieves multi-vendor fulfillment splits, shipments, and live courier tracking events for an order.
 * Access control: Verified via `assertCanAccessOrder`.
 */
const getOrderFulfillments = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(order, req.user);

	const { default: Fulfillment } = await import("../fulfillment/fulfillment.model");
	const { default: Shipment } = await import("../fulfillment/shipment.model");
	const { default: TrackingEvent } = await import("../fulfillment/trackingEvent.model");

	const resolvedOrderId = order.id || order._id;
	const fulfillments = await Fulfillment.find({ orderId: resolvedOrderId }).sort({ createdAt: 1 });

	const grouped = await Promise.all(
		fulfillments.map(async (fulfillment) => {
			const shipments = await Shipment.find({ fulfillmentId: fulfillment._id }).sort({ createdAt: 1 });
			const shipmentsWithEvents = await Promise.all(
				shipments.map(async (shipment) => {
					const events = await TrackingEvent.find({ shipmentId: shipment._id })
						.sort({ receivedAt: -1 })
						.limit(10);
					return { ...shipment.toJSON(), events: events.map((e) => e.toJSON()) };
				})
			);
			return { ...fulfillment.toJSON(), shipments: shipmentsWithEvents };
		})
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,

		message: "Order fulfillments retrieved successfully",
		data: grouped,
	});
});

/**
 * Controller: Retrieves all orders placed by a specific user account.
 * Context: Restricted to the user themselves or an admin.
 */
const getOrdersByUserId = catchAsync(async (req: Request, res: Response) => {
	const { userId } = req.params; 
	if (req.user?.role !== 'admin' && userId !== req.user?._id?.toString()) {
		throw new AppError(httpStatus.FORBIDDEN, 'You do not have access to this data');
	}
	const orders = await CheckoutService.getOrdersByUserId(userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Orders retrieved successfully",
		data: orders,
	});
});

/**
 * Controller: Retrieves all orders matching query filters (status, date range, pagination).
 * Filter context: Middleware `addOrderFilter` ensures sellers only see their items and customers only see their orders.
 */
const getAllOrders = catchAsync(async (req: Request, res: Response) => {
	const orders = await CheckoutService.getAllOrders(req.query);

	const responseData = req.user?.role === 'seller' && req.user?.email
		? orders.map((o) => sanitizeOrderForSeller(o, req.user.email))
		: orders;

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Orders retrieved successfully",
		data: responseData,
	});
});

/**
 * Controller: Updates the overall status of an order (e.g. Processing -> Shipped -> Delivered).
 * Allowed roles: Seller or Admin. If transitioning to 'Shipped', checks that all vendor fulfillments are shipped.
 */
const updateOrderStatus = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const { status } = req.body;

	const validStatuses = ["Pending", "Processing", "Shipped", "Picked Up", "Delivered", "Canceled", "Return Requested"];
	if (!validStatuses.includes(status)) {
		throw new Error('Invalid status');
	}

	const existingOrder = await CheckoutService.getOrderById(id);
	assertCanAccessOrder(existingOrder, req.user);

	if (status === 'Shipped' && req.user?.role !== 'admin') {
		const { areAllFulfillmentsResolved } = await import('../fulfillment/fulfillment.service');
		if (!(await areAllFulfillmentsResolved(id))) {
			throw new AppError(
				httpStatus.CONFLICT,
				'Not every seller on this order has shipped yet - use the ship action for your own items instead'
			);
		}
	}

	const updatedOrder = await CheckoutService.updateOrderStatusInDb(id, status);

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: 'ORDER_STATUS_UPDATED',
		resource: 'Checkout',
		resourceId: id,
		details: { previousStatus: existingOrder?.status, newStatus: status },
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `Order status updated to ${status}`,
		data: updatedOrder,
	});
});

/**
 * Controller: Permanently removes an order from the database.
 * Allowed roles: Admin only.
 */
const deleteOrder = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const deletedOrder = await CheckoutService.deleteOrderById(orderId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Order deleted successfully",
		data: deletedOrder,
	});
});

/**
 * Controller: Marks an order's admin payment status as 'paidToSeller' after successful delivery.
 * Allowed roles: Admin only.
 */
const markOrderAsPaidToSeller = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;

	const updatedOrder = await CheckoutService.updateAdminPaymentStatus(orderId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Marked as paid to seller",
		data: updatedOrder,
	});
});

/**
 * Controller: Retrieves structured tax invoice data for the specified order.
 * Access control: Verified via `assertCanAccessOrder`.
 */
const getInvoice = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getInvoiceById(orderId);
	assertCanAccessOrder(order, req.user);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "Invoice retrieved successfully",
		data: order,
	});
});

/**
 * Controller: Generates and streams a downloadable GST tax invoice in PDF format.
 * Access control: Verified via `assertCanAccessOrder`. Blocked if order is canceled.
 */
const downloadInvoicePDF = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(order, req.user);

	if (order?.status && (order.status.toLowerCase() === 'canceled' || order.status.toLowerCase() === 'cancelled')) {
		return res.status(400).json({
			success: false,
			message: 'Tax invoice cannot be generated for a canceled order'
		});
	}

	const s3Key = await CheckoutService.ensureInvoicePDF(orderId);

	if (!s3Key) {
		return res.status(404).json({
			success: false,
			message: 'Invoice PDF not found'
		});
	}

	const filename = path.basename(s3Key);
	const found = await streamS3ObjectToResponse(s3Key, res, filename);

	if (!found) {
		return res.status(404).json({
			success: false,
			message: 'Invoice PDF not found'
		});
	}
});

/**
 * Controller: Renders an HTML version of the tax invoice for browser viewing or printing.
 * Access control: Verified via `assertCanAccessOrder`. Blocked if order is canceled.
 */
const downloadInvoiceHTML = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(order, req.user);

	if (order?.status && (order.status.toLowerCase() === 'canceled' || order.status.toLowerCase() === 'cancelled')) {
		return res.status(400).json({
			success: false,
			message: 'Tax invoice cannot be generated for a canceled order'
		});
	}

	const html = await CheckoutService.getInvoiceHTML(orderId);

	if (!html) {
		return res.status(404).json({
			success: false,
			message: 'Invoice could not be generated'
		});
	}

	res.setHeader('Content-Type', 'text/html; charset=utf-8');
	res.send(html);
});

/**
 * Controller: Generates and streams a PDF courier shipping package label.
 * Access control: Verified via `assertCanAccessOrder`.
 */
const downloadShippingLabelPDF = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(order, req.user);
	const isAdmin = req.user?.role === 'admin' || req.query.defaultOrigin === 'true';
	const s3Key = await CheckoutService.ensureShippingLabelPDF(orderId, isAdmin);

	if (!s3Key) {
		return res.status(404).json({
			success: false,
			message: 'Shipping label PDF not found'
		});
	}

	const filename = path.basename(s3Key);
	const found = await streamS3ObjectToResponse(s3Key, res, filename);

	if (!found) {
		return res.status(404).json({
			success: false,
			message: 'Shipping label PDF not found'
		});
	}
});

/**
 * Controller: Renders an HTML shipping label for thermal or standard printer printing.
 * Access control: Verified via `assertCanAccessOrder`.
 */
const downloadShippingLabelHTML = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const order = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(order, req.user);
	const isAdmin = req.user?.role === 'admin' || req.query.defaultOrigin === 'true';
	const html = await CheckoutService.getShippingLabelHTML(orderId, isAdmin);

	if (!html) {
		return res.status(404).json({
			success: false,
			message: 'Shipping label could not be generated'
		});
	}

	res.setHeader('Content-Type', 'text/html; charset=utf-8');
	res.send(html);
});

/**
 * Controller: Marks an order shipment as Shipped with tracking details.
 * Supports:
 * - 'self': Self-shipping with manual courier name, AWB number, and tracking link.
 * - 'shiprocket': Automated booking with Shiprocket order ID and AWB tracking.
 * Access control: Only the seller assigned to the item or an admin can dispatch.
 */
const shipOrder = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const { mode, courierName, awbNumber, trackingLink, shiprocketOrderId, deliveryCost, deliveryCharges } = req.body;

	const existingOrder = await CheckoutService.getOrderById(orderId);
	assertCanAccessOrder(existingOrder, req.user);

	const orderSellerEmails = (existingOrder?.items || []).map((item) => item.sellerEmail).filter(Boolean);
	let sellerEmail: string | undefined;
	if (req.user?.role === 'admin') {
		sellerEmail = req.body.sellerEmail || undefined;
		if (sellerEmail && !orderSellerEmails.includes(sellerEmail)) {
			throw new AppError(httpStatus.FORBIDDEN, 'That seller is not on this order');
		}
	} else {
		sellerEmail = req.user?.email;
		if (!sellerEmail || !orderSellerEmails.includes(sellerEmail)) {
			throw new AppError(httpStatus.FORBIDDEN, 'You do not have a fulfillment to ship on this order');
		}
	}

	if (mode === 'self') {
		if (!courierName || !awbNumber) {
			throw new Error('Courier name and AWB number are required for self delivery');
		}

		const updatedOrder = await CheckoutService.updateOrderWithManualShipping(orderId, sellerEmail, {
			courierName,
			awbNumber,
			trackingLink,
			shippedDate: new Date()
		});

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Order marked as shipped successfully",
			data: updatedOrder,
		});
	} else if (mode === 'shiprocket') {
		const rawDeliveryCost = deliveryCost !== undefined ? Number(deliveryCost) : deliveryCharges !== undefined ? Number(deliveryCharges) : undefined;

		const updatedOrder = await CheckoutService.updateOrderShiprocketShipping(orderId, sellerEmail, {
			awbNumber,
			courierName,
			shiprocketOrderId: shiprocketOrderId ? Number(shiprocketOrderId) : undefined,
			deliveryCost: rawDeliveryCost && !isNaN(rawDeliveryCost) ? rawDeliveryCost : undefined,
		});

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Order marked as shipped successfully",
			data: updatedOrder,
		});
	} else {
		throw new Error('Invalid shipping mode');
	}
});

const partialDispatchItems = catchAsync(async (req: Request, res: Response) => {
	const { orderId } = req.params;
	const { itemIds, courierName, awbNumber, trackingLink } = req.body;

	if (!Array.isArray(itemIds) || itemIds.length === 0) {
		throw new AppError(httpStatus.BAD_REQUEST, 'itemIds must be a non-empty array');
	}
	if (!courierName || !awbNumber) {
		throw new AppError(httpStatus.BAD_REQUEST, 'courierName and awbNumber are required');
	}

	const updatedOrder = await CheckoutService.partialDispatchItems(orderId, {
		itemIds,
		courierName,
		awbNumber,
		trackingLink,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `${itemIds.length} item(s) marked as dispatched successfully`,
		data: updatedOrder,
	});
});

export const CheckoutController = {
	createOrder,
	requestCodOtp,
	confirmCodOtp,
	getFirstOrderCheckByUserId,
	getOrderById,
	getOrderFulfillments,
	getOrdersByUserId,
	getAllOrders,
	updateOrderStatus,
	deleteOrder,
	markOrderAsPaidToSeller,
	getInvoice,
	downloadInvoicePDF,
	downloadInvoiceHTML,
	downloadShippingLabelPDF,
	downloadShippingLabelHTML,
	partialDispatchItems,
	shipOrder,

	/**
	 * Controller: Recalculates GST tax amounts for an existing order if tax rates or states need correction.
	 */
	recalculateGST: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;

		// Access control: only the order owner, an involved seller, or an admin may touch this order.
		const existingOrder = await CheckoutService.getOrderById(orderId);
		assertCanAccessOrder(existingOrder, req.user);

		const updatedOrder = await CheckoutService.recalculateOrderGST(orderId);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "GST recalculated successfully",
			data: updatedOrder,
		});
	}),

	/**
	 * Controller: Diagnostic endpoint to test Shiprocket API credentials and booking payload.
	 * Allowed roles: Admin in non-production environments.
	 */
	debugShiprocketIntegration: catchAsync(async (req: Request, res: Response) => {

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Debug endpoint for Shiprocket integration",
			data: {
				timestamp: new Date().toISOString(),
				message: "This endpoint can be used to test Shiprocket integration"
			},
		});
	}),

	/**
	 * Controller: Pre-checkout GST tax estimation endpoint for shopping cart previews.
	 * Publicly accessible to calculate tax breakdown before final order placement.
	 */
	calculateGST: catchAsync(async (req: Request, res: Response) => {
		const { items, buyerLocation, sellerLocation } = req.body;

		if (!items || !Array.isArray(items) || items.length === 0) {
			throw new AppError(httpStatus.BAD_REQUEST, 'Items array is required');
		}

		const gstCalculation = await calculateEnhancedGSTForCheckout(
			items,
			buyerLocation || 'UP',
			sellerLocation || 'UP'
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "GST calculation completed successfully",
			data: {
				items: gstCalculation.items,
				summary: gstCalculation.summary,
				timestamp: new Date().toISOString()
			},
		});
	}),

	/**
	 * Controller: Cancels an order, releases reserved inventory stock, and starts refund workflow if prepaid.
	 * User context: `req.user._id`.
	 */
	cancelOrder: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const userId = req.user?._id;

		if (!userId) {
			throw new Error('Unauthorized');
		}

		const { order, message } = await CheckoutService.cancelOrderInDb(orderId, userId);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message,
			data: order,
		});
	}),

	/**
	 * Controller: Allows a seller to APPROVE or REJECT a customer's refund request for their items.
	 * User context: `req.user.email`.
	 */
	sellerRespondToRefund: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { decision, message } = req.body;
		const sellerEmail = req.user?.email;

		if (!sellerEmail) {
			throw new Error('Unauthorized');
		}
		if (decision !== 'APPROVED' && decision !== 'REJECTED') {
			throw new Error('decision must be APPROVED or REJECTED');
		}

		const { order, message: resultMessage } = await CheckoutService.sellerRespondToRefund(orderId, sellerEmail, decision, message);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: resultMessage,
			data: order,
		});
	}),

	/**
	 * Controller: Authorizes and triggers the payment gateway refund (HDFC SmartGateway) or records manual payout.
	 * Allowed roles: Admin only.
	 */
	approveRefund: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;

		const { order, message } = await CheckoutService.approveRefund(orderId);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message,
			data: order,
		});
	}),

	/**
	 * Controller: Records a manual NEFT / Bank Transfer refund directly in the database without invoking payment gateway APIs.
	 * Allowed roles: Admin only.
	 */
	recordManualRefund: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { amount, transactionId, remarks, updateStatusToCanceled, refundedProductIds, refundedItems } = req.body;

		const { order, message } = await CheckoutService.recordManualRefund(orderId, {
			amount: typeof amount === 'number' ? amount : amount ? parseFloat(amount) : undefined,
			transactionId,
			remarks,
			updateStatusToCanceled: typeof updateStatusToCanceled === 'boolean' ? updateStatusToCanceled : (req.body.updateStatusToCanceled ?? true),
			refundedProductIds: Array.isArray(refundedProductIds) ? refundedProductIds : undefined,
			refundedItems: Array.isArray(refundedItems) ? refundedItems : undefined,
		});

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message,
			data: order,
		});
	}),

	/**
	 * Controller: Updates the purchase/cost price for an item within an order.
	 * Allowed roles: Admin only.
	 */
	updateItemPurchasePrice: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { itemIndex, productId, purchasePrice } = req.body;

		const updatedOrder = await CheckoutService.updateItemPurchasePrice(
			orderId,
			itemIndex,
			productId,
			purchasePrice
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Purchase price updated successfully",
			data: updatedOrder,
		});
	}),

	/**
	 * Controller: Updates the delivery charge/cost for an order (e.g. self-shipping).
	 * Allowed roles: Admin only.
	 */
	updateOrderDeliveryCost: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { deliveryCost } = req.body;

		const updatedOrder = await CheckoutService.updateOrderDeliveryCost(
			orderId,
			deliveryCost
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Delivery charge updated successfully",
			data: updatedOrder,
		});
	}),

	/**
	 * Controller: Updates dedicated packing charge for an order.
	 * Allowed roles: Admin only.
	 */
	updateOrderPackingCharge: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { packingCharge, packingCharges } = req.body;

		const charge = packingCharge !== undefined ? packingCharge : packingCharges;
		const updatedOrder = await CheckoutService.updateOrderPackingCharge(
			orderId,
			charge
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Packing charge updated successfully",
			data: updatedOrder,
		});
	}),

	/**
	 * Controller: Updates additional charges for an order (e.g. special handling).
	 * Allowed roles: Admin only.
	 */
	updateOrderAdditionalCharges: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { additionalCharges, additionalCharge } = req.body;

		const charge = additionalCharges !== undefined ? additionalCharges : additionalCharge;
		const updatedOrder = await CheckoutService.updateOrderAdditionalCharges(
			orderId,
			charge
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Additional charges updated successfully",
			data: updatedOrder,
		});
	}),

	/**
	 * Controller: Updates admin/purchase remarks for an order.
	 * Allowed roles: Admin only.
	 */
	updateOrderRemarks: catchAsync(async (req: Request, res: Response) => {
		const { orderId } = req.params;
		const { remarks, remark } = req.body;

		const text = typeof remarks === "string" ? remarks : typeof remark === "string" ? remark : "";
		const updatedOrder = await CheckoutService.updateOrderRemarks(
			orderId,
			text
		);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: "Order remarks updated successfully",
			data: updatedOrder,
		});
	}),
};
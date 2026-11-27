/* eslint-disable @typescript-eslint/no-require-imports -- lazy requires avoid circular imports between checkout/tax/fulfillment modules */

import mongoose, { Document, UpdateQuery } from "mongoose";
import { defaultShippingFor } from './shipping.constants';
import { sendOrderConfirmationEmail, sendOrderStatusConfirmationEmail, sendInvoiceEmail, sendOrderCancelledEmail } from "../../utils/email";
import { emailShell, statusPill, kvTable, itemsTable, emailButton } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";
import Product from "../product/product.model";
import Coupon from "../coupon/coupon.model";
import { TCheckout } from "./checkout.interface";
import { TProduct } from "../product/product.interface";
import { InvoiceOrderData } from "../tax/invoice.types";
import Checkout, { CheckoutDocument, TCheckout as TCheckoutModel } from "./checkout.model";
import AppError from "../../errors/AppError";
import httpStatus from "http-status";
import { GSTServices } from "../tax/gst.service";
import { s3ObjectExists, deleteS3ObjectByKey } from "../../utils/s3Upload";
import { User } from "../user/user.model";
import { calculateEnhancedGSTForCheckout, calculateDeliveryGST } from "./checkout.gst.enhanced.service";
import { NotificationService } from "../notification/notification.service";

import { trackByOrderId } from "../shiprocket/shiprocket.service";
import { Seller } from "../seller/seller.model";
import { EventLogService } from "../marketing/eventLog/eventLog.service";
import { splitOrderIntoFulfillments, findOrCreateFulfillmentForSeller, areAllFulfillmentsResolved, cancelFulfillmentsForOrder, UNCANCELLABLE_FULFILLMENT_STATUSES } from "../fulfillment/fulfillment.service";
import Fulfillment from "../fulfillment/fulfillment.model";
import Shipment from "../fulfillment/shipment.model";
import logger from '../../utils/logger';
import { reserveStockWithRollback, releaseReservedStock } from "./inventory.utils";
import { PaymentService, GatewayRefundEntry } from "../payment/payment.service";
import { computeCancellationRefundAmount, computeRefundApprovalOutcome, computeSellerRefundResponseStatus } from "./refund.utils";
import { normalizePhoneE164 } from "../../utils/phone";
import appConfig from "../../config";
import { roundOff } from "../../utils/pricing.utils";

/**
 * Resolves pickup address from the seller's registered brand profile when an order
 * belongs entirely to a single vendor (used for automated shipping origin calculation).
 */
const resolveSingleSellerShipFrom = async (items: Array<{ sellerEmail?: string; productId: unknown }>) => {
	const sellerEmails = [...new Set(items.map((item) => item.sellerEmail).filter(Boolean))];
	if (sellerEmails.length !== 1) return null;

	try {
		const seller = await Seller.findOne({ userEmail: sellerEmails[0] });
		if (!seller?.brand?.address) return null;
		const { address, gstin, phone: brandPhone, name: brandName } = seller.brand;
		return {
			name: address.companyName || brandName || sellerEmails[0],
			address: address.streetAddress || '',
			city: address.city || '',
			state: address.state || '',
			pincode: address.postalCode || '',
			gstin: gstin || '',
			phone: brandPhone || '',
		};
	} catch {
		return null;
	}
};

/**
 * Calculates the maximum allowable discount based on active database coupons.
 * 
 * Security rule:
 * - Prevents malicious users from submitting arbitrary discount amounts from client requests.
 * - Caps client-requested discount to legitimate active promotions in MongoDB.
 */
const getMaxLegitimateDiscount = async (items: { productId: { toString(): string }; price: number; quantity: number }[]): Promise<number> => {
	const productIds = [...new Set(items.map((item) => item.productId.toString()))];
	const now = new Date();

	const activeCoupons = await Coupon.find({
		isActive: true,
		$or: [
			{ productId: { $in: productIds } },
			{ productId: { $exists: false } },
			{ productId: null },
		],
		$and: [
			{ $or: [{ startsAt: { $exists: false } }, { startsAt: { $lte: now } }] },
			{ $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gte: now } }] },
		],
	}).lean();

	const usableCoupons = activeCoupons.filter(
		(c) => !c.usageLimit || c.usedCount < c.usageLimit
	);

	// Global coupons (without productId) apply to the whole order
	const globalCoupons = usableCoupons.filter((c) => !c.productId);
	const rawSum = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
	const maxGlobalDiscount = globalCoupons.reduce((max, c) => {
		const val = c.discountType === 'percentage'
			? (rawSum * (c.discountValue || 0)) / 100
			: (c.discountValue || 0);
		return Math.max(max, val);
	}, 0);

	const itemLevelDiscount = items.reduce((totalCap, item) => {
		const itemTotal = item.price * item.quantity;
		const applicable = usableCoupons.filter(
			(c) => c.productId && c.productId.toString() === item.productId.toString()
		);
		const bestDiscount = applicable.reduce((max, c) => {
			const discount = c.discountType === 'percentage'
				? (itemTotal * c.discountValue) / 100
				: Math.min(c.discountValue, itemTotal);
			return Math.max(max, discount);
		}, 0);
		return totalCap + bestDiscount;
	}, 0);

	return Math.max(itemLevelDiscount, maxGlobalDiscount);
};

/**
 * Runtime check to detect whether the MongoDB deployment supports multi-document transactions.
 * Transactions require a replica set topology; standalone instances fallback to manual rollback.
 */
let transactionsSupported: boolean | null = null;
async function checkTransactionSupport(): Promise<boolean> {
	if (transactionsSupported !== null) return transactionsSupported;
	const session = await mongoose.startSession();
	try {
		await session.withTransaction(async () => {
			// No-op probe - just needs to succeed or throw under this deployment's topology.
		});
		transactionsSupported = true;
	} catch {
		transactionsSupported = false;
	} finally {
		await session.endSession();
	}
	return transactionsSupported;
}

/**
 * Primary order creation service workflow.
 * 
 * Steps:
 * 1. Validates line items and fetches verified server prices directly from Product collection.
 * 2. Enforces maximum allowable discounts to prevent price-tampering attacks.
 * 3. Calculates itemized GST (Intrastate CGST+SGST vs Interstate IGST) and delivery tax.
 * 4. Atomically reserves product inventory stock (using transactions or atomic decrement with rollback).
 * 5. Backfills user phone number if registered via Google OAuth without phone.
 * 6. For COD orders, immediately triggers order placed confirmation notifications.
 */
const createOrder = async (orderData: TCheckout) => {
		if (!orderData.userId || !orderData.items || orderData.items.length === 0) {
			throw new AppError(httpStatus.BAD_REQUEST, 'Invalid order data: missing userId or items');
		}

		const productIds = [...new Set(orderData.items.map(item => item.productId))];
		const invalidId = productIds.find((id) => !mongoose.isValidObjectId(id));
		if (invalidId) {
			throw new AppError(httpStatus.BAD_REQUEST, `Invalid product id: ${invalidId}`);
		}
		const products = await Product.find({ _id: { $in: productIds } }).lean();
		const productMap = new Map(products.map(p => [p._id.toString(), p]));

		const resolveServerPrice = (product: Pick<TProduct, 'variants' | 'finalPrice' | 'discountPrice' | 'price'>, item: { color?: string; size?: string }): number => {
			const variants = Array.isArray(product?.variants) ? product.variants : [];
			if (variants.length > 0) {
				const matchedVariant = variants.find((v) => {
					const colorOk = !item.color || (Array.isArray(v.color) && v.color.includes(item.color));
					const sizeOk = !item.size || (Array.isArray(v.size) && v.size.includes(item.size));
					return colorOk && sizeOk;
				}) || variants[0]; 
				return matchedVariant.finalprice ?? matchedVariant.price ?? matchedVariant.baseprice ?? product?.finalPrice ?? product?.discountPrice ?? product?.price ?? 0;
			}

			return product?.finalPrice ?? product?.discountPrice ?? product?.price ?? 0;
		};

		orderData.items = orderData.items.map((item) => {
			const product = productMap.get(item.productId.toString());
			if (!product) {
				throw new AppError(httpStatus.NOT_FOUND, `Product ${item.productId} not found or unavailable`);
			}
			if (product.status && product.status !== 'active') {
				throw new AppError(httpStatus.BAD_REQUEST, `"${product.name}" is not available for purchase`);
			}
			const resolvedPrice = resolveServerPrice(product, item);
			if (product.isPriceOnRequest || !(resolvedPrice > 0)) {
				throw new AppError(httpStatus.BAD_REQUEST, `"${product.name}" is quote-only — please request a quote instead of ordering directly`);
			}
			return { ...item, price: resolvedPrice };
		});

		const verifiedOriginalAmount = orderData.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
		orderData.originalAmount = verifiedOriginalAmount;

		// Security: never trust a client-supplied totalAmount outright. Bound it to what an
		// actually active coupon for these products could legitimately justify, so a tampered
		// (e.g. near-zero) amount falls back to the verified price instead of being accepted.
		const maxLegitimateDiscount = await getMaxLegitimateDiscount(orderData.items);
		const minAllowedTotal = Math.max(0, verifiedOriginalAmount - maxLegitimateDiscount);

		if (!orderData.totalAmount || orderData.totalAmount > verifiedOriginalAmount || orderData.totalAmount < minAllowedTotal) {
			orderData.totalAmount = verifiedOriginalAmount;
		}

		if (orderData.couponCode) {
			try {
				const now = new Date();
				const matchedCoupon = await Coupon.findOne({
					code: orderData.couponCode.trim().toUpperCase(),
					isActive: true,
				});
				const isValid = !!matchedCoupon
					&& (!matchedCoupon.expiresAt || new Date(matchedCoupon.expiresAt) > now)
					&& (!matchedCoupon.startsAt || new Date(matchedCoupon.startsAt) <= now)
					&& (!matchedCoupon.usageLimit || matchedCoupon.usedCount < matchedCoupon.usageLimit);

				if (isValid && matchedCoupon) {
					// Atomic guard: only increment if the coupon is still valid and under its limit,
					// so concurrent orders can't push usedCount past usageLimit.
					const updateDoc: any = { $inc: { usedCount: 1 } };
					if (orderData.userId) {
						updateDoc.$push = {
							usedByUsers: {
								userId: orderData.userId,
								usedAt: now,
							},
						};
					}

					const res = await Coupon.updateOne(
						{
							_id: matchedCoupon._id,
							isActive: true,
							$and: [
								{ $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }] },
								{ $or: [{ usageLimit: { $exists: false } }, { usageLimit: null }, { $expr: { $lt: ['$usedCount', '$usageLimit'] } }] },
							],
						},
						updateDoc
					);
					if (res.modifiedCount === 0) {
						// Lost the race / became invalid between read and write — don't persist the code.
						orderData.couponCode = undefined;
					}
				} else {
					// Expired / exhausted / inactive coupon: never record it on the order or count a use.
					orderData.couponCode = undefined;
				}
			} catch (err) {
				logger.warn?.('Failed to track coupon usage count:', err);
			}
		}

		const buyerLocation = orderData.shippingDetails?.state ||
			orderData.shippingDetails?.district ||
			orderData.shippingDetails?.city || 'UP';

		let sellerLocation = 'UP'; 
		if (orderData.items.length > 0) {
			try {
				const firstProduct = productMap.get(orderData.items[0].productId.toString());
				if (firstProduct?.sellerEmail) {

					const seller = await Seller.findOne({ userEmail: firstProduct.sellerEmail });
					if (seller?.brand?.address?.state) {
						sellerLocation = seller.brand.address.state;
					}
				}
			} catch (err) {

				logger.info('Error fetching seller location:', err);
			}
		}

		logger.info('Checkout Service Debug:');
		logger.info('- Buyer Location:', buyerLocation);
		logger.info('- Seller Location:', sellerLocation);

		const rawItemSum = orderData.items.reduce((sum, item) => sum + (item.finalPrice ?? item.price) * item.quantity, 0);
		// Tax is calculated on base item prices; coupon discount reduces the final payable amount directly
		const discountRatio = 1;

		const gstCalculation = await calculateEnhancedGSTForCheckout(
			orderData.items,
			buyerLocation,
			sellerLocation,
			discountRatio
		);

		const calculatedDiscount = orderData.originalAmount && orderData.totalAmount ?
			(orderData.originalAmount - orderData.totalAmount) : (orderData.discount || 0);

		// Security: never trust client-supplied order lifecycle / payment-state fields.
		// These are assigned by the server only (schema defaults, gateway verification,
		// admin/seller actions). Stripping them prevents a buyer from creating an order
		// pre-marked as paid/delivered via the request body.
		const FORBIDDEN_CLIENT_ORDER_FIELDS = [
			'status', 'orderStatus', 'adminPaymentStatus', 'paymentStatus',
			'isPaidToSeller', 'transactionId', 'gatewayOrderId', 'gatewaySignature',
			'paymentDetails', 'paymentId', 'stockReserved', 'paymentVerificationAttempts',
			'lastPaymentVerificationAt', 'invoiceNumber', 'invoiceDate',
			'shippedAt', 'pickedUpAt', 'deliveredAt', 'dispatchDate',
			'isFirstOrderDiscountUsed', 'discountApplied',
		] as const;
		for (const field of FORBIDDEN_CLIENT_ORDER_FIELDS) {
			delete (orderData as unknown as Record<string, unknown>)[field];
		}

		const order = new Checkout({
			...orderData,
			originalAmount: orderData.originalAmount || gstCalculation.summary.subtotal,
			discount: calculatedDiscount,
			orderDate: new Date(),

			cgst: gstCalculation.summary.totalCGST,
			sgst: gstCalculation.summary.totalSGST,
			igst: gstCalculation.summary.totalIGST,
			taxAmount: gstCalculation.summary.totalTax,
			taxType: gstCalculation.summary.taxType,
			gstRate: gstCalculation.summary.averageGSTRate,

			items: orderData.items.map((item, index) => ({
				...item,
				gstRate: gstCalculation.items[index]?.gstRate,
				hsnCode: gstCalculation.items[index]?.hsnCode || '9999',
				taxAmount: gstCalculation.items[index]?.totalTax || 0
			}))
		});

		// Payment is not yet confirmed at creation time — start every online order as 'Pending'.
		// The payment verification / webhook flow promotes it to 'Confirmed' once the gateway
		// reports a successful charge (it already handles orders in the 'Pending' state).
		order.status = 'Pending';

		const baseSubtotal = order.totalAmount || gstCalculation.summary.subtotal || 0;
		const defaultShippingCost = defaultShippingFor(baseSubtotal);

		if (defaultShippingCost === 0) {
			order.shippingCost = 0;
		} else if (orderData.shippingCost !== undefined && orderData.shippingCost !== null && orderData.shippingCost > 0) {
			// Multi-seller orders split FLAT_SHIPPING_FEE across sellers; enforce that shipping
			// cannot be arbitrarily tampered to near-zero unless it is a legitimate proportional split
			order.shippingCost = orderData.shippingCost >= defaultShippingCost
				? defaultShippingCost
				: (orderData.shippingCost >= 1 ? orderData.shippingCost : defaultShippingCost);
		} else {
			order.shippingCost = defaultShippingCost;
		}

		const totalCharges = (order.shippingCost || 0) + (orderData.shiprocketCharges || 0) + (order.deliveryCharges || 0);
		if (orderData.shiprocketCharges && orderData.shiprocketCharges > 0) {
			order.shiprocketCharges = orderData.shiprocketCharges;
		}

		let deliveryGSTAmount = 0;
		let deliveryCGST = 0;
		let deliverySGST = 0;
		let deliveryIGST = 0;

		if (totalCharges > 0) {
			const deliveryGSTCalc = await calculateDeliveryGST(
				totalCharges,
				buyerLocation,
				sellerLocation
			);
			deliveryGSTAmount = deliveryGSTCalc.totalTax;
			deliveryCGST = deliveryGSTCalc.cgst;
			deliverySGST = deliveryGSTCalc.sgst;
			deliveryIGST = deliveryGSTCalc.igst;
			order.deliveryGST = deliveryGSTAmount;
		}

		// Update order GST to include delivery GST
		order.cgst = Number(((gstCalculation.summary.totalCGST || 0) + deliveryCGST).toFixed(2));
		order.sgst = Number(((gstCalculation.summary.totalSGST || 0) + deliverySGST).toFixed(2));
		order.igst = Number(((gstCalculation.summary.totalIGST || 0) + deliveryIGST).toFixed(2));
		order.taxAmount = Number(((gstCalculation.summary.totalTax || 0) + deliveryGSTAmount).toFixed(2));

		const baseAmount = order.totalAmount || gstCalculation.summary.subtotal;
		order.grandTotal = roundOff(baseAmount + totalCharges + order.taxAmount);
		order.totalPrice = order.totalAmount; 

		if (await checkTransactionSupport()) {

			const session = await mongoose.startSession();
			try {
				await session.withTransaction(async () => {
					for (const item of order.items) {
						const reserveResult = await Product.updateOne(
							{ _id: item.productId, stockQuantity: { $gte: item.quantity } },
							{ $inc: { stockQuantity: -item.quantity } },
							{ session }
						);
						if (reserveResult.matchedCount === 0) {
							throw new AppError(httpStatus.CONFLICT, `Insufficient stock for "${item.name || item.productId}" — only a limited quantity is available.`);
						}
					}
					order.stockReserved = true;
					await order.save({ session });
				});
			} finally {
				await session.endSession();
			}
		} else {

			const reservedStock = await reserveStockWithRollback(order.items, Product);
			order.stockReserved = true;

			try {
				await order.save();
			} catch (saveError) {

				await releaseReservedStock(reservedStock, Product);
				throw saveError;
			}
		}

		const shortOrderId = order._id ? String(order._id).slice(-6) : 'unknown';
		order.id = shortOrderId; 

		if (orderData.userId && orderData.shippingDetails?.phone) {
			try {
				const customer = await User.findById(orderData.userId);
				if (customer && (!customer.phone || ['Not provided', 'google-auth'].includes(customer.phone))) {
					customer.phone = normalizePhoneE164(orderData.shippingDetails.phone);
					await customer.save();
				}
			} catch  {
				// Non-fatal background sync
			}
		}

		if (order.paymentMethod === 'cod') {
			sendOrderPlacedNotifications(order).catch((err) =>
				logger.error(`Post-order notification failed for COD order ${order._id}:`, err?.message)
			);
		} else {

			logger.info(`Online payment order ${order._id} created with Pending status. Notifications deferred until payment confirmation.`);
		}

		return order.toJSON();
};

/**
 * Dispatches multi-channel order placed alerts:
 * - Customer: Email, SMS, and WhatsApp order confirmation.
 * - Sellers: Vendor notifications alerting them of new orders to fulfill.
 * - Admin: Internal dashboard and notification logs.
 * - Tax Invoice: Triggers asynchronous GST invoice PDF generation.
 */
const sendOrderPlacedNotifications = async (orderInput: { _id?: unknown; id?: string }) => {
	try {
		const orderId = orderInput._id || orderInput.id;
		if (!orderId) return;

		const order = await Checkout.findById(orderId);
		if (!order) return;

		if (order.orderConfirmationSentAt) {
			logger.info(`Order placement notifications already sent for order ${order._id}`);
			return;
		}

		order.orderConfirmationSentAt = new Date();
		await order.save();

		splitOrderIntoFulfillments(order).catch((err) =>
			logger.error(`Fulfillment split failed for order ${order._id}:`, err?.message)
		);

		EventLogService.logEvent({
			eventType: 'purchase',
			userId: order.userId,
			metadata: { orderId: order._id, grandTotal: order.grandTotal },
		}).catch((err) => logger.error('Event log for purchase failed:', err?.message));

		try {
			for (const item of order.items) {
				if (item.sellerEmail) {
					const sellerUser = await User.findOne({ email: item.sellerEmail });
					if (sellerUser) {
						logger.info('Creating notification for seller user ID:', sellerUser._id);
						await NotificationService.createNotification({
							user: sellerUser._id.toString(),
							type: 'order_update',
							message: `🎉 New Order #${order._id ? String(order._id).slice(-6) : 'N/A'} - ${item.name} (Qty: ${item.quantity}) - ₹${item.price * item.quantity} from ${order.shippingDetails?.fullName || 'Customer'}`,
							link: '/dashboard/seller/orders'
						});
					}
				}
			}
		} catch (error) {
			logger.error('Failed to create seller notifications:', error);
		}

		try {
			const shortOrderId = `MIREXA-${order._id.toString().slice(-6)}`;
			const itemsBySeller = new Map<string, typeof order.items>();
			for (const item of order.items) {
				if (!item.sellerEmail) continue;
				const list = itemsBySeller.get(item.sellerEmail) || [];
				list.push(item);
				itemsBySeller.set(item.sellerEmail, list);
			}

			for (const [sellerEmail, items] of itemsBySeller) {
				const seller = await Seller.findOne({ userEmail: sellerEmail });
				if (!seller?.brand?.whatsapp) continue;

				const firstItem = items[0];
				const sellerAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
				const productName = items.length > 1
					? `${firstItem.name || 'Product'} (+${items.length - 1} more)`
					: (firstItem.name || 'Product');

				NotificationDispatcher.dispatch({
					event: 'order.new-seller-whatsapp',
					channel: 'whatsapp',
					recipientContact: seller.brand.whatsapp,
					templateId: 'seller_new_order',
					variables: {
						sellerName: seller.brand?.address?.contactPerson || seller.brand?.name || 'Seller',
						orderId: shortOrderId,
						productName,
						quantity: String(firstItem.quantity),
						orderAmount: sellerAmount.toFixed(2),
						customerName: order.shippingDetails?.fullName || 'Customer',
						orderDate: new Date(order.orderDate).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }),
						orderMongoId: String(order._id),
						imageUrl: firstItem.productImage?.[0] || '',
					},
				}).catch((err) => logger.error('Seller new-order WhatsApp failed:', err?.message));
			}
		} catch (error) {
			logger.error('Failed to send seller_new_order WhatsApp notifications:', error);
		}

		const formattedItems = order.items.map((item) => ({
			productId: item.productId,
			quantity: item.quantity,
			price: item.price,
			sellerEmail: item.sellerEmail || '',
			name: item.name || "Product",
			color: item.color || "N/A",
			size: item.size || "N/A"
		}));

		sendOrderConfirmationEmail({
			to: order.shippingDetails?.email || '',
			name: order.shippingDetails?.fullName || '',
			phone: order.shippingDetails?.phone || '',
			address: order.shippingDetails?.address || '',
			status: order.status || 'Confirmed',
			deliveryNote: order.shippingDetails?.deliveryNote || '',
			country: order.shippingDetails?.country || '',
			district: order.shippingDetails?.district || '',
			city: order.shippingDetails?.city || '',
			orderId: order._id ? String(order._id) : '',
			items: formattedItems,
			totalAmount: order.totalAmount,
			shippingCost: order.shippingCost,
			discountApplied: order.discount || 0,
			totalPrice: order.totalAmount
		}).catch((err) => logger.error('Order confirmation email failed:', err?.message));

		sendInvoiceEmail({
			to: order.shippingDetails?.email || '',
			name: order.shippingDetails?.fullName || '',
			orderId: order._id ? String(order._id) : '',
			invoiceUrl: `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/v1/checkout/invoice-pdf/${order._id}`
		}).catch((err) => logger.error('Invoice email failed:', err?.message));

		try {
			const adminUsers = await User.find({ role: 'admin' });
			for (const admin of adminUsers) {
				await NotificationService.createNotification({
					user: admin._id.toString(),
					type: 'order_update',
					message: `🛒 New Order #${order._id ? String(order._id).slice(-6) : 'N/A'} - ₹${(order.grandTotal ?? order.totalAmount)?.toFixed(2)} from ${order.shippingDetails?.fullName || 'Customer'} (${order.items?.length || 0} item${order.items?.length === 1 ? '' : 's'})`,
					link: '/dashboard/admin/orders'
				});
			}
		} catch (error) {
			logger.error('Failed to create admin in-app notifications:', error);
		}

		try {
			let adminPhone = process.env.ADMIN_WHATSAPP || process.env.ADMIN_PHONE;
			if (!adminPhone) {
				const adminUserWithPhone = await User.findOne({ role: 'admin', phone: { $exists: true, $ne: '' } });
				adminPhone = adminUserWithPhone?.phone;
			}

			if (adminPhone) {
				const shortOrderId = `MIREXA-${order._id.toString().slice(-6)}`;
				const firstItem = order.items?.[0];
				const totalQuantity = order.items.reduce((sum: number, item) => sum + (item.quantity || 1), 0);
				const productName = order.items.length > 1
					? `${firstItem?.name || 'Product'} (+${order.items.length - 1} more items)`
					: (firstItem?.name || 'Product');

				NotificationDispatcher.dispatch({
					event: 'order.admin-new-order-whatsapp',
					channel: 'whatsapp',
					recipientContact: adminPhone,
					templateId: 'seller_new_order',
					variables: {
						sellerName: 'Admin',
						orderId: shortOrderId,
						productName,
						quantity: String(totalQuantity),
						orderAmount: (order.grandTotal ?? order.totalAmount)?.toFixed(2),
						customerName: order.shippingDetails?.fullName || 'Customer',
						orderDate: new Date(order.orderDate || Date.now()).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }),
						orderMongoId: String(order._id),
						imageUrl: firstItem?.productImage?.[0] || '',
					},
				}).catch((err) => logger.error('Admin new-order WhatsApp notification failed:', err?.message));
			}
		} catch (error) {
			logger.error('Failed to send admin WhatsApp notification:', error);
		}

		if (appConfig.admin_email) {
			try {
				const lineItems = order.items.map((i) => ({
					name: i.name || 'Product',
					meta: `Seller: ${i.sellerName || i.sellerEmail || 'N/A'} | SKU/ID: ${i.productId || 'N/A'}${i.color && i.color !== 'N/A' ? ` | Color: ${i.color}` : ''}${i.size && i.size !== 'N/A' ? ` | Size: ${i.size}` : ''}`,
					qty: i.quantity || 1,
					price: (i.price || 0) * (i.quantity || 1),
				}));

				const orderShortId = String(order._id).slice(-6).toUpperCase();
				const adminEmailHtml = emailShell(
					`
						<p style="margin:0 0 16px;">A new order has been placed on <strong>Optima Connect</strong>.</p>
						${kvTable([
							['Order ID', `#${orderShortId} (${String(order._id)})`],
							['Order Date', new Date(order.orderDate || Date.now()).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })],
							['Customer Name', order.shippingDetails?.fullName || 'N/A'],
							['Customer Phone', order.shippingDetails?.phone || 'N/A'],
							['Customer Email', order.shippingDetails?.email || 'N/A'],
							['Delivery Address', `${order.shippingDetails?.address || ''}, ${order.shippingDetails?.city || ''}, ${order.shippingDetails?.state || order.shippingDetails?.district || ''} - ${order.shippingDetails?.pincode || order.shippingDetails?.postalCode || ''}`],
							['Payment Method', `${(order.paymentMethod || 'cod').toUpperCase()} (${order.adminPaymentStatus || 'pending'})`],
							['Subtotal', `₹${(order.originalAmount ?? order.totalAmount)?.toFixed(2)}`],
							['Discount', `₹${(order.discount || 0).toFixed(2)}`],
							['Shipping Charges', `₹${(order.shippingCost || 0).toFixed(2)}`],
							['Grand Total', `₹${(order.grandTotal ?? order.totalAmount)?.toFixed(2)}`],
						])}
						<div style="margin:20px 0 8px;font-weight:600;font-size:14px;color:#221D19;">Ordered Items</div>
						${itemsTable(lineItems)}
						${emailButton(`${appConfig.domain_url.replace(/\/$/, '')}/dashboard/admin/orders`, 'View Order in Admin Dashboard')}
					`,
					{ eyebrow: 'Admin Notification', title: `🛒 New Order #${orderShortId}` }
				);

				NotificationDispatcher.notifyEmail({
					event: 'order.admin-new-order',
					to: appConfig.admin_email,
					subject: `🛒 New Order Placed #${orderShortId} - ₹${(order.grandTotal ?? order.totalAmount)?.toFixed(2)} (${order.shippingDetails?.fullName || 'Customer'})`,
					html: adminEmailHtml,
				}).catch((err) => logger.error('Admin order alert email failed:', err?.message));
			} catch (error) {
				logger.error('Failed to construct or send admin order email:', error);
			}
		}

		try {
			const actualSeller = await resolveSingleSellerShipFrom(order.items);
			let buyerPincode =
				order.shippingDetails?.pincode ||
				order.shippingDetails?.postalCode ||
				'';
			if (!buyerPincode && order.shippingDetails?.address) {
				const pinMatch = order.shippingDetails.address.match(/\b\d{6}\b/);
				if (pinMatch) buyerPincode = pinMatch[0];
			}
			await GSTServices.generateGSTInvoice({
				orderId: order._id ? String(order._id) : '',
				sellerId: order.items[0]?.sellerEmail || "unknown",
				actualSeller,
				buyerId: order.userId,
				buyerName: order.shippingDetails?.fullName || '',
				buyerAddress: order.shippingDetails?.address || '',
				buyerCity: order.shippingDetails?.city || '',
				buyerPhone: order.shippingDetails?.phone || '',
				buyerState: order.shippingDetails?.district || order.shippingDetails?.state || 'UP',
				buyerPincode: buyerPincode,
				paymentMethod: order.paymentMethod || 'cod',
				adminPaymentStatus: order.adminPaymentStatus,
				transactionId: order.transactionId,
				sellerState: 'UP',
				taxType: order.taxType || 'INTRASTATE',
				originalAmount: order.originalAmount,
				gstRate: order.gstRate,
				sellerName: order.items[0]?.sellerName || "Optima Connect",
				sellerAddress: process.env.SELLER_ADDRESS || "Default Address",
				sellerCity: process.env.SELLER_CITY || "Default City",
				sellerPincode: process.env.SELLER_PINCODE || "000000",
				sellerPhone: process.env.SELLER_PHONE || "0000000000",
				sellerGstin: "",
				sellerPan: "",
				sellerCin: "",
				shippingCharges: order.shippingCost ?? 0,
				deliveryCharges: order.deliveryCharges || 0,
				deliveryGstRate: 18,
				deliveryHsn: "996519",
				defaultHsn: "8518",
				frontendUrl: process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000",
				websiteUrl: "www.Optima Connect.com",
				items: order.items.map((item) => ({
					productId: item.productId,
					name: item.name || "Product",
					quantity: item.quantity,
					price: item.price,
					finalPrice: item.finalPrice || item.price,
					originalPrice: order.originalAmount ? (order.originalAmount / order.items.length) : item.price,
					sellerEmail: item.sellerEmail,
					gstRate: item.gstRate || 18,
					hsnCode: item.hsnCode || '9999',
					taxAmount: item.taxAmount || 0,
					cgst: order.cgst ? order.cgst / order.items.length : 0,
					sgst: order.sgst ? order.sgst / order.items.length : 0,
					igst: order.igst ? order.igst / order.items.length : 0,
					taxableValue: item.price * item.quantity,
					total: item.price * item.quantity
				})),
				subtotal: order.totalAmount,
				totalTax: order.taxAmount || 0,
				grandTotal: order.grandTotal,
				taxRegion: "IN",
				cgst: order.cgst || 0,
				sgst: order.sgst || 0,
				igst: order.igst || 0,
				deliveryTaxAmount: order.deliveryGST || 0
			});
		} catch (invoiceError: unknown) {
			logger.error('GST invoice generation error:', invoiceError);
		}
	} catch (err: unknown) {
		logger.error('Failed to send order placed notifications:', (err as Error | undefined)?.message);
	}
};

/**
 * Counts total completed orders for a user to determine first-order discount eligibility.
 */
const getFirstOrderCountByUserId = async (userId: string) => {
	const orderCount = await Checkout.countDocuments({ userId }).exec();
	return orderCount;
};

/**
 * Resilient order finder supporting multiple identifier formats:
 * - 24-character hex MongoDB ObjectId.
 * - Short 4-to-24 character suffix hash.
 * - Custom human-readable `id` string (e.g. `1a2b3c` or `#1a2b3c`).
 * - Gateway order ID or transaction ID.
 * - GST Tax Invoice number.
 * - Shiprocket numeric shipment order ID.
 */
export const findOrderDocument = async (orderId: string) => {
	if (!orderId) return null;
	const cleanId = String(orderId).trim().replace(/^#/, '');
	if (!cleanId) return null;

	let order: CheckoutDocument | null = null;

	if (cleanId.match(/^[0-9a-fA-F]{24}$/)) {
		order = await Checkout.findById(cleanId);
		if (order) return order;
	}

	if (/^[0-9a-fA-F]{4,24}$/.test(cleanId)) {
		const matches = await Checkout.find({
			$expr: {
				$regexMatch: {
					input: { $toString: '$_id' },
					regex: `${cleanId}$`,
					options: 'i',
				},
			},
		}).sort({ createdAt: -1 });

		if (matches.length > 0) {
			return matches[0];
		}
	}

	const orClauses: Array<Record<string, unknown>> = [
		{ id: cleanId },
		{ id: `#${cleanId}` },
		{ gatewayOrderId: cleanId },
		{ transactionId: cleanId },
		{ 'paymentDetails.orderId': cleanId },
		{ 'paymentDetails.paymentId': cleanId },
		{ invoiceNumber: cleanId },
	];
	if (!isNaN(Number(cleanId))) {
		orClauses.push({ shiprocketOrderId: Number(cleanId) });
	}

	order = await Checkout.findOne({ $or: orClauses });
	return order;
};

/**
 * Retrieves an order by ID and enriches it with customer contact/tax details (GSTIN, PAN)
 * and live Shiprocket courier tracking snapshots.
 */
const getOrderById = async (orderId: string) => {
	const order = await findOrderDocument(orderId);

	if (!order) {
		throw new Error("Order not found");
	}

	const refundedCount = Array.isArray(order.items) ? order.items.filter((it: any) => it.isRefunded).length : 0;
	const totalCount = Array.isArray(order.items) ? order.items.length : 0;
	const isPartial =
		order.adminPaymentStatus === 'partially_refunded' ||
		order.refundDetails?.isPartial === true ||
		(totalCount > 1 && refundedCount > 0 && refundedCount < totalCount) ||
		(totalCount > 1 &&
			Array.isArray(order.refundDetails?.items) &&
			order.refundDetails.items.length > 0 &&
			order.refundDetails.items.length < totalCount);

	if (isPartial && order.status === 'Canceled') {
		order.status = 'Partially Fulfilled';
		order.adminPaymentStatus = 'partially_refunded';
		Checkout.updateOne({ _id: order._id }, { $set: { status: 'Partially Fulfilled', adminPaymentStatus: 'partially_refunded' } }).catch(() => {});
	}

	try {
		const user = await User.findById(order.userId).select('email name phone gstin companyName pan');
		const orderObj = order.toJSON() as unknown as OrderWithCustomerInfo;

		if (user) {
			orderObj.userEmail = user.email;
			orderObj.userName = user.name;
			orderObj.userPhone = user.phone;
			if (!orderObj.shippingDetails) {
				orderObj.shippingDetails = {} as OrderWithCustomerInfo['shippingDetails'];
			}
			if (!orderObj.shippingDetails.gstin && user.gstin) {
				orderObj.shippingDetails.gstin = user.gstin;
			}
			if (!orderObj.shippingDetails.companyName && user.companyName) {
				orderObj.shippingDetails.companyName = user.companyName;
			}
			if (!orderObj.shippingDetails.pan && user.pan) {
				orderObj.shippingDetails.pan = user.pan;
			}
			if (user.gstin) {
				orderObj.userGstin = user.gstin;
			}
		}

		if (order.shiprocketOrderId) {
			try {
				const trackingData = await trackByOrderId(order.shiprocketOrderId);
				orderObj.trackingData = trackingData;
			} catch  {
				// Tracking failed, continue without it
			}
		}

		const gross = Number(orderObj.grandTotal || orderObj.totalPrice || orderObj.totalAmount || 0);
		const isFull = orderObj.adminPaymentStatus === 'refunded' || (!isPartial && (Number(orderObj.refundDetails?.amount || 0) >= gross - 0.01 || (totalCount > 0 && refundedCount === totalCount)));
		let refundAmt = Number(orderObj.refundDetails?.amount || 0);
		if (refundAmt === 0 && Array.isArray(orderObj.items)) {
			refundAmt = orderObj.items.filter((it: any) => it.isRefunded).reduce((sum: number, it: any) => sum + (it.refundAmount || 0), 0);
		}
		if (isFull && (refundAmt === 0 || refundAmt < gross - 5)) {
			refundAmt = gross;
		}
		orderObj.refundAmount = refundAmt;
		orderObj.netFinalAmount = isFull ? 0 : Math.max(0, gross - refundAmt);

		return orderObj;
	} catch (error) {
		logger.error('Error populating user info for order:', orderId, error);
		return (order.toJSON ? order.toJSON() : order) as unknown as OrderWithCustomerInfo;
	}
};

/**
 * Retrieves all orders placed by a specific user ID, sorted newest first.
 */
const getOrdersByUserId = async (userId: string) => {
	return await Checkout.find({ userId })
		.sort({ createdAt: -1 })
		.exec();
};

/**
 * Queries orders with role-based filtering and pagination:
 * - User filter: Matches orders belonging to a specific customer email.
 * - Seller filter: Matches orders containing products sold by the seller's email.
 * - Status filter: Filters by order lifecycle state.
 */
const getAllOrders = async (query: { userEmail?: string; sellerEmail?: string } = {}): Promise<Record<string, unknown>[]> => {

	const matchConditions: Record<string, unknown> = {};

	if (query.userEmail) {

		const user = await User.findOne({ email: query.userEmail });
		if (user) {
			matchConditions.userId = user._id;
		} else {

			return [];
		}
	}

	if (query.sellerEmail) {
		matchConditions['items.sellerEmail'] = query.sellerEmail;
	}

	const orders = await Checkout.aggregate([

		...(Object.keys(matchConditions).length > 0 ? [{ $match: matchConditions }] : []),
		{
			$lookup: {
				from: 'users', // Collection name for User model (usually pluralized)
				localField: 'userId',
				foreignField: '_id',
				as: 'userDetails'
			}
		},
		{
			$unwind: {
				path: '$userDetails',
				preserveNullAndEmptyArrays: true
			}
		},
		{
			$addFields: {
				userEmail: '$userDetails.email',
				userName: '$userDetails.name',
				userPhone: '$userDetails.phone',
				userGstin: '$userDetails.gstin',
				'shippingDetails.gstin': {
					$ifNull: ['$shippingDetails.gstin', '$userDetails.gstin']
				},
				'shippingDetails.companyName': {
					$ifNull: ['$shippingDetails.companyName', '$userDetails.companyName']
				}
			}
		},
		{
			$project: {
				userDetails: 0 
			}
		},
		{
			$sort: { createdAt: -1 }
		}
	]);

	(orders || []).forEach((o: any) => {
		const refundedCount = Array.isArray(o.items) ? o.items.filter((it: any) => it.isRefunded).length : 0;
		const totalCount = Array.isArray(o.items) ? o.items.length : 0;
		const isPartial =
			o.adminPaymentStatus === 'partially_refunded' ||
			o.refundDetails?.isPartial === true ||
			(totalCount > 1 && refundedCount > 0 && refundedCount < totalCount) ||
			(totalCount > 1 &&
				Array.isArray(o.refundDetails?.items) &&
				o.refundDetails.items.length > 0 &&
				o.refundDetails.items.length < totalCount);
		if (isPartial && o.status === 'Canceled') {
			o.status = 'Partially Fulfilled';
			if (o.adminPaymentStatus === 'refunded') {
				o.adminPaymentStatus = 'partially_refunded';
			}
			Checkout.updateOne({ _id: o._id }, { $set: { status: 'Partially Fulfilled', adminPaymentStatus: 'partially_refunded' } }).catch(() => {});
		}

		const gross = Number(o.grandTotal || o.totalPrice || o.totalAmount || 0);
		const isFull = o.adminPaymentStatus === 'refunded' || (!isPartial && (Number(o.refundDetails?.amount || 0) >= gross - 0.01 || (totalCount > 0 && refundedCount === totalCount)));
		let refundAmt = Number(o.refundDetails?.amount || 0);
		if (refundAmt === 0 && Array.isArray(o.items)) {
			refundAmt = o.items.filter((it: any) => it.isRefunded).reduce((sum: number, it: any) => sum + (it.refundAmount || 0), 0);
		}
		if (isFull && (refundAmt === 0 || refundAmt < gross - 5)) {
			refundAmt = gross;
		}
		o.refundAmount = refundAmt;
		o.netFinalAmount = isFull ? 0 : Math.max(0, gross - refundAmt);
	});

	return orders || [];
};

const SHIPPED_OR_DELIVERED_EMAIL_STATUSES = ['Processing', 'Shipped', 'Delivered', 'Partially Fulfilled', 'Partially Delivered'];

/** Order document with the customer details / tracking data attached by `getOrderById`. */
type OrderWithCustomerInfo = Omit<TCheckoutModel, keyof Document> & {
	id?: string;
	/** Kept for callers that read `_id`; the toJSON transform normally exposes `id` instead. */
	_id: { toString(): string };
	userEmail?: string;
	userName?: string;
	userPhone?: string;
	userGstin?: string;
	trackingData?: unknown;
	refundAmount?: number;
	netFinalAmount?: number;
};

/** Order fields read by the status-notification helpers (satisfied by both documents and lean objects). */
type OrderSnapshot = Pick<
	TCheckoutModel,
	'status' | 'userId' | 'shippingDetails' | 'items' | 'totalAmount' | 'shippingCost' | 'discountApplied' | 'grandTotal' | 'manualShippingDetails' | 'awbNumber' | 'shiprocketOrderId' | 'shiprocketTrackingSnapshot'
> & { _id: { toString(): string } };

/**
 * Sends order status update emails to customer and alerts involved sellers
 * when an order transitions to Shipped or Delivered.
 */
const sendShippedOrDeliveredEmail = (order: OrderSnapshot) => {
	if (!SHIPPED_OR_DELIVERED_EMAIL_STATUSES.includes(order.status)) return;
	sendOrderStatusConfirmationEmail({
		to: order.shippingDetails.email,
		name: order.shippingDetails.fullName,
		phone: order.shippingDetails.phone,
		orderId: `MIREXA-${order._id.toString().slice(-6)}`,
		address: order.shippingDetails.address,
		status: order.status,
		deliveryNote: order.shippingDetails.deliveryNote,
		country: order.shippingDetails.country,
		district: order.shippingDetails.district,
		city: order.shippingDetails.city,
		items: order.items.map((item) => ({
			productId: item.productId,
			quantity: item.quantity,
			sellerEmail: item.sellerEmail,
			price: item.price,
			name: item.name || 'N/A',
			color: item.color || 'N/A',
			size: item.size || 'N/A',
			productImage: item.productImage || [],
		})),
		totalAmount: order.totalAmount,
		shippingCost: order.shippingCost,
		discountApplied: order.discountApplied ?? 0,
		totalPrice: order.totalAmount,
	}).catch((err) => logger.error('Order status email failed:', err?.message));

	const sellerEmails: string[] = Array.from(new Set(order.items.map((item) => item.sellerEmail).filter(Boolean)));
	for (const sellerEmail of sellerEmails) {
		NotificationDispatcher.notifyEmail({
			event: `order.${order.status.toLowerCase()}-seller-alert`,
			to: sellerEmail,
			subject: `Order ${order.status}: MIREXA-${order._id.toString().slice(-6)}`,
			html: emailShell(
				`
					<p style="margin:0 0 16px;">An order containing your product(s) is now marked as ${order.status.toLowerCase()}.</p>
					${statusPill(order.status, order.status === 'Delivered' ? 'success' : 'brand')}
					<p style="margin:18px 0 0;font-size:13px;color:#7A7168;">Order ID: MIREXA-${order._id.toString().slice(-6)}</p>
				`,
				{ eyebrow: 'Order Update', title: `Order ${order.status.toLowerCase()}` }
			),
		}).catch((err) => logger.error('Order status seller email failed:', err?.message));
	}
};

/**
 * Creates in-app user notifications and dispatches WhatsApp tracking updates
 * whenever an order status changes.
 */
const sendOrderStatusNotifications = async (updatedOrder: OrderSnapshot, status: string, id: string) => {

	try {
		const user = await User.findById(updatedOrder.userId);
		if (user) {
			const statusMessages: Record<string, string> = {
				'Processing': 'Your order is being processed',
				'Shipped': 'Your order has been shipped and is on its way!',
				'Picked Up': 'Your order has been picked up by the courier!',
				'Delivered': 'Your order has been delivered successfully!',
				'Partially Fulfilled': 'Part of your order was delivered - the rest was canceled. Check your order for details.',
				'Partially Delivered': 'Part of your order has been delivered - the rest is still on its way.',
			};

			await NotificationService.createNotification({
				user: updatedOrder.userId,
				type: 'order_update',
				message: statusMessages[status] || `Your order status has been updated to ${status}`,
				link: '/order-history'
			});
		}
	} catch (error) {
		logger.error('Failed to create order status notification:', error);
	}

	try {
		const shortOrderId = updatedOrder._id.toString().slice(-6);
		const items = updatedOrder.items || [];
		const firstItem = items[0];
		const productName = items.length > 1
			? `${firstItem?.name || 'Product'} (+${items.length - 1} more)`
			: (firstItem?.name || 'Product');
		const eddFromTracking = updatedOrder.shiprocketTrackingSnapshot?.data?.tracking_data?.shipment_track?.[0]?.edd;

		NotificationDispatcher.dispatch({
			event: `order.${status.toLowerCase()}-whatsapp`,
			channel: 'whatsapp',
			recipientContact: updatedOrder.shippingDetails.phone,
			templateId: 'order_update',
			variables: {
				customerName: updatedOrder.shippingDetails.fullName || 'Customer',
				orderId: shortOrderId,
				status: updatedOrder.status,
				productName,
				amount: (updatedOrder.grandTotal ?? updatedOrder.totalAmount ?? 0).toFixed(2),
				expectedDelivery: eddFromTracking || '3-5 business days',
				orderMongoId: String(updatedOrder._id),
				trackingId: updatedOrder.manualShippingDetails?.awbNumber || updatedOrder.awbNumber || String(updatedOrder._id),
				imageUrl: firstItem?.productImage?.[0] || '',
			},
		}).catch((err) => logger.error('Order status WhatsApp failed:', err?.message));
	} catch (error) {
		logger.error('Failed to send order_update WhatsApp notification:', error);
	}

	if (status === "Shipped" && updatedOrder.shiprocketOrderId) {
		try {
			const fullOrder = await Checkout.findById(id);
			if (fullOrder && fullOrder.shiprocketOrderId) {
				const trackingData = await trackByOrderId(fullOrder.shiprocketOrderId);
				fullOrder.set('shiprocketTrackingSnapshot', {
					data: trackingData,
					fetchedAt: new Date(),
				});
				await fullOrder.save();
			}
		} catch  {
			// Tracking refresh is best-effort - status update itself already succeeded
		}
	}
};

const STATUS_TIMESTAMP_FIELD: Record<string, 'shippedAt' | 'pickedUpAt' | 'deliveredAt'> = {
	'Shipped': 'shippedAt',
	'Picked Up': 'pickedUpAt',
	'Delivered': 'deliveredAt',
};

/**
 * Updates order status in MongoDB, records milestone timestamps (e.g. `shippedAt`, `deliveredAt`),
 * and triggers customer email and WhatsApp notifications.
 */
const updateOrderStatusInDb = async (id: string, status: string, extraFields?: Record<string, unknown>) => {
	const order = await findOrderDocument(id);
	if (!order) {
		throw new Error('Order not found');
	}
	const orderDocId = order._id;
	const previous = await Checkout.findById(orderDocId).select('status').lean();
	const isRealTransition = previous?.status !== status;

	const updateFields: Record<string, unknown> = { status, ...(extraFields || {}) };
	const timestampField = STATUS_TIMESTAMP_FIELD[status];
	if (timestampField) {
		const existing = await Checkout.findById(orderDocId).select(timestampField).lean();
		if (existing && !existing[timestampField]) {
			updateFields[timestampField] = new Date();
		}
	}

	if (status === 'Shipped' || status === 'Picked Up' || status === 'Delivered') {
		const existingOrder = await Checkout.findById(orderDocId).select('dispatchDate shippedAt invoiceNumber invoiceDate orderDate createdAt').lean();
		const effectiveOrderDate = existingOrder?.orderDate || existingOrder?.createdAt || new Date();
		if (!existingOrder?.dispatchDate) {
			updateFields.dispatchDate = effectiveOrderDate;
		}
		if (!existingOrder?.invoiceDate) {
			updateFields.invoiceDate = effectiveOrderDate;
		}
		if (!existingOrder?.invoiceNumber) {
			const { getNextInvoiceSequence } = await import('../tax/invoiceSequence.model');
			const seqResult = await getNextInvoiceSequence('OCPL/ONLINE', effectiveOrderDate);
			updateFields.invoiceNumber = seqResult.invoiceNumber;
		}
	}

	if (status === 'Canceled') {
		const orderDocIdStr = String(orderDocId);
		try {
			const existing = await Checkout.findById(orderDocId).select('invoiceNumber').lean();
			const { Invoice } = require('../tax/tax.model');
			await Invoice.deleteMany({
				$or: [{ orderId: orderDocIdStr }, ...(existing?.invoiceNumber ? [{ invoiceNumber: existing.invoiceNumber }] : [])]
			});
			if (existing?.invoiceNumber) {
				const safeFilename = existing.invoiceNumber.replace(/[/\\:]/g, '_');
				await deleteS3ObjectByKey(`invoices/${safeFilename}.pdf`);
			}
		} catch (cleanErr) {
			logger.warn('Error cleaning invoice on cancel status update:', cleanErr);
		}
	}

	const updateQuery: UpdateQuery<TCheckoutModel> = { $set: updateFields };
	if (status === 'Canceled') {
		updateQuery.$unset = { invoiceNumber: 1 };
	}

	const updatedOrder = await Checkout.findByIdAndUpdate(orderDocId, updateQuery, { new: true, runValidators: true }).lean().exec();

	if (!updatedOrder) {
		throw new Error('Order not found');
	}

	if (isRealTransition) {

		sendShippedOrDeliveredEmail(updatedOrder);

		await sendOrderStatusNotifications(updatedOrder, status, String(orderDocId));
	}

	return updatedOrder;
};

/**
 * Marks an order payment status as 'paidToSeller' in the admin payout ledger.
 */
const updateAdminPaymentStatus = async (id: string) => {
	const order = await findOrderDocument(id);
	if (!order) {
		throw new Error("Order not found or could not update payment status");
	}

	const updated = await Checkout.findByIdAndUpdate(
		order._id,
		{ adminPaymentStatus: "paidToSeller" },
		{ new: true }
	).exec();

	if (!updated) {
		throw new Error("Order not found or could not update payment status");
	}

	return updated;
};

/**
 * Permanently removes an order document from MongoDB.
 */
const deleteOrderById = async (orderId: string) => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error("Order not found or already deleted");
	}
	await Checkout.findByIdAndDelete(order._id);
	return order;
};

/**
 * Helper to check whether an order status string represents a canceled order.
 */
export const isOrderCanceled = (status?: string): boolean => {
	if (!status) return false;
	const s = status.trim().toLowerCase();
	return s === 'canceled' || s === 'cancelled';
};

/**
 * Ensures valid GST tax invoice metadata exists on the order:
 * - Generates unique sequential invoice number (e.g. OCPL/ONLINE/24-25/0001).
 * - Records invoiceDate and dispatchDate if not already set.
 * - Skips canceled orders to comply with Indian tax rules (canceled orders cannot have active tax invoices).
 */
export const ensureOrderInvoiceDetails = async <T extends CheckoutDocument | null>(order: T): Promise<T> => {
	if (!order) return order;
	if (isOrderCanceled(order.status)) {
		return order;
	}
	let needsSave = false;
	const updates: { invoiceDate?: Date; dispatchDate?: Date; invoiceNumber?: string } = {};

	const effectiveOrderDate = order.orderDate || order.createdAt || new Date();

	if (!order.invoiceDate) {
		updates.invoiceDate = effectiveOrderDate;
		needsSave = true;
	}

	if (!order.dispatchDate) {
		updates.dispatchDate = effectiveOrderDate;
		needsSave = true;
	}

	if (!order.invoiceNumber) {
		const { getNextInvoiceSequence } = await import('../tax/invoiceSequence.model');
		const seqDate = updates.invoiceDate || order.invoiceDate || effectiveOrderDate;
		const seqResult = await getNextInvoiceSequence('OCPL/ONLINE', new Date(seqDate));
		updates.invoiceNumber = seqResult.invoiceNumber;
		needsSave = true;
	}

	if (needsSave && order._id) {
		const updated = await Checkout.findByIdAndUpdate(order._id, updates, { new: true }).lean().exec();
		if (updated) {
			Object.assign(order, updated);
		} else {
			Object.assign(order, updates);
		}
	}
	return order;
};

/**
 * Retrieves order data populated with GST tax invoice metadata.
 * Throws an error if the order is canceled.
 */
const getInvoiceById = async (orderId: string) => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error("Order not found");
	}
	if (isOrderCanceled(order.status)) {
		throw new Error("Tax invoice cannot be generated for a canceled order");
	}
	return await ensureOrderInvoiceDetails(order);
};

/**
 * Recalculates GST tax amounts for an existing order.
 * Recomputes CGST, SGST, and IGST based on current buyer and seller locations,
 * accounting for proportional coupon discounts and updating the grand total.
 */
const recalculateOrderGST = async (orderId: string) => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error("Order not found");
	}

	const buyerLocation = order.shippingDetails?.district || order.shippingDetails?.city || order.shippingDetails?.state || 'UP';

	let sellerLocation = 'UP';
	try {
		const firstProduct = await Product.findById(order.items[0].productId);
		if (firstProduct?.sellerEmail) {
			const seller = await Seller.findOne({ userEmail: firstProduct.sellerEmail });
			sellerLocation = seller?.brand?.address?.state || buyerLocation;
		}
	} catch  {

		sellerLocation = buyerLocation;
	}

	const rawItemSum = order.items.reduce(
		(sum: number, item) => sum + (item.finalPrice ?? item.price) * item.quantity,
		0
	);
	const discountRatio = 1;

	const gstCalculation = await calculateEnhancedGSTForCheckout(
		order.items,
		buyerLocation,
		sellerLocation,
		discountRatio
	);

	const totalCharges = (order.shippingCost || 0) + (order.shiprocketCharges || 0) + (order.deliveryCharges || 0);

	let deliveryGSTAmount = 0;
	let deliveryCGST = 0;
	let deliverySGST = 0;
	let deliveryIGST = 0;

	if (totalCharges > 0) {
		const deliveryGSTCalc = await calculateDeliveryGST(
			totalCharges,
			buyerLocation,
			sellerLocation
		);
		deliveryGSTAmount = deliveryGSTCalc.totalTax;
		deliveryCGST = deliveryGSTCalc.cgst;
		deliverySGST = deliveryGSTCalc.sgst;
		deliveryIGST = deliveryGSTCalc.igst;
		order.deliveryGST = deliveryGSTAmount;
	}

	order.taxType = gstCalculation.summary.taxType;
	order.cgst = Number(((gstCalculation.summary.totalCGST || 0) + deliveryCGST).toFixed(2));
	order.sgst = Number(((gstCalculation.summary.totalSGST || 0) + deliverySGST).toFixed(2));
	order.igst = Number(((gstCalculation.summary.totalIGST || 0) + deliveryIGST).toFixed(2));
	order.taxAmount = Number(((gstCalculation.summary.totalTax || 0) + deliveryGSTAmount).toFixed(2));

	order.grandTotal = roundOff(order.totalAmount + totalCharges + order.taxAmount);

	await order.save();
	return order;
};

/**
 * Locates the S3 object key of an existing generated PDF invoice.
 * Checks the Invoice collection first, then falls back to convention-based keys under `invoices/`.
 * Any legacy record whose `pdfPath` is a pre-migration local filesystem path (rather than an
 * S3 key) simply won't be found by `s3ObjectExists` and falls through to regeneration.
 */
const getInvoicePDFPath = async (orderId: string) => {
	const { Invoice } = require('../tax/tax.model');
	const invoice = await Invoice.findOne({ orderId });

	if (invoice?.pdfPath && await s3ObjectExists(invoice.pdfPath)) {
		return invoice.pdfPath;
	}

	if (invoice?.invoiceNumber) {
		const safeFilename = invoice.invoiceNumber.replace(/[/\\:]/g, '_');
		const key = `invoices/${safeFilename}.pdf`;
		if (await s3ObjectExists(key)) {
			return key;
		}
	}

	const order = await findOrderDocument(orderId);
	if (order?.invoiceNumber) {
		const safeFilename = order.invoiceNumber.replace(/[/\\:]/g, '_');
		const key = `invoices/${safeFilename}.pdf`;
		if (await s3ObjectExists(key)) {
			return key;
		}
	}

	const invoiceNumber = `INV-${orderId.slice(-12)}`;
	const fallbackKey = `invoices/${invoiceNumber}.pdf`;
	if (await s3ObjectExists(fallbackKey)) {
		return fallbackKey;
	}

	return null;
};

/** Order document plus legacy top-level fields the invoice builder falls back to. */
type InvoiceSourceOrder = CheckoutDocument & { companyName?: string; pan?: string };

/** Order line item plus optional legacy price fields the invoice builder falls back to. */
type InvoiceSourceItem = CheckoutDocument['items'][number] & { originalPrice?: number; discount?: number };

/**
 * Constructs a comprehensive, GST-compliant invoice data structure from an order.
 * Populates company legal details, seller address, buyer address, line items with HSN/GST,
 * and tax breakups (CGST, SGST, IGST) for PDF rendering.
 */
const buildInvoiceOrderDataFromCheckout = async (
	order: InvoiceSourceOrder,
	forceDefaultOrigin: boolean = false
): Promise<InvoiceOrderData> => {
	const orderId = String(order._id);
	const productIds = [...new Set(order.items.map((item) => item.productId))];
	const products = await Product.find({ _id: { $in: productIds } }).lean();
	const productMap = new Map(products.map((p) => [p._id.toString(), p]));

	const buyerLocation =
		order.shippingDetails?.state ||
		order.shippingDetails?.district ||
		order.shippingDetails?.city ||
		'UP';

	const sellerStateCache = new Map<string, string>();
	const resolveItemSellerState = async (item: { sellerEmail?: string; productId?: string }): Promise<string> => {
		const email: string | undefined =
			item.sellerEmail ||
			productMap.get(item.productId?.toString() as string)?.sellerEmail;
		if (!email) return 'UP';
		if (sellerStateCache.has(email)) return sellerStateCache.get(email)!;
		try {
			const seller = await Seller.findOne({ userEmail: email });
			const state = seller?.brand?.address?.state || 'UP';
			sellerStateCache.set(email, state);
			return state;
		} catch {
			sellerStateCache.set(email, 'UP');
			return 'UP';
		}
	};

	const enrichedItems = await Promise.all(
		order.items.map(async (item) => {
			const email =
				item.sellerEmail ||
				productMap.get(item.productId?.toString())?.sellerEmail;
			return { ...item, sellerEmail: email };
		})
	);

	const sellerLocation = await resolveItemSellerState(order.items[0] || {});

	const rawItemSum = enrichedItems.reduce(
		(sum: number, item) => sum + (item.finalPrice ?? item.price) * item.quantity,
		0
	);
	const discountRatio = 1;

	const gstCalculation = await calculateEnhancedGSTForCheckout(
		enrichedItems,
		buyerLocation,
		sellerLocation,
		discountRatio
	);

	const actualSeller = forceDefaultOrigin ? null : await resolveSingleSellerShipFrom(enrichedItems);

	let buyerPincode =
		order.shippingDetails?.pincode ||
		order.shippingDetails?.postalCode ||
		order.shippingDetails?.zipCode ||
		'';
	if (!buyerPincode && order.shippingDetails?.address) {
		const pinMatch = order.shippingDetails.address.match(/\b\d{6}\b/);
		if (pinMatch) buyerPincode = pinMatch[0];
	}

	const effectiveOrderDate = order.orderDate || order.createdAt || new Date();
	const effectiveInvoiceDate = order.invoiceDate || effectiveOrderDate;
	const effectiveDispatchDate = order.dispatchDate || effectiveOrderDate;

	return {
		orderId,
		invoiceNumber: order.invoiceNumber,
		invoiceDate: effectiveInvoiceDate,
		dispatchDate: effectiveDispatchDate,
		orderDate: effectiveOrderDate,
		sellerId: order.items[0]?.sellerEmail || 'unknown',
		actualSeller,
		buyerId: order.userId,
		buyerName: order.shippingDetails?.fullName || '',
		buyerAddress: order.shippingDetails?.address || '',
		buyerCity: order.shippingDetails?.city || '',
		buyerPhone: order.shippingDetails?.phone || '',
		buyerState: order.shippingDetails?.district || order.shippingDetails?.state || buyerLocation,
		buyerPincode: buyerPincode,
		buyerGstin: order.shippingDetails?.gstin || order.gstin || order.buyerGstin || order.userGstin || '',
		buyerCompanyName: order.shippingDetails?.companyName || order.companyName || '',
		buyerPan: order.shippingDetails?.pan || order.pan || '',
		paymentMethod: order.paymentMethod || 'cod',
		adminPaymentStatus: order.adminPaymentStatus,
		transactionId: order.transactionId,
		sellerState: sellerLocation,
		taxType: order.taxType || gstCalculation.summary.taxType,
		originalAmount: order.originalAmount || (order.totalAmount + (order.discount || order.discountApplied || 0)),
		discount: order.discount || order.discountApplied || 0,
		totalDiscount: order.discount || order.discountApplied || 0,
		totalMrp: order.originalAmount || (order.totalAmount + (order.discount || order.discountApplied || 0)),
		gstRate: order.gstRate,
		shippingCharges: order.shippingCost || 0,
		deliveryCharges: order.deliveryCharges || 0,
		deliveryGstRate: 18,
		deliveryHsn: '996519',
		defaultHsn: '8518',
		frontendUrl: process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
		websiteUrl: 'www.Optima Connect.com',
		shippingDetails: order.shippingDetails,
		awbNumber:
			order.manualShippingDetails?.awbNumber ||
			order.manualShippingDetails?.trackingNumber ||
			order.awbNumber ||
			order.awb ||
			`IG-${orderId.slice(-6).toUpperCase()}`,
		courierName:
			order.manualShippingDetails?.courierName ||
			order.courierName ||
			'Self Delivery / Standard',
		manualShippingDetails: order.manualShippingDetails,
		items: order.items.map((item: InvoiceSourceItem, index: number) => {
			const gstItem = gstCalculation.items[index];
			const product = productMap.get(item.productId?.toString());
			const itemPrice = item.price;
			const itemOriginalPrice = item.originalPrice || product?.price || itemPrice;
			const itemDiscount = item.discount || Math.max(0, (itemOriginalPrice - itemPrice) * item.quantity);

			return {
				productId: item.productId,
				name: item.name || product?.name || 'Product',
				sku: product?.sku || (item as any).sku || '',
				brand: product?.brand || (item as any).brand || '',
				color: item.color || '',
				size: item.size || '',
				quantity: item.quantity,
				price: itemPrice,
				originalPrice: itemOriginalPrice,
				discount: itemDiscount,
				sellerEmail: item.sellerEmail,
				sellerName: item.sellerName,
				gstRate: gstItem?.gstRate ?? product?.gstRate ?? item.gstRate ?? 18,
				hsnCode: gstItem?.hsnCode ?? product?.hsnCode ?? item.hsnCode ?? '8518',
				taxAmount: gstItem?.totalTax || 0,
				cgst: gstItem?.cgst || 0,
				sgst: gstItem?.sgst || 0,
				igst: gstItem?.igst || 0,
				taxableValue: gstItem?.taxableValue || itemPrice * item.quantity,
				total: gstItem?.totalAmount || itemPrice * item.quantity,
			};
		}),
		subtotal: order.totalAmount ?? gstCalculation.summary.subtotal,
		totalTax: order.taxAmount ?? gstCalculation.summary.totalTax,
		grandTotal: order.grandTotal,
		taxRegion: order.taxRegion || 'IN',
		cgst: order.cgst ?? gstCalculation.summary.totalCGST,
		sgst: order.sgst ?? gstCalculation.summary.totalSGST,
		igst: order.igst ?? gstCalculation.summary.totalIGST,
		deliveryTaxAmount: order.deliveryGST || 0,
	};
};

/**
 * Generates and returns the S3 object key of a PDF tax invoice.
 *
 * Invalidation logic:
 * - Returns existing PDF if cached and template version matches.
 * - Re-generates and invalidates old PDF if template version changed or order financials were modified.
 * - Refuses generation for canceled orders.
 */
const ensureInvoicePDF = async (orderId: string): Promise<string | null> => {

	const { Invoice } = require('../tax/tax.model');
	const { getInvoiceTemplateVersion } = require('../tax/invoiceCompany.constants');
	const currentTemplateVersion = getInvoiceTemplateVersion();

	let order = await findOrderDocument(orderId);
	if (!order || isOrderCanceled(order.status)) {
		return null;
	}

	order = await ensureOrderInvoiceDetails(order);
	const resolvedOrderId = String(order._id);
	const invoiceNumber = order.invoiceNumber;
	const safeFilename = invoiceNumber ? invoiceNumber.replace(/[/\\:]/g, '_') : `INV-${resolvedOrderId.slice(-12)}`;
	const expectedKey = `invoices/${safeFilename}.pdf`;

	const existingInvoice = await Invoice.findOne({ orderId: resolvedOrderId });
	const existingKey = await getInvoicePDFPath(resolvedOrderId);
	const isCurrentTemplate =
		existingInvoice?.templateVersion === currentTemplateVersion &&
		!!existingKey;

	const isFinanciallyStale = !!existingInvoice && (
		Math.abs((existingInvoice.grandTotal || 0) - (order.grandTotal || 0)) > 0.01 ||
		Math.abs((existingInvoice.totalTax || 0) - (order.taxAmount || 0)) > 0.01
	);

	if (isCurrentTemplate && !isFinanciallyStale) {
		return existingKey;
	}

	for (const key of new Set([existingKey, expectedKey].filter(Boolean) as string[])) {
		try {
			await deleteS3ObjectByKey(key);
		} catch {
			// ignore delete errors
		}
	}

	await Invoice.deleteOne({
		$or: [{ orderId: resolvedOrderId }, ...(invoiceNumber ? [{ invoiceNumber }] : [])],
	});

	try {
		const orderData = await buildInvoiceOrderDataFromCheckout(order);
		return await GSTServices.generateGSTInvoice(orderData);
	} catch (error) {
		logger.error('Failed to generate invoice PDF on demand:', error);
		return null;
	}
};

/**
 * Generates and returns the S3 object key of a courier shipping package label PDF.
 * Attaches courier name, AWB tracking number, and barcode. Always regenerated fresh —
 * uploading overwrites any previous label at the same key, so no pre-delete is needed.
 */
const ensureShippingLabelPDF = async (orderId: string, forceDefaultOrigin: boolean = false): Promise<string | null> => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		return null;
	}

	const resolvedOrderId = String(order._id);

	try {
		const orderData = await buildInvoiceOrderDataFromCheckout(order, forceDefaultOrigin);
		const { default: Fulfillment } = await import('../fulfillment/fulfillment.model');
		const { default: Shipment } = await import('../fulfillment/shipment.model');
		const fulfillment = await Fulfillment.findOne({ orderId: resolvedOrderId });
		let shipmentAwb = '';
		let shipmentCourier = '';
		if (fulfillment) {
			const shipment = await Shipment.findOne({ fulfillmentId: fulfillment._id });
			if (shipment?.awb) {
				shipmentAwb = shipment.awb;
				shipmentCourier = shipment.courierName || '';
			}
		}

		if (shipmentAwb) {
			orderData.awbNumber = shipmentAwb;
		}
		if (shipmentCourier) {
			orderData.courierName = shipmentCourier;
		}
		if (order.manualShippingDetails?.awbNumber) {
			orderData.awbNumber = order.manualShippingDetails.awbNumber;
		}
		if (order.manualShippingDetails?.courierName) {
			orderData.courierName = order.manualShippingDetails.courierName;
		}
		if (order.manualShippingDetails?.trackingLink) {
			orderData.trackingUrl = order.manualShippingDetails.trackingLink;
		}

		return await GSTServices.generateShippingLabel(orderData);
	} catch (error) {
		logger.error('Failed to generate shipping label PDF on demand:', error);
		return null;
	}
};

/**
 * Renders print-ready HTML tax invoice for web preview and browser printing.
 */
const getInvoiceHTML = async (orderId: string): Promise<string | null> => {
	let order = await findOrderDocument(orderId);
	if (!order || isOrderCanceled(order.status)) {
		return null;
	}

	order = await ensureOrderInvoiceDetails(order);
	const resolvedOrderId = String(order._id);
	const invoiceNumber = order.invoiceNumber || `INV-${resolvedOrderId.slice(-12)}`;

	try {
		const orderData = await buildInvoiceOrderDataFromCheckout(order);
		return await GSTServices.generateInvoiceHTML(orderData, invoiceNumber);
	} catch (error) {
		logger.error('Failed to generate invoice HTML:', error);
		return null;
	}
};

/**
 * Renders thermal/print-ready HTML shipping package label.
 */
const getShippingLabelHTML = async (orderId: string, forceDefaultOrigin: boolean = false): Promise<string | null> => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		return null;
	}

	const resolvedOrderId = String(order._id);
	const labelNumber = `LABEL-${resolvedOrderId.slice(-12)}`;

	try {
		const orderData = await buildInvoiceOrderDataFromCheckout(order, forceDefaultOrigin);
		const { default: Fulfillment } = await import('../fulfillment/fulfillment.model');
		const { default: Shipment } = await import('../fulfillment/shipment.model');
		const fulfillment = await Fulfillment.findOne({ orderId: resolvedOrderId });
		let shipmentAwb = '';
		let shipmentCourier = '';
		if (fulfillment) {
			const shipment = await Shipment.findOne({ fulfillmentId: fulfillment._id });
			if (shipment?.awb) {
				shipmentAwb = shipment.awb;
				shipmentCourier = shipment.courierName || '';
			}
		}

		if (shipmentAwb) {
			orderData.awbNumber = shipmentAwb;
		}
		if (shipmentCourier) {
			orderData.courierName = shipmentCourier;
		}
		if (order.manualShippingDetails?.awbNumber) {
			orderData.awbNumber = order.manualShippingDetails.awbNumber;
		}
		if (order.manualShippingDetails?.courierName) {
			orderData.courierName = order.manualShippingDetails.courierName;
		}
		if (order.manualShippingDetails?.trackingLink) {
			orderData.trackingUrl = order.manualShippingDetails.trackingLink;
		}

		return await GSTServices.generateShippingLabelHTML(orderData, labelNumber);
	} catch (error) {
		logger.error('Failed to generate shipping label HTML:', error);
		return null;
	}
};

/**
 * Customer order cancellation workflow.
 * 
 * Rules & side-effects:
 * 1. Checks that caller is the order owner (`order.userId === userId`).
 * 2. Cancels fulfillments through fulfillment service (blocking items already shipped or in transit).
 * 3. If fully cancelled, deletes generated tax invoice documents and unlinks files.
 * 4. Calculates refund amount (0 for COD, full/partial for online payments).
 * 5. Restores reserved inventory stock back to Product collection.
 * 6. Dispatches cancellation email and notification to customer.
 */
const cancelOrderInDb = async (orderId: string, userId: string): Promise<{ order: CheckoutDocument; message: string; fullyCancelled: boolean }> => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new AppError(httpStatus.NOT_FOUND, 'Order not found');
	}

	logger.info('Comparing IDs - Order User ID:', order.userId, 'Request User ID:', userId);
	if (order.userId.toString() !== userId.toString()) {
		throw new AppError(httpStatus.FORBIDDEN, 'You do not have access to this order');
	}

	const submissibleStatuses = ['Pending', 'Confirmed', 'Processing', 'Shipped'];
	if (!submissibleStatuses.includes(order.status)) {
		throw new AppError(httpStatus.CONFLICT, `Order cannot be canceled because it is already ${order.status}`);
	}

	const resolvedOrderId = String(order._id);
	const { fullyCancelled, results } = await cancelFulfillmentsForOrder(resolvedOrderId);
	const cancelledSellerEmails = new Set(
		results.filter((r) => r.outcome === 'cancelled' || r.outcome === 'already_cancelled').map((r) => r.sellerEmail)
	);

	if (cancelledSellerEmails.size === 0) {
		throw new Error('This order cannot be canceled - every item has already progressed past a cancellable stage');
	}

	const needsAdminAttention = results.filter(
		(r) => r.outcome === 'cancel_failed' || (r.outcome === 'cancelled' && r.reason)
	);
	if (needsAdminAttention.length > 0) {
		const { recordIntegrationAlert } = await import('../fulfillment/integrationAlert.service');
		await Promise.all(
			needsAdminAttention.map((r) =>
				recordIntegrationAlert({
					type: r.outcome === 'cancel_failed' ? 'CANCEL_FAILED' : 'OTHER',
					orderId: resolvedOrderId,
					fulfillmentId: r.fulfillmentId,
					sellerEmail: r.sellerEmail,
					emailSubject: 'Action needed: order cancellation has an unresolved fulfillment',
					message: `Canceling order ${resolvedOrderId} left fulfillment ${r.fulfillmentId} (seller ${r.sellerEmail}) needing manual follow-up: ${r.outcome}${r.reason ? ` - ${r.reason}` : ''}`,
				})
			)
		);
	}

	if (fullyCancelled) {
		order.status = 'Canceled';
		const oldInvoiceNumber = order.invoiceNumber;
		order.invoiceNumber = undefined;
		try {
			const { Invoice } = require('../tax/tax.model');
			await Invoice.deleteMany({
				$or: [{ orderId: resolvedOrderId }, ...(oldInvoiceNumber ? [{ invoiceNumber: oldInvoiceNumber }] : [])]
			});
			await Checkout.updateOne({ _id: order._id }, { $unset: { invoiceNumber: 1 } });
			if (oldInvoiceNumber) {
				const safeFilename = oldInvoiceNumber.replace(/[/\\:]/g, '_');
				await deleteS3ObjectByKey(`invoices/${safeFilename}.pdf`);
			}
		} catch (invErr) {
			logger.warn('Failed to clean up invoice for canceled order:', invErr);
		}
	}

	const { refundAmount, refundMessage } = computeCancellationRefundAmount({
		paymentMethod: order.paymentMethod,
		fullyCancelled,
		grandTotal: order.grandTotal,
		items: order.items,
		cancelledSellerEmails,
	});

	if (order.paymentMethod !== 'cod' && refundAmount > 0) {

		order.adminPaymentStatus = cancelledSellerEmails.size === 1 ? 'refund_pending_seller' : 'refund_pending';
		order.refundDetails = { amount: refundAmount, method: 'ORIGINAL_PAYMENT' };
	}

	await order.save();

	if (order.stockReserved) {
		try {
			const Product = require('../product/product.model').default;
			await Promise.all(order.items
				.filter((item) => cancelledSellerEmails.has(item.sellerEmail))
				.map((item) =>
					Product.updateOne(
						{ _id: item.productId },
						{ $inc: { stockQuantity: item.quantity } }
					)
				));
		} catch (error) {
			logger.error('Failed to restore stock for canceled order:', error);
		}
	}

	const message = fullyCancelled
		? 'Order canceled successfully'
		: 'Some items were canceled - the rest could not be';

	try {
		await NotificationService.createNotification({
			user: order.userId,
			type: 'order_update',
			message: `Your order #${order._id.toString().slice(-6)} has been ${fullyCancelled ? 'canceled successfully' : 'partially canceled'}.${refundMessage}`,
			link: '/order-history'
		});
	} catch (error) {
		logger.error('Failed to create order cancellation notification:', error);
	}

	sendOrderCancelledEmail({
		to: order.shippingDetails.email,
		name: order.shippingDetails.fullName,
		orderId: order._id.toString(),
		refundMessage,
		items: order.items
			.filter((item) => cancelledSellerEmails.has(item.sellerEmail))
			.map((item) => ({
				productId: item.productId,
				quantity: item.quantity,
				price: item.price,
				sellerEmail: item.sellerEmail,
				name: item.name || "Product",
				color: item.color || "N/A",
				size: item.size || "N/A",
			})),
	}).catch((err) => logger.error('Order cancellation email failed:', err?.message));

	return { order, message, fullyCancelled };
};

/**
 * Handles seller approval or rejection of a customer refund request.
 * If rejected, alerts platform admin for dispute review and keeps payout hold active.
 */
const sellerRespondToRefund = async (
	orderId: string,
	sellerEmail: string,
	decision: 'APPROVED' | 'REJECTED',
	message?: string
): Promise<{ order: CheckoutDocument; message: string }> => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error('Order not found');
	}

	const ownsAnItem = order.items.some((item) => item.sellerEmail === sellerEmail);
	if (!ownsAnItem) {
		throw new Error('Order not found');
	}

	if (order.adminPaymentStatus !== 'refund_pending_seller') {
		throw new Error(`This order's refund is not awaiting seller review (status: ${order.adminPaymentStatus || 'none'})`);
	}

	order.sellerRefundApproval = {
		decision,
		message,
		respondedAt: new Date(),
		respondedBy: sellerEmail,
	};
	order.adminPaymentStatus = computeSellerRefundResponseStatus(decision);
	await order.save();

	if (decision === 'REJECTED') {
		NotificationDispatcher.notifyEmail({
			event: 'system.seller-rejected-refund',
			to: appConfig.admin_email,
			subject: 'Action needed: Seller Rejected a Cancellation Refund',
			html: emailShell(
				`
					<p style="margin:0 0 16px;">The seller rejected the pending refund for a canceled order. It will not be processed until this is manually reviewed.</p>
					${kvTable([
						['Order ID', order._id.toString()],
						['Seller', sellerEmail],
						['Amount', `₹${order.refundDetails?.amount ?? 'N/A'}`],
						['Seller note', message || 'N/A'],
					])}
				`,
				{ eyebrow: 'System Alert', title: 'Seller rejected a refund' }
			),
		}).catch((err) => logger.error('Seller-rejected-refund admin alert failed:', err?.message));
	}

	return {
		order,
		message: decision === 'APPROVED'
			? 'Refund approved - forwarded to admin for processing'
			: 'Refund rejected - flagged for admin review',
	};
};

/**
 * Admin refund approval and execution workflow.
 * 
 * Logic:
 * 1. Verifies order is in `refund_pending` status and not still blocked by seller review.
 * 2. Checks gateway for any unresolved pending refunds.
 * 3. Calls PaymentService.refund to trigger automated HDFC SmartGateway refund for online payments.
 * 4. Sets status to 'refunded' and sends confirmation email to customer.
 */
const approveRefund = async (orderId: string): Promise<{ order: CheckoutDocument; message: string }> => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error('Order not found');
	}
	if (order.adminPaymentStatus === 'refund_pending_seller') {
		throw new Error('This refund is still awaiting the seller\'s review - it is not yet eligible for admin approval.');
	}
	if (order.adminPaymentStatus !== 'refund_pending' || !order.refundDetails?.amount) {
		throw new Error('This order has no pending refund to approve');
	}

	const refundAmount = order.refundDetails.amount;
	const gatewayOrderId = order.gatewayOrderId || order.transactionId;
	const isGatewayPayment = order.paymentMethod === 'hdfc' && !!gatewayOrderId;

	const uniqueRequestId = `apr_${String(order._id).slice(-16)}`;

	if (isGatewayPayment) {

		const eligibility = await PaymentService.getPendingRefunds(gatewayOrderId);
		if (eligibility.success && eligibility.pending.length > 0) {
			const stuck = eligibility.pending
				.map((r: GatewayRefundEntry) => `₹${r.amount} (requested ${new Date(r.created).toLocaleDateString()}${r.error_message ? ` - ${r.error_message}` : ''})`)
				.join(', ');
			throw new Error(
				`This order already has an unresolved refund request stuck at the gateway: ${stuck}. Resolve that (often an insufficient merchant settlement balance) before requesting another refund - a new request will be rejected while this is still pending.`
			);
		}
	}

	const refundResult = isGatewayPayment
		? await PaymentService.refund({
				order_id: gatewayOrderId,
				amount: refundAmount,
				unique_request_id: uniqueRequestId,
			})
		: undefined;

	if (isGatewayPayment && !refundResult?.success) {

		throw new Error(`Gateway refund failed: ${refundResult?.error || 'unknown error'}`);
	}

	const outcome = computeRefundApprovalOutcome({
		requestedAmount: refundAmount,
		uniqueRequestId,
		isGatewayPayment,
		refundResult,
	});

	order.adminPaymentStatus = outcome.adminPaymentStatus;
	if (outcome.refundDetails) order.refundDetails = outcome.refundDetails;
	await order.save();

	try {
		await NotificationService.createNotification({
			user: order.userId,
			type: 'refund_processed',
			message: `Refund of ₹${refundAmount} has been processed to your original payment method`,
			link: '/order-history',
		});
	} catch (error) {
		logger.error('Failed to create refund-processed notification:', error);
	}

	NotificationDispatcher.notifyEmail({
		event: 'order.refund-processed',
		to: order.shippingDetails.email,
		subject: `Refund Processed: Order ${order._id.toString()}`,
		html: emailShell(
			`
				<p style="margin:0 0 16px;">Hi ${order.shippingDetails.fullName}, your refund for the canceled order has been processed.</p>
				${statusPill('Refunded', 'success')}
				${kvTable([
					['Order ID', order._id.toString()],
					['Amount', `₹${refundAmount.toFixed(2)}`],
					['Method', order.refundDetails?.method || 'N/A'],
					['Transaction ID', order.refundDetails?.transactionId || 'N/A'],
				])}
				<p style="margin:16px 0 0;font-size:13px;color:#7A7168;">It should reflect in your original payment method within 5-7 business days.</p>
			`,
			{ eyebrow: 'Order Update', title: 'Your refund has been processed' }
		),
	}).catch((err) => logger.error('Refund-processed email failed:', err?.message));

	return { order, message: 'Refund approved and processed' };
};

/**
 * Records a manual NEFT / Bank Transfer refund directly in MongoDB without invoking payment gateway APIs.
 * 
 * Rules & side-effects:
 * 1. Validates that the order exists.
 * 2. Does NOT invoke payment gateway APIs (bypasses external payment gateways).
 * 3. Updates `adminPaymentStatus` to 'refunded'.
 * 4. Records `refundDetails`: { amount, method: 'MANUAL', processedAt: now, transactionId }.
 * 5. Optionally transitions order status to 'Canceled' and restores reserved inventory stock.
 * 6. Appends audit remarks and notifies customer via email & in-app notification.
 */
export interface RecordManualRefundPayload {
	amount?: number;
	transactionId?: string;
	remarks?: string;
	updateStatusToCanceled?: boolean;
	refundedProductIds?: string[];
	refundedItems?: {
		productId?: string;
		name?: string;
		quantity?: number;
		price?: number;
		taxAmount?: number;
		gstRate?: number;
		totalWithTax?: number;
		refundAmount?: number;
	}[];
}

const recordManualRefund = async (
	orderId: string,
	payload: RecordManualRefundPayload = {}
): Promise<{ order: CheckoutDocument; message: string }> => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error('Order not found');
	}

	const refundAmount =
		typeof payload.amount === 'number' && payload.amount > 0
			? roundOff(payload.amount)
			: roundOff(order.refundDetails?.amount || order.grandTotal || order.totalPrice || order.totalAmount || 0);

	const txnId = payload.transactionId && payload.transactionId.trim()
		? payload.transactionId.trim()
		: `NEFT_${Date.now()}`;

	const now = new Date();

	const refundedProductIds = (payload.refundedProductIds || []).map(String);
	const previousRefundedItems = order.refundDetails?.items || [];

	// Mark matching items in order.items as refunded, and ensure unrefunded items remain active
	if (refundedProductIds.length > 0) {
		const allRefundedIds = new Set([
			...refundedProductIds,
			...previousRefundedItems.map((it: any) => String(it.productId || it._id || ""))
		]);

		order.items.forEach((item: any) => {
			const pId = String(item.productId || item._id || "");
			if (allRefundedIds.has(pId)) {
				const itemBase = Number(item.price || 0) * Number(item.quantity || 1);
				const payloadItem = (payload.refundedItems || []).find(
					(pi: any) => String(pi.productId) === pId
				);
				const itemTax =
					typeof payloadItem?.taxAmount === 'number'
						? payloadItem.taxAmount
						: typeof item.taxAmount === 'number' && item.taxAmount > 0
						? Number(item.taxAmount)
						: typeof item.gstRate === 'number' && item.gstRate > 0
						? Number(((itemBase * item.gstRate) / 100).toFixed(2))
						: typeof order.gstRate === 'number' && order.gstRate > 0
						? Number(((itemBase * order.gstRate) / 100).toFixed(2))
						: 0;

				const calculatedTotalWithTax =
					typeof payloadItem?.totalWithTax === 'number'
						? payloadItem.totalWithTax
						: typeof payloadItem?.refundAmount === 'number'
						? payloadItem.refundAmount
						: itemBase + itemTax;

				item.isRefunded = true;
				item.refundedAt = now;
				item.refundAmount = roundOff(calculatedTotalWithTax);
				item.refundTransactionId = txnId;
				if (itemTax > 0 && !item.taxAmount) {
					item.taxAmount = itemTax;
				}
			} else {
				item.isRefunded = false;
				item.refundAmount = undefined;
				item.refundTransactionId = undefined;
				item.refundedAt = undefined;
			}
		});
	} else if (payload.updateStatusToCanceled) {
		order.items.forEach((item: any) => {
			const itemBase = Number(item.price || 0) * Number(item.quantity || 1);
			const itemTax =
				typeof item.taxAmount === 'number' && item.taxAmount > 0
					? Number(item.taxAmount)
					: typeof item.gstRate === 'number' && item.gstRate > 0
					? Number(((itemBase * item.gstRate) / 100).toFixed(2))
					: typeof order.gstRate === 'number' && order.gstRate > 0
					? Number(((itemBase * order.gstRate) / 100).toFixed(2))
					: 0;

			item.isRefunded = true;
			item.refundedAt = now;
			item.refundAmount = roundOff(itemBase + itemTax);
			item.refundTransactionId = txnId;
			if (itemTax > 0 && !item.taxAmount) {
				item.taxAmount = itemTax;
			}
		});
	}

	// Check if ALL items in order are now refunded
	const totalRefundedCount = order.items.filter((it: any) => it.isRefunded).length;
	const isFullRefund =
		order.items.length === 0 ||
		(refundedProductIds.length === 0
			? totalRefundedCount >= order.items.length
			: refundedProductIds.length >= order.items.length && totalRefundedCount >= order.items.length);

	order.adminPaymentStatus = isFullRefund ? 'refunded' : 'partially_refunded';

	// Accumulate all refunded items
	const currentRefundedItems = payload.refundedItems || [];
	const refundedItemsMap = new Map<string, any>();
	previousRefundedItems.forEach((it: any) => refundedItemsMap.set(String(it.productId), it));
	currentRefundedItems.forEach((it: any) => refundedItemsMap.set(String(it.productId), it));
	const mergedRefundedItems = Array.from(refundedItemsMap.values());

	order.refundDetails = {
		amount: refundAmount,
		method: 'MANUAL',
		processedAt: now,
		transactionId: txnId,
		isPartial: !isFullRefund,
		items: mergedRefundedItems,
		reason: payload.remarks || order.refundDetails?.reason || '',
	};

	const resolvedOrderId = String(order._id);

	// If it is a FULL refund and admin opted to mark as Canceled
	if (isFullRefund && payload.updateStatusToCanceled && order.status !== 'Canceled') {
		order.status = 'Canceled';
		const oldInvoiceNumber = order.invoiceNumber;
		order.invoiceNumber = undefined;

		try {
			const { Invoice } = require('../tax/tax.model');
			await Invoice.deleteMany({
				$or: [{ orderId: resolvedOrderId }, ...(oldInvoiceNumber ? [{ invoiceNumber: oldInvoiceNumber }] : [])],
			});
			await Checkout.updateOne({ _id: order._id }, { $unset: { invoiceNumber: 1 } });
			if (oldInvoiceNumber) {
				const safeFilename = oldInvoiceNumber.replace(/[/\\:]/g, '_');
				await deleteS3ObjectByKey(`invoices/${safeFilename}.pdf`);
			}
		} catch (invErr) {
			logger.warn('Failed to clean up invoice on manual refund cancellation:', invErr);
		}

		if (order.stockReserved) {
			try {
				await Promise.all(
					order.items.map((item) =>
						Product.updateOne(
							{ _id: item.productId },
							{ $inc: { stockQuantity: item.quantity } }
						)
					)
				);
				order.stockReserved = false;
			} catch (stockErr) {
				logger.error('Failed to restore stock on manual refund:', stockErr);
			}
		}
	} else if (!isFullRefund) {
		// Partial refund: do NOT cancel the order (it stays active for remaining items)
		if (order.status === 'Canceled') {
			order.status = 'Partially Fulfilled';
		}
		if (refundedProductIds.length > 0 && order.stockReserved) {
			// Restore inventory stock only for refunded items
			try {
				const itemsToRestore = order.items.filter((item) =>
					refundedProductIds.includes(String(item.productId))
				);
				await Promise.all(
					itemsToRestore.map((item) =>
						Product.updateOne(
							{ _id: item.productId },
							{ $inc: { stockQuantity: item.quantity } }
						)
					)
				);
			} catch (stockErr) {
				logger.error('Failed to restore stock for partial manual refund:', stockErr);
			}
		}
	}

	const refundTypeLabel = isFullRefund ? 'Full NEFT Refund' : 'Partial NEFT Refund';
	const itemsSummary = payload.refundedItems && payload.refundedItems.length > 0
		? ` - Products: ${payload.refundedItems.map((it) => `${it.name || 'Item'} (x${it.quantity || 1})`).join(', ')}`
		: '';
	const noteText = payload.remarks && payload.remarks.trim() ? ` - Note: ${payload.remarks.trim()}` : '';
	const auditLog = `[${refundTypeLabel}] ₹${refundAmount} recorded on ${now.toISOString().slice(0, 10)} (Txn/Ref: ${txnId})${itemsSummary}${noteText}`;
	order.remarks = order.remarks ? `${order.remarks} | ${auditLog}` : auditLog;

	await order.save();

	try {
		await NotificationService.createNotification({
			user: order.userId,
			type: 'refund_processed',
			message: `${isFullRefund ? 'Refund' : 'Partial refund'} of ₹${refundAmount} has been processed via NEFT / Bank Transfer (Ref: ${txnId})${itemsSummary}`,
			link: '/order-history',
		});
	} catch (error) {
		logger.error('Failed to create manual refund notification:', error);
	}

	const productListHtml = payload.refundedItems && payload.refundedItems.length > 0
		? `<div style="margin: 12px 0; padding: 10px; background: #f9f9f9; border-radius: 6px;">
			<p style="margin: 0 0 6px; font-weight: 600; font-size: 13px;">${isFullRefund ? 'Refunded' : 'Partially Refunded'} Product(s):</p>
			<ul style="margin: 0; padding-left: 20px; font-size: 13px; color: #444;">
				${payload.refundedItems.map(it => `<li>${it.name || 'Product'} (Qty: ${it.quantity || 1}) - ₹${it.price || 0}</li>`).join('')}
			</ul>
		   </div>`
		: '';

	NotificationDispatcher.notifyEmail({
		event: 'order.refund-processed',
		to: order.shippingDetails.email,
		subject: `${isFullRefund ? 'Refund' : 'Partial Refund'} Processed via NEFT: Order #${resolvedOrderId.slice(-6).toUpperCase()}`,
		html: emailShell(
			`
				<p style="margin:0 0 16px;">Hi ${order.shippingDetails.fullName}, your ${isFullRefund ? 'refund' : 'partial refund'} for Order #${resolvedOrderId.slice(-6).toUpperCase()} has been processed via NEFT / Bank Transfer.</p>
				${statusPill(isFullRefund ? 'Refunded (NEFT)' : 'Partially Refunded (NEFT)', 'success')}
				${kvTable([
					['Order ID', `#${resolvedOrderId.slice(-6).toUpperCase()}`],
					['Refund Amount', `₹${refundAmount.toFixed(2)}`],
					['Payment Method', 'NEFT / Bank Transfer (Manual)'],
					['NEFT Reference / UTR', txnId],
					['Processed Date', now.toLocaleDateString('en-IN')],
				])}
				${productListHtml}
				<p style="margin:16px 0 0;font-size:13px;color:#7A7168;">The amount has been transferred to your registered bank account via NEFT. Depending on inter-bank settlement, it typically credits within 2-24 banking hours.</p>
			`,
			{ eyebrow: isFullRefund ? 'Order Refund' : 'Partial Order Refund', title: `Your ${isFullRefund ? 'refund' : 'partial refund'} has been processed via NEFT` }
		),
	}).catch((err) => logger.error('Manual refund email failed:', err?.message));

	return { order, message: `${isFullRefund ? 'NEFT refund' : 'Partial NEFT refund'} of ₹${refundAmount} recorded in database successfully` };
};

/**
 * Updates order with manual courier dispatch details (self-shipping).
 * Creates or updates shipment records with AWB number and transitions fulfillment to IN_PROGRESS.
 */
const updateOrderWithManualShipping = async (orderId: string, sellerEmail: string | undefined, shippingDetails: {
	courierName: string;
	awbNumber: string;
	trackingLink?: string;
	shippedDate: Date;
}) => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error('Order not found');
	}
	const resolvedOrderId = String(order._id);
	let allResolved: boolean;

	if (sellerEmail) {

		const fulfillment = await findOrCreateFulfillmentForSeller(resolvedOrderId, sellerEmail);

		if (fulfillment.status === 'CREATE_UNKNOWN') {
			throw new Error(
				`Fulfillment for order ${resolvedOrderId} (seller ${sellerEmail}) is in an unresolved state (CREATE_UNKNOWN) and needs reconciliation before it can be marked shipped - contact support instead of self-shipping`
			);
		}

		let shipment = await Shipment.findOne({ fulfillmentId: fulfillment._id });
		if (!shipment) {
			shipment = await Shipment.create({
				fulfillmentId: fulfillment._id,
				awb: shippingDetails.awbNumber,
				courierName: shippingDetails.courierName,
				status: 'AWB_ASSIGNED',
			});
		} else {
			shipment.awb = shippingDetails.awbNumber;
			shipment.courierName = shippingDetails.courierName;
			await shipment.save();
		}

		await Fulfillment.findOneAndUpdate(
			{ _id: fulfillment._id, status: { $nin: [...UNCANCELLABLE_FULFILLMENT_STATUSES, 'CANCELLED'] } },
			{ status: 'IN_PROGRESS' }
		);

		allResolved = await areAllFulfillmentsResolved(resolvedOrderId);
	} else {

		allResolved = true;
	}

	const previousOrder = await Checkout.findById(resolvedOrderId).select('status').lean();

	const updatedOrder = await Checkout.findByIdAndUpdate(
		resolvedOrderId,
		{
			...(allResolved ? { status: 'Shipped' } : {}),
			manualShippingDetails: shippingDetails,
			...(allResolved && previousOrder?.status !== 'Shipped' ? { shippedAt: new Date() } : {}),
		},
		{ new: true, runValidators: true }
	);

	if (!updatedOrder) {
		throw new Error('Order not found');
	}

	try {
		await deleteS3ObjectByKey(`labels/LABEL-${String(resolvedOrderId).slice(-12)}.pdf`);
	} catch {
		// best-effort cleanup; a stale label is regenerated fresh on next download anyway
	}

	if (allResolved && previousOrder?.status !== 'Shipped') {
		sendShippedOrDeliveredEmail(updatedOrder);
		await sendOrderStatusNotifications(updatedOrder, 'Shipped', resolvedOrderId);
	}

	return updatedOrder;
};

/**
 * Updates order with automated Shiprocket logistics dispatch details.
 * Saves Shiprocket order ID, courier partner, and tracking AWB number.
 */
/**
 * Partially dispatches selected items from an order.
 * Admin selects which item IDs to dispatch now; remaining items stay as 'pending'.
 * - Sets itemStatus='shipped' + AWB on selected items
 * - Sets order status to 'Partially Fulfilled' if some items remain pending
 * - Sets order status to 'Shipped' if all items are now shipped
 */
const partialDispatchItems = async (
	orderId: string,
	payload: {
		itemIds: string[];           // Mongoose subdoc _id or id of items to dispatch
		courierName: string;
		awbNumber: string;
		trackingLink?: string;
	}
) => {
	const order = await findOrderDocument(orderId);
	if (!order) throw new Error('Order not found');

	const resolvedOrderId = String(order._id);
	const { itemIds, courierName, awbNumber, trackingLink } = payload;

	if (!itemIds || itemIds.length === 0) {
		throw new Error('No items selected for dispatch');
	}

	const now = new Date();

	// Mark selected items as shipped
	let matchedCount = 0;
	for (const item of order.items as any[]) {
		const itemId = String(item._id || item.id || '');
		if (itemIds.includes(itemId)) {
			item.itemStatus = 'shipped';
			item.dispatchedAt = now;
			item.itemAwbNumber = awbNumber;
			item.itemCourierName = courierName;
			if (trackingLink) item.itemTrackingLink = trackingLink;
			matchedCount++;
		}
	}

	if (matchedCount === 0) {
		throw new Error('None of the provided item IDs matched this order');
	}

	// Determine new order status based on all items
	const allItems = order.items as any[];
	const allShipped = allItems.every(
		(it) => it.itemStatus === 'shipped' || it.itemStatus === 'delivered' || it.isRefunded
	);
	const someShipped = allItems.some(
		(it) => it.itemStatus === 'shipped' || it.itemStatus === 'delivered'
	);

	const previousStatus = order.status;
	let newStatus: string = order.status;

	if (allShipped) {
		newStatus = 'Shipped';
	} else if (someShipped) {
		newStatus = 'Partially Fulfilled';
	}

	order.status = newStatus as typeof order.status;
	if (newStatus === 'Shipped' && previousStatus !== 'Shipped') {
		order.shippedAt = now;
	}

	order.manualShippingDetails = {
		courierName,
		awbNumber,
		trackingLink,
		shippedDate: now,
	};
	if (!order.awbNumber) order.awbNumber = awbNumber;
	if (!order.courierName) order.courierName = courierName;

	await order.save();

	// Send notification email only when fully shipped for first time
	if (newStatus === 'Shipped' && previousStatus !== 'Shipped') {
		sendShippedOrDeliveredEmail(order);
		await sendOrderStatusNotifications(order, 'Shipped', resolvedOrderId).catch(() => {});
	}

	return order;
};

const updateOrderShiprocketShipping = async (orderId: string, sellerEmail: string | undefined, details: {
	awbNumber?: string;
	shiprocketOrderId?: number;
	courierName?: string;
	deliveryCost?: number;
}) => {
	const order = await findOrderDocument(orderId);
	if (!order) {
		throw new Error('Order not found');
	}
	const resolvedOrderId = String(order._id);
	const previousOrder = await Checkout.findById(resolvedOrderId).select('status').lean();

	const hasTrackingData = Boolean(details.awbNumber || details.courierName || details.shiprocketOrderId);
	const allResolved = hasTrackingData && (!sellerEmail || (await areAllFulfillmentsResolved(resolvedOrderId)));

	const updatedOrder = await Checkout.findByIdAndUpdate(
		resolvedOrderId,
		{
			...(allResolved ? { status: 'Shipped' } : {}),
			...(details.awbNumber ? { awbNumber: details.awbNumber } : {}),
			...(details.courierName ? { courierName: details.courierName } : {}),
			...(details.shiprocketOrderId ? { shiprocketOrderId: details.shiprocketOrderId } : {}),
			...(typeof details.deliveryCost === 'number' && details.deliveryCost > 0
				? {
						deliveryCharges: details.deliveryCost,
						shiprocketCharges: details.deliveryCost,
						'manualShippingDetails.deliveryCharge': details.deliveryCost,
				  }
				: {}),
			...(allResolved && previousOrder?.status !== 'Shipped' ? { shippedAt: new Date() } : {}),
		},
		{ new: true, runValidators: true }
	);

	if (!updatedOrder) {
		throw new Error('Order not found');
	}

	return updatedOrder;
};

/**
 * Updates the purchase price (buying/cost price) for a specific item in an order.
 * Also syncs with the master Product document if available.
 */
const updateItemPurchasePrice = async (
	orderId: string,
	itemIndex?: number,
	productId?: string,
	purchasePrice: number = 0
) => {
	const numericPrice = Math.max(0, Number(purchasePrice) || 0);
	const order = await Checkout.findById(orderId);
	if (!order) {
		throw new Error("Order not found");
	}

	if (typeof itemIndex === "number" && order.items && order.items[itemIndex]) {
		(order.items[itemIndex] as any).purchasePrice = numericPrice;
	} else if (productId) {
		order.items.forEach((it: any) => {
			if (String(it.productId) === String(productId)) {
				it.purchasePrice = numericPrice;
			}
		});
	}

	await order.save();

	const targetProdId = productId || (typeof itemIndex === "number" && order.items?.[itemIndex]?.productId);
	if (targetProdId) {
		try {
			await Product.findByIdAndUpdate(targetProdId, { purchasePrice: numericPrice });
		} catch (e: any) {
			logger.warn(`Failed to update master product purchasePrice for ${targetProdId}:`, e?.message);
		}
	}

	return order;
};

/**
 * Updates the actual delivery charge / courier cost for an order (e.g. self-shipping).
 */
const updateOrderDeliveryCost = async (
	orderId: string,
	deliveryCost: number = 0
) => {
	const numericCost = Math.max(0, Number(deliveryCost) || 0);
	const order = await Checkout.findById(orderId);
	if (!order) {
		throw new Error("Order not found");
	}

	order.deliveryCharges = numericCost;
	if (order.manualShippingDetails) {
		order.manualShippingDetails.deliveryCharge = numericCost;
	}

	await order.save();
	return order;
};

/**
 * Updates the dedicated packing charge for an order (default: 25).
 */
const updateOrderPackingCharge = async (
	orderId: string,
	packingCharge: number = 25
) => {
	const numericCharge = Math.max(0, Number(packingCharge) || 0);
	const order = await Checkout.findById(orderId);
	if (!order) {
		throw new Error("Order not found");
	}

	order.packingCharge = numericCharge;
	await order.save();
	return order;
};

/**
 * Updates the additional charge / extra expense for an order (e.g. special handling).
 */
const updateOrderAdditionalCharges = async (
	orderId: string,
	additionalCharges: number = 0
) => {
	const numericCharge = Math.max(0, Number(additionalCharges) || 0);
	const order = await Checkout.findById(orderId);
	if (!order) {
		throw new Error("Order not found");
	}

	order.additionalCharges = numericCharge;
	await order.save();
	return order;
};

/**
 * Updates the administrative or purchase remarks/notes for an order.
 */
const updateOrderRemarks = async (
	orderId: string,
	remarks: string = ""
) => {
	const order = await Checkout.findById(orderId);
	if (!order) {
		throw new Error("Order not found");
	}

	order.remarks = String(remarks || "").trim();
	await order.save();
	return order;
};

/**
 * Main CheckoutService export containing all order creation, GST calculation,
 * invoice generation, fulfillment tracking, and refund processing methods.
 */
export const CheckoutService = {
	findOrderDocument,
	createOrder,
	getFirstOrderCountByUserId,
	getOrderById,
	getOrdersByUserId,
	getAllOrders,
	updateOrderStatusInDb,
	deleteOrderById,
	updateAdminPaymentStatus,
	getInvoiceById,
	getInvoicePDFPath,
	ensureInvoicePDF,
	getInvoiceHTML,
	ensureShippingLabelPDF,
	getShippingLabelHTML,
	recalculateOrderGST,
	partialDispatchItems,
	updateOrderWithManualShipping,
	updateOrderShiprocketShipping,
	cancelOrderInDb,
	sellerRespondToRefund,
	approveRefund,
	recordManualRefund,
	sendOrderPlacedNotifications,
	updateItemPurchasePrice,
	updateOrderDeliveryCost,
	updateOrderPackingCharge,
	updateOrderAdditionalCharges,
	updateOrderRemarks
};
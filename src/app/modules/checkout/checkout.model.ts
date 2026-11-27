import { Schema, model, Document } from "mongoose";
import { CheckoutJsonTransformRet } from '../../utils/jsonTransform';

/**
 * Mongoose document interface for Checkout orders.
 * Contains full order state including item snapshots, delivery details,
 * payment statuses, refund lifecycles, and courier tracking details.
 */
export interface TCheckout extends Document {
	userId: string;
	items: Array<{
		sellerName: string;
		sellerEmail: string;
		productId: string;
		quantity: number;
		price: number;
		purchasePrice?: number;
		name?: string;
		color?: string;
		size?: string;
		productImage?: string[];
		innerSlug?: string;
		innerSubSlug?: string;
		hsnCode?: string;
		finalPrice?: number;
		gstRate?: number;
		taxAmount?: number;
	}>;
	totalAmount: number;
	originalAmount?: number;
	discount?: number;
	couponCode?: string;
	shippingCost: number;
	deliveryCharges?: number;
	packingCharge?: number;
	additionalCharges?: number;
	remarks?: string;
	deliveryGST?: number;
	taxAmount?: number;
	taxRegion?: string;
	taxType?: "INTRASTATE" | "INTERSTATE";
	cgst?: number;
	sgst?: number;
	igst?: number;
	gstRate?: number;
	grandTotal: number;

	status: "Pending" | "Confirmed" | "Processing" | "Shipped" | "Picked Up" | "Delivered" | "Canceled" | "Return Requested" | "Partially Fulfilled" | "Partially Delivered";

	stockReserved?: boolean;
	shippedAt?: Date;
	pickedUpAt?: Date;
	deliveredAt?: Date;
	dispatchDate?: Date;
	invoiceNumber?: string;
	invoiceDate?: Date;

	reviewRequestSentAt?: Date;

	orderConfirmationSentAt?: Date;
	orderDate: Date;
	shippingDetails: {
		fullName: string;
		phone: string;
		email: string;
		address: string;
		city: string;
		district: string;
		deliveryNote: string;
		country: string;

		gstin?: string;
		pan?: string;
		companyName?: string;
		state?: string;
		pincode?: string;
		postalCode?: string;
		zipCode?: string;
	};
	deliveryNote: string;
	discountApplied?: number;
	isFirstOrderDiscountUsed?: boolean;
	totalPrice?: number; 

	paymentMethod: "cod" | "hdfc";
	transactionId?: string;
	gatewayOrderId?: string;
	gatewaySignature?: string;

	adminPaymentStatus?: "pending" | "received" | "failed" | "paidToSeller" | "refund_pending_seller" | "refund_pending" | "refund_rejected_by_seller" | "refunded" | "partially_refunded";
	paymentVerificationAttempts?: number;
	lastPaymentVerificationAt?: Date;
	paymentFailedNotificationSentAt?: Date;
	paymentFailureReason?: string;
	paymentDetails?: {
		orderId?: string;
		paymentId?: string;
		status?: string;
		failureReason?: string;
		errorCode?: string;
		errorMessage?: string;
		updatedAt?: Date;
	};

	refundDetails?: {
		amount: number;
		method: "ORIGINAL_PAYMENT" | "MANUAL";
		processedAt?: Date;
		transactionId?: string;
		isPartial?: boolean;
		items?: {
			productId?: string;
			name?: string;
			quantity?: number;
			price?: number;
			taxAmount?: number;
			gstRate?: number;
			totalWithTax?: number;
			refundAmount?: number;
		}[];
		reason?: string;
	};
	sellerRefundApproval?: {
		decision: "APPROVED" | "REJECTED";
		message?: string;
		respondedAt: Date;
		respondedBy: string;
	};

	shiprocketOrderId?: number;
	shiprocketShipmentId?: number;
	/** Shiprocket API payloads are stored as free-form (Mixed) documents. */
	shiprocketResponse?: unknown;
	shiprocketError?: unknown;
	shiprocketFulfillmentError?: unknown;
	shiprocketWebhookLastEvent?: unknown;
	shiprocketTrackingSnapshot?: {
		data?: { tracking_data?: { shipment_track?: Array<{ edd?: string }> } };
		fetchedAt?: Date;
	};
	/** Transient delivery charge fields read by invoice/GST helpers (not persisted schema paths). */
	shiprocketCharges?: number;
	userGstin?: string;
	buyerGstin?: string;
	gstin?: string;
	awb?: string;
	requiresManualShipping?: boolean;

	awbNumber?: string;
	courierName?: string;
	trackingUrl?: string;

	manualShippingDetails?: {
		courierName: string;
		awbNumber: string;
		trackingLink?: string;
		trackingNumber?: string;
		shippedDate?: Date;
		deliveryCharge?: number;
	};

	id?: string;
	refundAmount?: number;
	netFinalAmount?: number;
	createdAt?: Date;
	updatedAt?: Date;
}

/**
 * Mongoose schema for the Checkout collection.
 * Tracks order placement, multi-vendor line items, Indian GST calculations,
 * payment gateway states, and fulfillment status through delivery.
 */
const checkoutSchema = new Schema<TCheckout>(
	{
		userId: { type: String, required: true },
		items: [
			{
				productId: { type: String, required: true },
				quantity: { type: Number, required: true },
				sellerEmail: { type: String },
				sellerName: { type: String },
				price: { type: Number, required: true },
				purchasePrice: { type: Number, default: 0 },
				color: { type: String },
				size: { type: String },
				name: { type: String },
				productImage: { type: [String], default: [] },
				innerSlug: { type: String },
				innerSubSlug: { type: String },
				hsnCode: { type: String },
				gstRate: { type: Number },
				taxAmount: { type: Number },
				isRefunded: { type: Boolean, default: false },
				refundedAt: { type: Date },
				refundAmount: { type: Number },
				refundTransactionId: { type: String },
				itemStatus: {
					type: String,
					enum: ['pending', 'processing', 'shipped', 'delivered', 'cancelled'],
					default: 'pending',
				},
				dispatchedAt: { type: Date },
				itemAwbNumber: { type: String },
				itemCourierName: { type: String },
				itemTrackingLink: { type: String },
			},
		],
		totalAmount: { type: Number, required: true },
		originalAmount: { type: Number },
		discount: { type: Number, default: 0 },
		couponCode: { type: String, default: null },
		shippingCost: { type: Number, required: true },
		deliveryCharges: { type: Number, default: 0 },
		packingCharge: { type: Number, default: 25 },
		additionalCharges: { type: Number, default: 0 },
		remarks: { type: String, default: "" },
		deliveryGST: { type: Number, default: 0 },
		taxAmount: { type: Number, default: 0 },
		taxRegion: { type: String },
		taxType: { type: String, enum: ["INTRASTATE", "INTERSTATE"], uppercase: true },
		cgst: { type: Number, default: 0 },
		sgst: { type: Number, default: 0 },
		igst: { type: Number, default: 0 },
		gstRate: { type: Number, default: 18 },
		grandTotal: { type: Number, required: true },
		status: {
			type: String,
			required: true,
			default: "Processing",
			enum: ["Pending", "Confirmed", "Processing", "Shipped", "Picked Up", "Delivered", "Canceled", "Return Requested", "Partially Fulfilled", "Partially Delivered"],
		},
		stockReserved: { type: Boolean, default: false },
		shippedAt: { type: Date },
		pickedUpAt: { type: Date },
		deliveredAt: { type: Date },
		dispatchDate: { type: Date },
		invoiceNumber: { type: String, sparse: true, index: true },
		invoiceDate: { type: Date },
		reviewRequestSentAt: { type: Date },
		orderDate: { type: Date, required: true },
		shippingDetails: {
			fullName: { type: String, required: true },
			phone: { type: String, required: true },
			email: { type: String, required: true },
			address: { type: String, required: true },
			city: { type: String, required: true },
			district: { type: String, required: true },
			deliveryNote: { type: String },
			country: { type: String, required: true },
			pincode: { type: String },

			gstin: { type: String },
			pan: { type: String },
			companyName: { type: String },
			state: { type: String }
		},
		deliveryNote: { type: String, default: '' },
		discountApplied: { type: Number, default: 0 },
		isFirstOrderDiscountUsed: { type: Boolean, default: false },
		totalPrice: { type: Number }, // Temporary compatibility

		paymentMethod: {
			type: String,
			enum: ["cod", "hdfc"],
			required: true,
		},

		transactionId: {
			type: String,
			required: false,
		},

		gatewayOrderId: {
			type: String,
			required: false,
		},

		gatewaySignature: {
			type: String,
			required: false,
		},

		adminPaymentStatus: {
			type: String,
			enum: ["pending", "received", "failed", "paidToSeller", "refund_pending_seller", "refund_pending", "refund_rejected_by_seller", "refunded", "partially_refunded"],
			default: "pending",
		},
		paymentVerificationAttempts: {
			type: Number,
			default: 0,
		},
		lastPaymentVerificationAt: {
			type: Date,
		},
		paymentFailedNotificationSentAt: {
			type: Date,
		},
		orderConfirmationSentAt: {
			type: Date,
		},
		paymentFailureReason: {
			type: String,
			required: false,
		},
		paymentDetails: {
			type: Schema.Types.Mixed,
			required: false,
		},
		refundDetails: {
			amount: { type: Number },
			method: { type: String, enum: ["ORIGINAL_PAYMENT", "MANUAL"] },
			processedAt: { type: Date },
			transactionId: { type: String },
			isPartial: { type: Boolean, default: false },
			items: [
				{
					productId: { type: String },
					name: { type: String },
					quantity: { type: Number },
					price: { type: Number },
					taxAmount: { type: Number },
					gstRate: { type: Number },
					totalWithTax: { type: Number },
					refundAmount: { type: Number },
				},
			],
			reason: { type: String },
		},

		sellerRefundApproval: {
				decision: { type: String, enum: ["APPROVED", "REJECTED"] },
				message: { type: String },
				respondedAt: { type: Date },
				respondedBy: { type: String },
			},

		shiprocketOrderId: {
			type: Number,
			required: false,
		},
		shiprocketShipmentId: {
			type: Number,
			required: false,
		},
		shiprocketResponse: {
			type: Schema.Types.Mixed,
			required: false,
		},
		shiprocketError: {
			type: Schema.Types.Mixed,
			required: false,
		},
		shiprocketFulfillmentError: {
			type: Schema.Types.Mixed,
			required: false,
		},
		shiprocketWebhookLastEvent: {
			type: Schema.Types.Mixed,
			required: false,
		},
		shiprocketTrackingSnapshot: {
			type: Schema.Types.Mixed,
			required: false,
		},
		awbNumber: {
			type: String,
			required: false,
		},
		courierName: {
			type: String,
			required: false,
		},
		trackingUrl: {
			type: String,
			required: false,
		},
		requiresManualShipping: {
			type: Boolean,
			default: false,
		},

		manualShippingDetails: {
			courierName: { type: String },
			awbNumber: { type: String },
			trackingLink: { type: String },
			trackingNumber: { type: String },
			shippedDate: { type: Date },
			deliveryCharge: { type: Number, default: 0 },
		},
	},
	{ timestamps: true }
);

// Index on userId: allows fast retrieval of a customer's personal order history.
checkoutSchema.index({ userId: 1 });

// Index on items.sellerEmail: allows multi-vendor sellers to quickly find orders containing their items.
checkoutSchema.index({ "items.sellerEmail": 1 });

// Index on orderDate: provides efficient reverse chronological sorting for recent orders.
checkoutSchema.index({ orderDate: -1 });

// Compound index on status and orderDate: optimizes admin filtered dashboards (e.g. all "Processing" orders).
checkoutSchema.index({ status: 1, orderDate: -1 });

// Index on paymentMethod: speeds up financial reports grouped by COD vs HDFC gateway.
checkoutSchema.index({ paymentMethod: 1 });

// Compound index on sellerEmail and status: powers seller portal tabs (e.g., seller's pending vs delivered orders).
checkoutSchema.index({ "items.sellerEmail": 1, status: 1 });

/**
 * Custom toJSON transformation:
 * - Converts MongoDB `_id` to standard string `id` and removes `__v`.
 * - Formats dates to standard ISO strings for consistent JSON API responses.
 * - Normalizes subdocument line item `_id` into `id`.
 */
checkoutSchema.set("toJSON", {
	transform: (doc, ret: CheckoutJsonTransformRet) => {

		ret.id = ret._id?.toString();
		delete ret._id;
		delete ret.__v;

		if (ret.orderDate instanceof Date) ret.orderDate = ret.orderDate.toISOString();
		if (ret.createdAt) ret.createdAt = new Date(ret.createdAt as string | number | Date).toISOString();
		if (ret.updatedAt) ret.updatedAt = new Date(ret.updatedAt as string | number | Date).toISOString();

		if (Array.isArray(ret.items)) {
			ret.items = ret.items.map((item: { _id?: { toString(): string }; id?: string }) => {
				if (item._id) {
					item.id = item._id.toString();
					delete item._id;
				}
				return item;
			});
		}

		return ret;
	},
});

const Checkout = model<TCheckout>("Checkout", checkoutSchema);

export default Checkout;

/** Hydrated mongoose document for a Checkout (order). */
export type CheckoutDocument = InstanceType<typeof Checkout>;

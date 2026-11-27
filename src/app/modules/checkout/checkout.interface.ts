
/**
 * Primary data contract representing a customer's placed order / checkout document.
 * 
 * Why this is structured this way:
 * - `items`: Captures line items snapshots (including sellerEmail and sellerName) so multi-vendor orders
 *   can be easily split into separate seller fulfillments without changing historical product data.
 * - Tax fields (`cgst`, `sgst`, `igst`, `taxType`): Tracks Indian GST compliance depending on whether
 *   the sale is intrastate (same state -> CGST + SGST) or interstate (different state -> IGST).
 * - B2B fields (`gstin`, `pan`, `companyName`): Allows business buyers to claim tax input credits.
 * - Payment fields: Tracks HDFC SmartGateway payment details, Cash on Delivery status, and refund progression.
 * - Courier fields: Holds Shiprocket integration references and tracking IDs.
 */
export interface TCheckout {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	_id: any;
	userId: string;
	items: {
		productId: string;
		quantity: number;
		sellerEmail: string;
		sellerName: string;
		price: number;
		purchasePrice?: number;
		color?: string;
		size?: string;
		name?: string;
		productImage?: string[];
		innerSlug?: string;
		innerSubSlug?: string;
		finalPrice?: number;
		taxAmount?: number;
		gstRate?: number;
		hsnCode?: string;
		isRefunded?: boolean;
		refundedAt?: Date;
		refundAmount?: number;
		refundTransactionId?: string;
		itemStatus?: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
		dispatchedAt?: Date;
		itemAwbNumber?: string;
		itemCourierName?: string;
		itemTrackingLink?: string;
	}[];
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
	manualShippingDetails?: {
		courierName?: string;
		awbNumber?: string;
		trackingLink?: string;
		shippedDate?: Date;
		deliveryCharge?: number;
	};
	grandTotal: number;
	status: "Pending" | "Confirmed" | "Processing" | "Shipped" | "Picked Up" | "Delivered" | "Canceled" | "Return Requested" | "Partially Fulfilled" | "Partially Delivered";
	shippedAt?: Date;
	pickedUpAt?: Date;
	deliveredAt?: Date;
	dispatchDate?: Date;
	invoiceNumber?: string;
	invoiceDate?: Date;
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
		pincode?: string;

		gstin?: string;
		pan?: string;
		companyName?: string;
		state?: string;
	};
	deliveryNote: string;
	discountApplied?: number;
	isFirstOrderDiscountUsed?: boolean;
	totalPrice: number;

	taxAmount?: number;
	taxRegion?: string;
	taxType?: "INTRASTATE" | "INTERSTATE";
	cgst?: number;
	sgst?: number;
	igst?: number;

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

	shiprocketOrderId?: number;
	shiprocketCharges?: number;
	netFinalAmount?: number;
	refundAmount?: number;
}

import { TProduct } from "../product/product.interface";

/**
 * Legacy order interface kept for backward compatibility with older components
 * and order response serializers.
 */
export interface TOrder {
	userId: string;
	items: TProduct[];
	totalAmount: number;
	shippingCost: number;
	grandTotal: number;
	status: string;
	shippingDetails: {
		fullName: string;
		phone: string;
		email: string;
		address: string;
		city: string;
		district: string;
		deliveryNote: string;
		country: string;
	};
	orderDate: string;
	shippedAt?: string;
	dispatchDate?: string;
	invoiceNumber?: string;
	invoiceDate?: string;
	discountApplied?: number;
	isFirstOrderDiscountUsed?: boolean;
	totalPrice: number;

	paymentMethod: "cod" | "hdfc";
	transactionId?: string;
	gatewayOrderId?: string;
	gatewaySignature?: string;

	adminPaymentStatus?: "pending" | "received" | "paidToSeller" | "refund_pending" | "refunded" | "partially_refunded";
}

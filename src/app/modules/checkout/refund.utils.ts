
/**
 * Minimal item fields required to compute partial or full cancellation refunds.
 */
export interface CancellationRefundItem {
	sellerEmail: string;
	price: number;
	quantity: number;
	taxAmount?: number;
}

/**
 * Input arguments for calculating refund amounts during customer or seller order cancellation.
 */
export interface CancellationRefundAmountInput {
	paymentMethod: string;
	fullyCancelled: boolean;
	grandTotal: number;
	items: CancellationRefundItem[];
	cancelledSellerEmails: Set<string>;
}

/**
 * Calculated refund amount and customer-facing message.
 */
export interface CancellationRefundAmountOutcome {
	refundAmount: number;
	refundMessage: string;
}

/**
 * Calculates how much refund is due when an order is cancelled.
 * 
 * Business logic:
 * - COD orders: No online money was collected, so refund amount is always 0.
 * - Full cancellation: Customer receives back the entire `grandTotal` (including shipping & taxes).
 * - Partial cancellation: Customer receives the sum of items + taxes belonging only to the cancelled seller(s).
 */
export const computeCancellationRefundAmount = (
	input: CancellationRefundAmountInput
): CancellationRefundAmountOutcome => {

	if (input.paymentMethod === 'cod') {
		return { refundAmount: 0, refundMessage: '' };
	}

	const refundAmount = input.fullyCancelled
		? input.grandTotal
		: input.items
				.filter((item) => input.cancelledSellerEmails.has(item.sellerEmail))
				.reduce((sum, item) => sum + item.price * item.quantity + (item.taxAmount || 0), 0);

	const refundMessage = input.fullyCancelled
		? ' Your refund will be processed to the original payment method within 5-7 business days, pending seller and admin approval.'

		: ' Some items in your order could not be canceled - our team will review your refund for the canceled portion within 5-7 business days.';

	return { refundAmount, refundMessage };
};

/**
 * Input arguments for finalizing an approved refund.
 */
export interface RefundApprovalInput {
	requestedAmount: number;
	uniqueRequestId: string;
	isGatewayPayment: boolean;

	refundResult?: { success: boolean; refundId?: string; error?: string };
	now?: Date;
}

/**
 * Result of admin approving a refund.
 */
export interface RefundApprovalOutcome {
	adminPaymentStatus: 'refunded' | 'refund_pending';
	refundDetails?: {
		amount: number;
		method: 'ORIGINAL_PAYMENT' | 'MANUAL';
		processedAt: Date;
		transactionId: string;
	};
}

/**
 * Determines the database payment status and refund audit record when an admin approves a refund.
 * 
 * - If non-gateway (e.g. manual bank transfer), marks as 'refunded' with 'MANUAL' method.
 * - If online gateway (HDFC SmartGateway) and gateway refund succeeds, records 'ORIGINAL_PAYMENT' and transaction ID.
 * - If gateway call fails, leaves status as 'refund_pending' so admin can investigate.
 */
export const computeRefundApprovalOutcome = (input: RefundApprovalInput): RefundApprovalOutcome => {
	const now = input.now ?? new Date();

	if (!input.isGatewayPayment) {

		return {
			adminPaymentStatus: 'refunded',
			refundDetails: {
				amount: input.requestedAmount,
				method: 'MANUAL',
				processedAt: now,
				transactionId: `MANUAL_${input.uniqueRequestId}`,
			},
		};
	}

	if (input.refundResult?.success) {
		return {
			adminPaymentStatus: 'refunded',
			refundDetails: {
				amount: input.requestedAmount,
				method: 'ORIGINAL_PAYMENT',
				processedAt: now,
				transactionId: input.refundResult.refundId || input.uniqueRequestId,
			},
		};
	}

	return { adminPaymentStatus: 'refund_pending' };
};

/**
 * Maps a seller's refund approval or rejection decision to the appropriate admin payment status.
 */
export const computeSellerRefundResponseStatus = (
	decision: 'APPROVED' | 'REJECTED'
): 'refund_pending' | 'refund_rejected_by_seller' =>
	decision === 'APPROVED' ? 'refund_pending' : 'refund_rejected_by_seller';


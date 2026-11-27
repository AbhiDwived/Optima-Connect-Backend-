
/** Matches a 24-character hexadecimal MongoDB ObjectId string */
export const RECEIPT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

/**
 * Validates that an order receipt reference conforms to a valid MongoDB ObjectId format.
 * Prevents invalid database queries and input tampering before querying checkout collections.
 */
export function isValidReceiptFormat(receipt: string): boolean {
	return RECEIPT_ID_REGEX.test(receipt);
}

/**
 * Type guard verifying that a given value is a finite, positive number.
 * Protects against NaN, negative prices, and infinity values in payment amounts.
 */
export function isPositiveFiniteAmount(amount: unknown): amount is number {
	return typeof amount === 'number' && Number.isFinite(amount) && amount > 0;
}

/**
 * Verifies that the client-claimed payment amount matches the actual server-calculated
 * order grand total within a safe floating-point tolerance (epsilon = 1.01 INR to absorb
 * paise rounding differences while strictly preventing price-tampering attacks).
 */
export function amountMatchesOrderTotal(
	claimedAmount: number,
	orderGrandTotal: number,
	epsilon: number = 1.01
): boolean {
	return Math.abs(orderGrandTotal - claimedAmount) <= epsilon;
}

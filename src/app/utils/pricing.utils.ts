/**
 * Pricing Utility Functions
 *
 * Custom Round-Off Rule:
 * - If decimal paise after . is <= 0.50 (0.01 to 0.50), count as 0 (round down).
 * - If decimal paise after . is 0.51 to 0.99, count as 1 (round up).
 * Examples:
 *   10.49 -> 10
 *   10.50 -> 10
 *   10.51 -> 11
 *   2070.55 -> 2071
 */
export const roundOff = (price: number): number => {
	if (!price || isNaN(price) || price <= 0) return 0;
	const totalPaise = Math.round(price * 100);
	const rupees = Math.floor(totalPaise / 100);
	const paise = totalPaise % 100;
	return paise > 50 ? rupees + 1 : rupees;
};

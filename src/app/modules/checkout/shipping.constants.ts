/**
 * Default shipping charged at checkout: orders whose product total (before GST) is below the
 * threshold pay a flat fee, everything else ships free.
 *
 * Keep in sync with optima-connect-frontend/src/lib/constants/shipping.ts, which the cart,
 * Product schema, Merchant feed and Shipping Policy page use.
 */
export const FREE_SHIPPING_THRESHOLD = 2000;
export const FLAT_SHIPPING_FEE = 120;

export const defaultShippingFor = (orderTotalExclGst: number): number =>
	orderTotalExclGst > 0 && orderTotalExclGst < FREE_SHIPPING_THRESHOLD ? FLAT_SHIPPING_FEE : 0;

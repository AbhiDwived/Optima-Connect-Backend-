import { Seller } from './seller.model';

/**
 * Optima Connect is a single-vendor store: exactly one Seller profile holds the store's
 * pickup address, GSTIN and brand details. STORE_EMAIL (backend .env) picks it; without it
 * the oldest Seller profile is used.
 */
export const getStoreSeller = async () => {
	const email = process.env.STORE_EMAIL?.trim().toLowerCase();
	if (email) {
		const seller = await Seller.findOne({ userEmail: email });
		if (seller) return seller;
	}
	return Seller.findOne({}).sort({ createdAt: 1 });
};

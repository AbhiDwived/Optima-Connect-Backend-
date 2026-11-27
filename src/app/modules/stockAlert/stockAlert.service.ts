import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import { StockAlert } from './stockAlert.model';
import Product from '../product/product.model';

/**
 * Register a customer email to receive a notification when an out-of-stock product is replenished.
 *
 * 1. Verifies the product exists in the catalog, throwing 404 NOT_FOUND if invalid.
 * 2. Checks for an existing unnotified subscription (`notified: false`) for this product and email.
 *    If already registered, returns the existing record idempotently to prevent duplicate alerts.
 * 3. Creates and returns a new StockAlert document.
 *
 * @param productId MongoDB ID string of the target product
 * @param email Customer's email address
 * @returns The active StockAlert document
 */
const createStockAlert = async (productId: string, email: string) => {
	const product = await Product.findById(productId).lean();
	if (!product) {
		throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
	}

	// Idempotency check: don't create multiple pending alert records for the same customer and product
	const existing = await StockAlert.findOne({ productId, email, notified: false });
	if (existing) {
		return existing;
	}

	return StockAlert.create({ productId, email });
};

export const StockAlertService = { createStockAlert };

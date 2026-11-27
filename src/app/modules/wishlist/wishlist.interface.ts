import { Types } from 'mongoose';

/**
 * IWishlist
 * 
 * Represents a customer's saved bookmark for a catalog product.
 * 
 * Key Features:
 * - Price Tracking: Captures `priceWhenAdded` snapshot to enable automated marketing price-drop notifications.
 * - Anti-Spam: Tracks `priceDropAlertSentAt` to throttle automated alert emails.
 * - Idempotency: Paired with a compound unique index on `{ user, product }`.
 */
export interface IWishlist {
	/** MongoDB ObjectId foreign key referencing the User who saved the item */
	user: Types.ObjectId;

	/** MongoDB ObjectId foreign key referencing the bookmarked Product */
	product: Types.ObjectId;

	/** Snapshot of the product's effective selling price at the moment of bookmarking */
	priceWhenAdded: number;

	/** Timestamp of when the latest price-drop alert was dispatched to the customer */
	priceDropAlertSentAt?: Date;

	/** Timestamp of when the item was added to the wishlist */
	createdAt?: Date;

	/** Timestamp of the latest update to the wishlist record */
	updatedAt?: Date;
}


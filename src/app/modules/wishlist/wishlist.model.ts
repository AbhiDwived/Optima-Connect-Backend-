import { Schema, model } from 'mongoose';

/**
 * Wishlist Mongoose Schema
 * 
 * Defines schema constraints, foreign key references, and indexing for user wishlists.
 * 
 * Database Optimizations:
 * - Compound Unique Index `{ user: 1, product: 1 }`:
 *   Guarantees at the database engine level that a user can bookmark a specific product
 *   at most once. Prevents race conditions and duplicate bookmarks across rapid client taps.
 * - Foreign Keys:
 *   References `User` and `Product` collections for relational population.
 */
const wishlistSchema = new Schema(
	{
		user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
		product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
		priceWhenAdded: { type: Number, required: true },
		priceDropAlertSentAt: { type: Date },
	},
	{ timestamps: true }
);

wishlistSchema.index({ user: 1, product: 1 }, { unique: true });

export const Wishlist = model('Wishlist', wishlistSchema);


/** Catalog product fields selected when populating a wishlist entry. */
export interface PopulatedWishlistProduct {
	_id: unknown;
	name: string;
	productImages?: string[];
	price: number;
	finalPrice?: number;
	discountPrice?: number;
	stockQuantity?: number;
	status?: string;
}

/** Wishlist entry (lean) after `.populate("product", ...)`; `product` is null when the catalog item was hard-deleted. */
export interface PopulatedWishlistEntry {
	_id: unknown;
	user: unknown;
	priceWhenAdded: number;
	product?: PopulatedWishlistProduct | null;
}

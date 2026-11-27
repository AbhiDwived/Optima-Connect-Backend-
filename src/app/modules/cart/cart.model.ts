import { Schema, model } from 'mongoose';

// Mongoose schema for shopping cart items, storing product snapshots and variant selections
const cartItemSchema = new Schema(
	{
		user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
		product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
		quantity: { type: Number, required: true, min: 1, default: 1 },

		price: { type: Number, required: true },
		originalPrice: { type: Number },
		couponCode: { type: String, default: null },
		couponDiscount: { type: Number, default: 0 },

		// Product metadata snapshotted at time of adding for fast cart rendering
		name: { type: String },
		sellerEmail: { type: String },
		sellerName: { type: String },
		productImages: [{ type: String }],
		sku: { type: String },

		// Variant specifications (color, size, and category slug hierarchy)
		color: { type: String, default: '' },
		size: { type: String, default: '' },
		innerSlug: { type: String, default: '' },
		innerSubSlug: { type: String, default: '' },
	},
	{ timestamps: true }
);

// Unique compound index preventing duplicate entries of the same product variant in a user's cart
cartItemSchema.index(
	{ user: 1, product: 1, color: 1, size: 1, innerSlug: 1, innerSubSlug: 1 },
	{ unique: true }
);

export const CartItem = model('CartItem', cartItemSchema);

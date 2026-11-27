import { Schema, model } from 'mongoose';

/**
 * Mongoose schema for the Follow relationship.
 * Persists the graph link between an authenticated customer and a merchant seller store.
 */
const followSchema = new Schema(
	{
		/** Follower: reference to the User collection */
		user: { type: Schema.Types.ObjectId, ref: 'User', required: true },

		/** Followed: reference to the Seller collection */
		seller: { type: Schema.Types.ObjectId, ref: 'Seller', required: true },
	},
	{ timestamps: true }
);

/**
 * Compound unique index preventing duplicate follow records.
 * Ensures that a user cannot follow the same seller multiple times,
 * providing database-enforced idempotency.
 */
followSchema.index({ user: 1, seller: 1 }, { unique: true }); 

export const Follow = model('Follow', followSchema);

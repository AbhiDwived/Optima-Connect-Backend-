import { Schema, model } from 'mongoose';
import { TReview } from './review.interface';

/**
 * reviewSchema: Mongoose schema definition for product reviews.
 * Enforces rating boundaries (1-5 stars), stores nested reply threads,
 * tracks community likes, and supports optional image/video attachments.
 */
const reviewSchema = new Schema<TReview>(
	{
		// Target product being reviewed; required for catalog rating aggregation
		productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
		// Author of the review; links to registered User account for verification
		userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
		// Display name saved at time of review creation (or fallback 'Verified Buyer')
		userName: { type: String },
		// Strict numeric rating boundary: 1 (poor) to 5 (excellent)
		rating: { type: Number, required: true, min: 1, max: 5 },
		// Customer's written feedback and testimonial
		comment: { type: String, required: true },
		// Array of user IDs who endorsed/liked this review for helpfulness ranking
		likes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
		// Nested reply subdocuments for vendor responses and customer follow-ups
		replies: [
			{
				userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
				comment: { type: String, required: true },
				userName: { type: String, required: true },
				timestamp: { type: Date, default: Date.now },
			},
		],
		// Optional photo and video attachments verifying product delivery condition
		media: {
			type: [
				{
					url: { type: String, required: true },
					type: { type: String, enum: ['image', 'video'], required: true },
				},
			],
			required: false,
			default: undefined, // avoids creating empty arrays when no media was provided
		},
	},
	{ timestamps: true } // automatically maintains createdAt and updatedAt audit timestamps
);

/**
 * Index: productId (ascending)
 * Critical performance index: Every product details page (PDP) queries reviews by productId.
 * This index ensures sub-millisecond lookup times as the reviews collection scales.
 */
reviewSchema.index({ productId: 1 });

const Review = model<TReview>('Review', reviewSchema);

export default Review;


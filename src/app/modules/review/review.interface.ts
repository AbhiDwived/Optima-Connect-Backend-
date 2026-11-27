import { Document, Types } from 'mongoose';

/**
 * TReply: Subdocument interface representing a reply or comment thread
 * on an existing customer review.
 * Allows other verified buyers, customer support, or product sellers
 * to answer questions or address issues raised in the primary review.
 */
export interface TReply {
	/** Unique identifier for the specific reply subdocument */
	_id?: Types.ObjectId | undefined;
	/** Reference to the user (buyer, seller, or support agent) who wrote the reply */
	userId: Types.ObjectId;
	/** The actual text content of the reply */
	comment: string;
	/** Display name of the responder at the time of replying */
	userName: string;
	/** Exact date and time when the reply was posted */
	timestamp: Date;
}

/**
 * TMedia: Interface representing photo or video evidence attached to a review.
 * In B2B industrial procurement, visual proof (unboxing, installed machinery,
 * serial plates, or defects) strongly builds trust and helps sellers resolve claims.
 */
export interface TMedia {
	/** Public CDN or Cloudinary URL of the uploaded image or video */
	url: string;
	/** MIME categorization: static image vs video recording */
	type: 'image' | 'video';
}

/**
 * TReview: Main Mongoose document interface for customer product reviews.
 * Captures numeric ratings (1 to 5 stars), written feedback, community upvotes (likes),
 * multimedia proofs, and nested conversation threads (replies).
 */
export interface TReview extends Document {
	/** Unique identifier of the review document */
	_id: Types.ObjectId;
	/** Reference to the reviewed product catalog item */
	productId: Types.ObjectId;
	/** Reference to the registered user account that authored the review */
	userId: Types.ObjectId;
	/** Display name of the reviewer (defaults to buyer name or 'Verified Buyer') */
	userName: string;
	/** Numeric score from 1 (lowest satisfaction) to 5 (highest satisfaction) */
	rating: number;
	/** Written commentary describing customer experience, quality, and performance */
	comment: string;
	/** Array of user IDs who found this review helpful and clicked "Like" */
	likes: Types.ObjectId[];
	/** Thread of replies from sellers, support agents, or other community members */
	replies: TReply[];
	/** Optional media attachments (product photos, defect evidence, inspection videos) */
	media?: TMedia[]; 
	/** Timestamp when the review was initially submitted */
	createdAt: Date;
	/** Timestamp when the review was last edited */
	updatedAt: Date;
}


import { Types } from 'mongoose';

/**
 * Interface representing a user-to-seller follow relationship.
 * Allows customers to follow their favorite merchant stores and receive updates.
 */
export interface IFollow {
	/** Reference to the authenticated User who is following */
	user: Types.ObjectId;       

	/** Reference to the Seller merchant profile being followed */
	seller: Types.ObjectId;   

	/** Timestamp when the follow relationship was created */
	createdAt?: Date;

	/** Timestamp when the follow relationship was last updated */
	updatedAt?: Date;
}

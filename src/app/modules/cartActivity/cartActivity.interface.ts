import { Types } from 'mongoose';

// Tracks user cart interactions to detect abandoned carts and trigger automated reminder notifications
export interface ICartActivity {
	user: Types.ObjectId;
	// Timestamp of the latest user interaction with their shopping cart
	lastActivityAt: Date;
	// Timestamp when an abandoned cart reminder was sent; reset to null upon user activity
	reminderSentAt?: Date | null;
	// Stage of recovery reminder sent: 0 = none, 1 = first nudge (2h), 2 = final urgency (24h)
	reminderStage?: number;
	createdAt?: Date;
	updatedAt?: Date;
}


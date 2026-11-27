import { Schema, model } from 'mongoose';

// Mongoose schema for tracking cart activity and abandoned cart reminder states
const cartActivitySchema = new Schema(
	{
		// Unique reference ensuring each user has at most one cart activity tracking record
		user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
		// Timestamp updated whenever the user adds, removes, or views their cart
		lastActivityAt: { type: Date, required: true },
		// Timestamp when an abandoned cart reminder email or push was sent
		reminderSentAt: { type: Date, default: null },
		// Stage of recovery reminder: 0 = none, 1 = 1st reminder sent, 2 = final reminder sent
		reminderStage: { type: Number, default: 0 },
	},
	{ timestamps: true }
);

export const CartActivity = model('CartActivity', cartActivitySchema);

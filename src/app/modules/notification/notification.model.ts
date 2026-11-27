import { Schema, model } from 'mongoose';

/**
 * In-App Notification Schema
 * Stores alerts and updates dispatched to platform users (buyers, sellers, admins):
 * - `user`: The target recipient of the notification.
 * - `type`: Structured category distinguishing e-commerce, moderation, and vendor commission events.
 * - `triggeredBy`: The user or administrator whose action originated the notification.
 * - `metadata`: Context-specific details (such as commission rate changes or dispute reasons).
 */
const notificationSchema = new Schema(
	{
		user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // receiver
		type: { 
			type: String, 
			enum: ['follow', 'report', 'review', 'commission_update', 'order_update', 'withdrawal_update', 'rma_request', 'rma_update', 'refund_processed'], 
			required: true 
		},
		message: { type: String, required: true },
		link: { type: String },
		isRead: { type: Boolean, default: false },
		triggeredBy: { type: Schema.Types.ObjectId, ref: 'User' },
		seller: { type: Schema.Types.ObjectId, ref: 'Seller' },

		metadata: {
			oldPercentage: { type: Number },
			newPercentage: { type: Number },
			effectiveDate: { type: Date },
			reason: { type: String }
		}
	},
	{ timestamps: true }
);

export const Notification = model('Notification', notificationSchema);

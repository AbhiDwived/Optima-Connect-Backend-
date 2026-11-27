import { Schema, model, Types } from 'mongoose';

/**
 * Interface representing a customer Stock Alert subscription.
 *
 * When an out-of-stock product is viewed on the storefront, shoppers can enter their email
 * to request a notification once inventory is replenished. The background cron job (`stockAlertJob`)
 * scans unnotified subscriptions and automatically emails buyers when stock becomes available.
 */
export interface TStockAlert {
	/** ID of the out-of-stock product being monitored */
	productId: Types.ObjectId;

	/** Customer email address to receive the back-in-stock notification */
	email: string;

	/** Whether the customer has already been notified of restock (prevents repeated emails) */
	notified: boolean;

	/** Timestamp when the alert subscription was created */
	createdAt: Date;
}

/**
 * Mongoose schema for Stock Alert subscriptions.
 *
 * Configured with `updatedAt: false` because alert records are append-only.
 * The compound index `{ productId: 1, email: 1, notified: 1 }` optimizes both
 * duplicate subscription prevention and cron batch polling.
 */
const stockAlertSchema = new Schema<TStockAlert>(
	{
		productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true, index: true },
		email: { type: String, required: true },
		notified: { type: Boolean, default: false },
	},
	{ timestamps: { createdAt: true, updatedAt: false } },
);

// Compound index for fast lookup during subscription deduplication and cron job execution
stockAlertSchema.index({ productId: 1, email: 1, notified: 1 });

export const StockAlert = model<TStockAlert>('StockAlert', stockAlertSchema);

import { Schema, model } from "mongoose";
import crypto from "crypto";
import { INewsletterSubscriber } from "./newsletter.interface";

/**
 * Newsletter Subscriber Schema
 * Maintains active newsletter subscribers with:
 * - Unique index on `email` to guarantee zero duplicate subscriptions.
 * - Random 24-byte hex token generation for unguessable direct unsubscribe links.
 * - Timestamp tracking of original subscription date.
 */
const newsletterSchema = new Schema<INewsletterSubscriber>(
	{
		email: { type: String, required: true, unique: true },
		isFirstOrderDiscountAvailable: { type: Boolean, default: true },
		subscribedAt: { type: Date, default: Date.now },
		unsubscribeToken: { type: String, default: () => crypto.randomBytes(24).toString("hex") },

	},
	{ timestamps: true }
);

export const NewsletterSubscriber = model<INewsletterSubscriber>(
	"NewsletterSubscriber",
	newsletterSchema
);

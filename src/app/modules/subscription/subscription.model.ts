import { Schema, model } from "mongoose";
import {
	TSubscriptionPlan,
	TSubscriptionRequest,
} from "./subscription.interface";

/**
 * Mongoose Schema for Subscription Plans.
 * Configures available vendor tiers with duration in days, pricing, marketing badges,
 * and feature lists displayed on the seller onboarding and subscription renewal portals.
 */
const planSchema = new Schema<TSubscriptionPlan>(
	{
		title: { type: String, required: true },
		days: { type: Number, required: true },
		price: { type: Number, required: true },

		description: { type: String },
		features: { type: [String], default: [] },
		popular: { type: Boolean, default: false },
		hot: { type: Boolean, default: false },
		badgeColor: { type: String, default: "orange" }, // example: 'orange', 'blue', 'red'
		isActive: { type: Boolean, default: true },
	},
	{ timestamps: true }
);

/**
 * Mongoose Schema for Subscription and Monetization Switch Requests.
 * Enforces strict uniqueness on `transactionId` to prevent duplicate payment submissions
 * or replay attacks across banking and mobile money channels.
 */
const requestSchema = new Schema<TSubscriptionRequest>(
	{
		sellerEmail: { type: String, required: true },
		sellerName: { type: String, required: true },
		planId: { type: String, required: false },
		planTitle: { type: String, required: true },
		price: { type: Number, required: true },
		paymentMethod: { type: String, required: true },
		transactionId: { type: String, required: true, unique: true },
		status: {
			type: String,
			enum: ["pending", "approved", "rejected"],
			default: "pending",
		},

		requestType: { type: String, required: false },
		currentModel: { type: String, required: false },
		reason: { type: String, required: false },
	},
	{ timestamps: true }
);

export const SubscriptionPlan = model<TSubscriptionPlan>(
	"SubscriptionPlan",
	planSchema
);
export const SubscriptionRequest = model<TSubscriptionRequest>(
	"SubscriptionRequest",
	requestSchema
);

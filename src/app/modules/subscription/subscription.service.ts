import { SubscriptionPlan, SubscriptionRequest } from "./subscription.model";
import { TSubscriptionPlan, TSubscriptionRequest } from "./subscription.interface";
import { Seller } from "../seller/seller.model";
import { EMAIL_FROM } from "../../utils/mailer";
import { emailShell, statusPill, kvTable } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";
import config from "../../config";

/** Default sender identity for subscription transaction and status notification emails */
const SUBSCRIPTION_FROM = `"Subscription System" <${EMAIL_FROM}>`;

export const SubscriptionService = {
	/**
	 * Retrieve all subscription plans configured on the platform.
	 * Returns both active and inactive plans for administrative management and storefront display.
	 */
	getAllPlans: async () => {
		return SubscriptionPlan.find({});
	},

	/**
	 * Create a new subscription pricing tier.
	 * Defines validity period, pricing, feature checklist, and marketing badges.
	 */
	createPlan: async (data: TSubscriptionPlan) => {
		return SubscriptionPlan.create(data);
	},

	/**
	 * Submit a new subscription payment request from a seller.
	 * Validates transaction reference uniqueness to prevent duplicate payment claims.
	 * Dispatches an automated email alert to platform administrators for audit and approval.
	 */
	createRequest: async (data: TSubscriptionRequest) => {
		// Verify transaction ID hasn't been submitted previously
		const exists = await SubscriptionRequest.findOne({ transactionId: data.transactionId });
		if (exists) {
			throw new Error("Duplicate transaction ID. Already used.");
		}

		const request = await SubscriptionRequest.create(data);

		const body = `
			<p style="margin:0 0 16px;">A new subscription request has been submitted.</p>
			${kvTable([
				["Seller Name", data.sellerName],
				["Email", data.sellerEmail],
				["Plan ID", data.planId || 'N/A'],
				["Payment Method", data.paymentMethod],
				["Transaction ID", data.transactionId],
			])}
			<p style="margin:16px 0 0;">Please log into the admin panel to approve or reject this request.</p>
		`;

		await NotificationDispatcher.notifyEmail({
			event: "subscription.new-request-admin-alert",
			from: SUBSCRIPTION_FROM,
			to: config.admin_email!,
			subject: "New Subscription Request Received",
			html: emailShell(body, { eyebrow: "Subscriptions", title: "New subscription request" }),
		});

		return request;
	},

	/**
	 * Submit a request to switch from a subscription model to a commission-based monetization model.
	 * Generates a synthetic transaction reference (`COMM-<timestamp>`) and notifies admins.
	 */
	createCommissionRequest: async (data: Pick<TSubscriptionRequest, 'sellerEmail' | 'sellerName' | 'requestType'> & { currentModel: string; reason: string }) => {
		const request = await SubscriptionRequest.create({
			sellerEmail: data.sellerEmail,
			sellerName: data.sellerName,
			planTitle: 'Commission-Based Model',
			price: 0,
			paymentMethod: 'model-switch',
			transactionId: `COMM-${Date.now()}`,
			requestType: data.requestType,
			currentModel: data.currentModel,
			reason: data.reason
		});

		const body = `
			<p style="margin:0 0 16px;">A seller has requested to switch pricing models.</p>
			${kvTable([
				["Name", data.sellerName],
				["Email", data.sellerEmail],
				["Current Model", data.currentModel],
				["Requested", "Commission-Based"],
				["Reason", data.reason],
			])}
		`;

		await NotificationDispatcher.notifyEmail({
			event: "subscription.commission-request-admin-alert",
			from: SUBSCRIPTION_FROM,
			to: config.admin_email!,
			subject: "Commission Model Switch Request",
			html: emailShell(body, { eyebrow: "Subscriptions", title: "Commission model switch request" }),
		});

		return request;
	},

	/**
	 * Retrieve all subscription and model-switch requests submitted by a specific seller.
	 * Returns historical audit trail sorted reverse-chronologically.
	 */
	getRequestsBySeller: async (email: string) => {
		return SubscriptionRequest.find({ sellerEmail: email }).sort({ createdAt: -1 });
	},

	/**
	 * Fetch all pending subscription and model-switch requests awaiting administrative review.
	 */
	getPendingRequests: async () => {
		return SubscriptionRequest.find({ status: "pending" });
	},

	/**
	 * Approve a pending subscription or model-switch request.
	 *
	 * - If approving a switch to commission model:
	 *   1. Requires `commissionPercentage` from admin.
	 *   2. Updates `seller.sellerModel` to 'commission'.
	 *   3. Sets `seller.commissionPercentage` and clears `validTill`.
	 *   4. Dispatches confirmation email to seller with their commission rate.
	 *
	 * - If approving a subscription plan renewal/purchase:
	 *   1. Retrieves the target `SubscriptionPlan` to get validity duration in days.
	 *   2. Computes accumulative validity: if seller's current `validTill` is active,
	 *      adds days onto the future expiration date; otherwise adds days from now.
	 *   3. Dispatches approval email to seller with plan summary and new expiration date.
	 */
	approveRequest: async (requestId: string, commissionPercentage?: number) => {
		const req = await SubscriptionRequest.findById(requestId);
		if (!req) throw new Error("Request not found");

		req.status = "approved";
		await req.save();

		const seller = await Seller.findOne({ userEmail: req.sellerEmail });
		if (!seller) throw new Error("Seller not found");

		// Branch 1: Handling transition to commission-based monetization
		if (req.requestType === 'switch-to-commission') {
			if (!commissionPercentage) throw new Error("Commission percentage is required");

			seller.sellerModel = 'commission';
			seller.commissionPercentage = commissionPercentage;
			seller.validTill = undefined; 
			await seller.save();

			const commissionBody = `
				<p style="margin:0 0 16px;">Hello ${req.sellerName},</p>
				${statusPill('Approved', 'success')}
				<p style="margin:18px 0 0;">Your request to switch to a commission-based model has been approved. You can now start selling with commission-based pricing.</p>
				${kvTable([["Your Commission Rate", `${commissionPercentage}%`]])}
			`;

			await NotificationDispatcher.notifyEmail({
				event: "subscription.commission-approved",
				from: SUBSCRIPTION_FROM,
				to: req.sellerEmail,
				subject: "Commission Model Approved",
				html: emailShell(commissionBody, { eyebrow: 'Subscriptions', title: 'Commission model approved' }),
			});

			return req;
		}

		// Branch 2: Handling standard plan subscription purchase or extension
		const plan = await SubscriptionPlan.findById(req.planId);
		if (!plan) throw new Error("Plan not found");

		const now = new Date();
		// Accumulative validity extension: if existing validity is still in the future, add to it
		const validFrom =
			seller.validTill && new Date(seller.validTill) > now
				? new Date(seller.validTill)
				: now;

		validFrom.setDate(validFrom.getDate() + plan.days);
		seller.validTill = validFrom;
		await seller.save();

		const approvedBody = `
			<p style="margin:0 0 16px;">Hello ${req?.sellerName},</p>
			${statusPill('Approved', 'success')}
			<p style="margin:18px 0 0;">Your subscription request has been approved. Here are your subscription details:</p>
			${kvTable([
				["Plan", plan?.title || ''],
				["Transaction ID", req?.transactionId || ''],
				["Valid Till", seller?.validTill.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) || ''],
			])}
			<p style="margin:16px 0 0;">Thank you for subscribing with Optima Connect!</p>
		`;

		await NotificationDispatcher.notifyEmail({
			event: "subscription.approved",
			from: SUBSCRIPTION_FROM,
			to: req?.sellerEmail,
			subject: "Your Subscription Has Been Approved",
			html: emailShell(approvedBody, { eyebrow: 'Subscriptions', title: 'Subscription approved' }),
		});

		return req;
	},

	/**
	 * Reject a pending subscription or model-switch request.
	 * Marks the request as 'rejected' and sends an email notification to the seller
	 * explaining the outcome and inviting them to reapply with valid payment details.
	 */
	rejectRequest: async (requestId: string) => {
		const req = await SubscriptionRequest.findById(requestId);
		if (!req) throw new Error("Request not found");

		req.status = "rejected";
		await req.save();

		const rejectedBody = `
			<p style="margin:0 0 16px;">Hello ${req?.sellerName},</p>
			${statusPill('Rejected', 'danger')}
			<p style="margin:18px 0 0;">We're sorry, but your subscription request has been rejected.</p>
			${kvTable([["Transaction ID", req?.transactionId || '']])}
			<p style="margin:16px 0 4px;">If you believe this was a mistake or want to try again, please contact support.</p>
			<p style="margin:0;font-size:12px;color:#7A7168;">You may reapply anytime with valid details.</p>
		`;

		await NotificationDispatcher.notifyEmail({
			event: "subscription.rejected",
			from: SUBSCRIPTION_FROM,
			to: req?.sellerEmail,
			subject: "Your Subscription Request Was Rejected",
			html: emailShell(rejectedBody, { eyebrow: 'Subscriptions', title: 'Subscription request rejected' }),
		});

		return req;
	},
};

import { NewsletterSubscriber } from "./newsletter.model";
import { emailShell } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";
import config from "../../config";
import logger from '../../utils/logger';

/**
 * Enrolls an email into the newsletter program:
 * 1. Checks for existing subscriptions to avoid duplicate notifications.
 * 2. Creates the subscriber record with an unguessable 48-char hex unsubscribe token.
 * 3. Asynchronously sends a welcome email containing marketing incentives and a 1-click unsubscribe URL.
 *    Any email dispatch failure is caught and logged without aborting the subscription transaction.
 */
export const subscribeToNewsletter = async (email: string) => {
	const existingSubscriber = await NewsletterSubscriber.findOne({ email });
	if (existingSubscriber) {
		throw new Error("You are already subscribed to the newsletter!");
	}

	const subscriber = await NewsletterSubscriber.create({ email });

	const unsubscribeLink = `${config.domain_url}/unsubscribe?token=${subscriber.unsubscribeToken}`;
	NotificationDispatcher.notifyEmail({
		event: 'newsletter.subscribed',
		to: email,
		subject: "You're Subscribed to Optima Connect!",
		html: emailShell(
			`
				<p style="margin:0 0 16px;">Thanks for subscribing! You'll now get updates on new products, deals, and offers from Optima Connect.</p>
				<p style="margin:0;font-size:12px;color:#7A7168;">Didn't mean to subscribe? <a href="${unsubscribeLink}" style="color:#7A7168;">Unsubscribe here</a>.</p>
			`,
			{ eyebrow: 'Newsletter', title: "You're subscribed!" }
		),
	}).catch((err) => logger.error('Newsletter subscribe email failed:', err?.message));

	return subscriber;
};

/**
 * Processes an unsubscription request using a cryptographic token:
 * 1. Locates and immediately deletes the subscriber matching the provided token.
 * 2. Dispatches a final unsubscription confirmation email to reassure the user.
 * 3. Throws an error if the token does not match any active subscription.
 */
export const unsubscribeFromNewsletter = async (token: string) => {
	const subscriber = await NewsletterSubscriber.findOneAndDelete({ unsubscribeToken: token });
	if (!subscriber) {
		throw new Error("Invalid or expired unsubscribe link");
	}

	NotificationDispatcher.notifyEmail({
		event: 'newsletter.unsubscribed',
		to: subscriber.email,
		subject: "You've Been Unsubscribed",
		html: emailShell(
			`<p style="margin:0;">You've been unsubscribed from the Optima Connect newsletter. You won't receive any more updates from us.</p>`,
			{ eyebrow: 'Newsletter', title: "You're unsubscribed" }
		),
	}).catch((err) => logger.error('Newsletter unsubscribe email failed:', err?.message));

	return subscriber;
};

/**
 * Returns all active newsletter subscribers in reverse chronological order.
 */
export const getAllSubscribers = async () => {
	return await NewsletterSubscriber.find().sort({ subscribedAt: -1 });
};

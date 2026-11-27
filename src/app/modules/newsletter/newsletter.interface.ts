/**
 * Newsletter subscriber record.
 * Stores subscriber contact information, promotional incentive eligibility,
 * and an unguessable cryptographic token for CAN-SPAM compliant 1-click unsubscriptions.
 */
export interface INewsletterSubscriber {
	/** Unique email address of the subscriber */
	email: string;
	/** Timestamp when the user opted into marketing communications */
	subscribedAt: Date;
	/** Tracks whether the user has redeemed their welcome discount coupon */
	isFirstOrderDiscountAvailable: boolean;
	/** Secure 48-char hex token embedded in email footers for instant unsubscribe */
	unsubscribeToken: string;
}

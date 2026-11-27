/**
 * Subscription Plan data contract for multi-vendor platform monetization.
 * Defines pricing tiers, validity duration, feature highlights, and merchandising badges.
 */
export type TSubscriptionPlan = {
	/** Unique MongoDB document identifier */
	_id?: string;

	/** Name or tier label of the plan (e.g. 'Gold Annual', 'Starter Monthly') */
	title: string;

	/** Number of active store validity days granted upon approval */
	days: number;

	/** Subscription fee in platform currency */
	price: number;

	/** Optional marketing summary or description of the plan */
	description?: string;

	/** Bullet points detailing merchant benefits (e.g. 'Unlimited products', 'Priority support') */
	features?: string[];

	/** Highlighting flag to mark the plan as 'Most Popular' */
	popular?: boolean;

	/** Highlighting flag to mark the plan as 'Hot Deal' */
	hot?: boolean;

	/** UI color token for marketing badge pill (e.g. 'orange', 'blue', 'red') */
	badgeColor?: string; 

	/** Whether the plan is actively available for purchase on the seller portal */
	isActive?: boolean;

	/** Timestamp when the plan was created */
	createdAt?: Date;

	/** Timestamp when the plan was last updated */
	updatedAt?: Date;
};

/**
 * Subscription or Model-Switch Request data contract.
 * Represents a seller's payment submission or pricing tier modification request awaiting administrative audit.
 */
export type TSubscriptionRequest = {
	/** Unique MongoDB document identifier */
	_id?: string;

	/** Registered email of the applicant seller */
	sellerEmail: string;

	/** Display or legal name of the applicant seller */
	sellerName: string;

	/** ID of the requested subscription plan (null if model-switch) */
	planId?: string;

	/** Title of the requested subscription plan or target model description */
	planTitle: string;

	/** Total payment amount submitted */
	price: number;

	/** Payment gateway or manual transfer method used (e.g., 'bKash', 'Nagad', 'Rocket', 'Bank Transfer') */
	paymentMethod: 'bKash' | 'Nagad' | 'Rocket' | string;

	/** Unique bank or mobile money transaction reference ID for payment verification */
	transactionId: string;

	/** Current approval status of the subscription request */
	status: 'pending' | 'approved' | 'rejected';

	/** Timestamp when the request was submitted */
	createdAt?: Date;

	/** Optional request classifier (e.g., 'switch-to-commission') */
	requestType?: string;

	/** Current monetization model of the seller prior to this request */
	currentModel?: string;

	/** Seller explanation or justification for switching pricing models */
	reason?: string;
};

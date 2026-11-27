/**
 * TSellerProfile: Data contract representing a registered merchant/vendor on Optima Connect.
 * Encapsulates store branding, contact details, physical warehouse dispatch addresses,
 * statutory tax credentials (GSTIN, PAN, CIN), platform monetization models, and validity periods.
 */
export type TSellerProfile = {
	/** Role metadata for role-based access validation */
	role: unknown;
	/** Primary unique email address linking this profile to the authenticated User account */
	userEmail: string;

	/** Expiration timestamp for seller's active membership or free onboarding trial period */
	validTill?: Date;
	/** Administrative kill-switch flag; when true, seller cannot list or sell products */
	isBlocked?: boolean;
	/** Current operational status of the merchant storefront */
	status?: 'active' | 'blocked' | 'inactive';

	/** Timestamp recording when the last expiration reminder email/alert was dispatched */
	validityWarningSentAt?: Date;

	/** Platform monetization model: fixed monthly/annual subscription vs per-sale percentage commission */
	sellerModel?: 'subscription' | 'commission';
	/** Current platform commission rate percentage (0 to 100) charged on completed sales */
	commissionPercentage?: number;

	/** Chronological audit log of all commission percentage changes, effective dates, and admin reasons */
	commissionHistory?: Array<{
		/** The commission rate percentage applied */
		percentage: number;
		/** The timestamp from which this rate became effective */
		effectiveDate: Date;
		/** Email or identifier of the administrator who modified the rate */
		changedBy?: string; 
		/** Administrative justification for rate adjustment */
		reason?: string;
	}>;

	/** Registered warehouse nickname configured in Shiprocket for automated courier pickups */
	shiprocketPickupLocation?: string;

	/** Merchant storefront branding, public business identity, and physical operational address */
	brand: {
		/** Public business / trading brand name */
		name: string;
		/** Unique SEO-friendly URL slug (e.g. 'tata-steel-distributors') */
		slug: string;
		/** Public URL or managed media link for brand logo */
		logo: string;
		/** Public URL or managed media link for storefront hero banner */
		banner: string;
		/** Short marketing tagline or value proposition */
		tagline: string;
		/** Full merchant overview, capabilities, and industrial product focus */
		description: string;
		/** Official primary contact phone number (normalized to E.164) */
		phone: string;
		/** Customer support WhatsApp communication number (normalized to E.164) */
		whatsapp: string;
		/** Physical warehouse and billing headquarters address */
		address: {
			companyName: string;
			contactPerson: string;
			streetAddress: string;
			city: string;
			state: string;
			postalCode: string;
		};

		/** Social media marketing profiles */
		socialLinks: {
			facebook?: string;
			instagram?: string;
		};

		/** Indian Goods and Services Tax Identification Number (15-character GSTIN) */
		gstin?: string;
		/** Permanent Account Number for corporate tax filing in India */
		pan?: string;
		/** Corporate Identification Number issued by Registrar of Companies (ROC) */
		cin?: string;

		/** Overall aggregated customer review rating across all merchant products */
		rating?: number;
		/** Total count of customer reviews received across all merchant products */
		totalReviews?: number;
		/** Verification badge status indicating verified business credentials */
		verified?: boolean;
		/** Timestamp when the seller profile was created */
		joinedAt?: Date;
	};
};


import { USER_ROLE } from "./user.constants";

/**
 * TBillingAddress
 * 
 * Represents the official physical and statutory billing address used
 * for tax invoice generation on retail and B2B commercial purchases.
 */
export type TBillingAddress = {
	name: string;
	address: string;
	city: string;
	state: string;
	pincode: string;
	phone: string;
};

/**
 * TUserRole
 * 
 * Union type representing all valid user roles in the system
 * ('admin' | 'user' | 'seller' | 'marketing').
 */
export type TUserRole = keyof typeof USER_ROLE;

/**
 * TUser
 * 
 * Core platform user account entity representing buyers, vendors, marketing
 * specialists, and platform administrators.
 */
export type TUser = {
	/** Full display name of the account holder */
	name: string;

	/** Unique, lowercase verified email address used for sign-in and transactional communications */
	email: string;

	/** Bcrypt password hash (omitted for social OAuth sign-ins) */
	password?: string | undefined;

	/** Primary E.164 formatted contact phone number */
	phone: string;

	/** Role determining system permissions and API authorization barriers */
	role: TUserRole;

	/** Unique identifier assigned by Google Identity Services when registered via OAuth */
	googleId?: string;

	/** Indicates whether the user has successfully clicked their email verification link */
	isEmailVerified?: boolean; 

	/** Indicates whether the user has successfully validated their phone via SMS OTP */
	isPhoneVerified?: boolean; 

	/** Temporary 6-digit numeric OTP code for phone number verification */
	phoneOTP?: string;

	/** Default physical shipping address text */
	address?: string;

	/** Optional gender demographic classification */
	gender?: 'male' | 'female';

	/** ISO 3166-1 alpha-2 tax jurisdiction code (defaults to 'IN' for India) */
	taxRegion?: string;

	/** Timestamp of most recent client heartbeat ping for live user presence detection */
	lastActiveAt?: Date;

	/** Truncated client user-agent string captured during the latest heartbeat */
	lastActiveDevice?: string;

	/** 15-character Indian Goods and Services Tax Identification Number for B2B accounts */
	gstin?: string;

	/** 10-character Indian Permanent Account Number for corporate tax validation */
	pan?: string;

	/** 21-character Corporate Identity Number for registered Indian companies */
	cin?: string;

	/** Operating trade name of the registered commercial entity */
	companyName?: string;

	/** Official registered legal business name corresponding to PAN / GSTIN records */
	legalName?: string;

	/** Structured statutory billing address for Indian GST tax invoice generation */
	billingAddress?: {
		name: string;
		address: string;
		city: string;
		state: string;
		pincode: string;
		phone: string;
	};

	/** Expiration timestamp for active login/registration phone OTP */
	otpExpiry?: Date;

	/** Number of consecutive failed phone OTP attempts entered by the user */
	otpAttempts?: number;

	/** Cooldown lockout timestamp blocking further OTP attempts after repeated failures */
	otpLockedUntil?: Date;

	/** Timestamp of when the latest phone OTP SMS dispatch was initiated */
	otpLastSentAt?: Date;

	/** Temporary 6-digit verification code for sensitive self-service mutations (e.g., phone change) */
	actionOtp?: string;

	/** Identifier of the sensitive action requiring OTP authorization (e.g., 'phone-change') */
	actionOtpPurpose?: string;

	/** Expiration timestamp for the pending action OTP */
	actionOtpExpiry?: Date;

	/** Number of failed verification attempts recorded for the action OTP */
	actionOtpAttempts?: number;

	/** Lockout expiry timestamp triggered when action OTP attempts exceed threshold */
	actionOtpLockedUntil?: Date;

	/** Rate-limiting timestamp of the latest action OTP SMS dispatch */
	actionOtpLastSentAt?: Date;

	/** Unconfirmed new phone number held in staging while awaiting OTP verification */
	pendingPhone?: string; 

	/** Temporary timestamp window during which Cash-on-Delivery checkout is pre-authorized */
	codOtpConfirmedUntil?: Date;

	/** Secure cryptographic token used to validate password reset requests */
	resetPasswordToken?: string;

	/** Expiration timestamp for the active password reset token */
	resetPasswordExpiry?: Date;

	/** Cryptographic token sent via email for unverified account confirmation */
	emailVerificationToken?: string;

	/** Expiration timestamp for the active email verification link */
	emailVerificationExpiry?: Date;

	/** Whitelist of active JWT refresh tokens allowing multi-device session management */
	refreshTokens?: string[];

	/** Timestamp when the account was registered */
	createdAt?: Date;

	/** Timestamp when the account was last updated */
	updatedAt?: Date;
};
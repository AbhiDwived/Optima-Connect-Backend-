
import mongoose, { Schema, Document, Types } from 'mongoose';

/**
 * ISellerRequest: Interface representing a buyer/user's formal application
 * to become an approved vendor/merchant on Optima Connect.
 * Captures the applicant's business focus, verified contact phone, and review status.
 */
interface ISellerRequest extends Document {
	/** Reference to the registered User applying for seller onboarding privileges */
	user: Types.ObjectId; 
	/** Current review decision lifecycle state */
	status: 'pending' | 'approved' | 'rejected';
	/** The category or industrial niche the vendor intends to sell (e.g. 'Safety Equipment', 'Hydraulics') */
	productType: string; 
	/** Verified primary mobile number for operational and dispatch coordination (E.164) */
	phone: string; 
	/** Registered business or enterprise legal trade name */
	company: string; 
	/** Indian Goods and Services Tax Identification Number (GSTIN) or registration details */
	gstDetails: string; 
	/** Applicant's extra notes, manufacturing capabilities, or catalog volume details */
	additionalInfo?: string; 
	/** Contact email address of the applicant */
	email: string;
	/** Timestamp when the seller application was submitted */
	createdAt: Date;
	/** Timestamp when the application status was last updated */
	updatedAt: Date;
}

/**
 * SellerRequestSchema: Mongoose schema definition for seller onboarding applications.
 * Tracks application lifecycle transitions ('pending' -> 'approved' / 'rejected')
 * and maintains audit timestamps for administrative review tracking.
 */
const SellerRequestSchema: Schema = new Schema(
	{
		// Foreign key to User account; required to associate approved privileges
		user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
		// Application state machine: 'pending' (default) -> 'approved' | 'rejected'
		status: {
			type: String,
			enum: ['pending', 'approved', 'rejected'],
			default: 'pending',
		},
		// Contact email snapshot for transactional notifications
		email: { type: String },
		// Intended catalog category or product focus
		productType: { type: String, required: true },
		// Contact phone number normalized to E.164
		phone: { type: String, required: true },
		// Enterprise legal entity name (required)
		company: { type: String, required: true, trim: true },
		// Indian Goods and Services Tax Identification Number (GSTIN) (required)
		gstDetails: { type: String, required: true, trim: true },
		// Additional merchant documentation, product descriptions, or background
		additionalInfo: { type: String },
	},
	{
		timestamps: true, // Automatically records createdAt and updatedAt
	}
);

const SellerRequest = mongoose.model<ISellerRequest>('SellerRequest', SellerRequestSchema);

export { SellerRequest, ISellerRequest };


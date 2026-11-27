
import { Schema, model } from 'mongoose';
import { JsonTransformRet } from '../../utils/jsonTransform';
import { TUser } from './user.interface';
import config from '../../config';
import { USER_ROLE } from './user.constants';
import bcrypt from 'bcryptjs';

/**
 * User Mongoose Schema
 * 
 * Defines persistence schema, validation constraints, privacy projections,
 * and security middleware for platform user accounts.
 * 
 * Security Protections:
 * 1. `select: false` on Sensitive Fields:
 *    Password hash, OTPs, verification tokens, refresh tokens, and lockout timestamps
 *    are excluded by default from query results to prevent accidental leakage in API responses.
 * 2. Conditional Phone Requirement:
 *    Native registration mandates a valid phone number, whereas Google OAuth users are
 *    permitted to register without one initially (`!this.googleId`).
 * 3. Sparse Unique Indexes:
 *    `googleId` has a sparse unique index allowing multiple native users with null values
 *    while enforcing strict uniqueness for OAuth accounts.
 * 4. Presence Tracking Index:
 *    `lastActiveAt` is indexed to power real-time online user queries and sliding-window
 *    presence filters efficiently.
 */
const userSchema = new Schema<TUser>(
	{
		name: { type: String, required: true },
		email: { type: String, required: true, unique: true },
		password: { type: String, required: false, select: false },
		phone: { type: String, required: function (this: { googleId?: string }): boolean { return !this.googleId; } },
		role: { type: String, required: true, enum: Object.keys(USER_ROLE) },
		googleId: { type: String, unique: true, sparse: true },
		isEmailVerified: { type: Boolean, default: false },
		isPhoneVerified: { type: Boolean, default: false },
		phoneOTP: { type: String, select: false },
		gender: { type: String, enum: ['male', 'female'] },
		address: { type: String },
		taxRegion: { type: String, default: "IN" },
		lastActiveAt: { type: Date, index: true },
		lastActiveDevice: { type: String },

		gstin: { type: String },
		pan: { type: String },
		cin: { type: String },
		companyName: { type: String },
		legalName: { type: String },
		billingAddress: {
			name: { type: String },
			address: { type: String },
			city: { type: String },
			state: { type: String },
			pincode: { type: String },
			phone: { type: String }
		},
		otpExpiry: { type: Date, select: false },
		otpAttempts: { type: Number, default: 0, select: false },
		otpLockedUntil: { type: Date, select: false },
		otpLastSentAt: { type: Date, select: false },
		actionOtp: { type: String, select: false },
		actionOtpPurpose: { type: String, select: false },
		actionOtpExpiry: { type: Date, select: false },
		actionOtpAttempts: { type: Number, default: 0, select: false },
		actionOtpLockedUntil: { type: Date, select: false },
		actionOtpLastSentAt: { type: Date, select: false },
		pendingPhone: { type: String, select: false },
		codOtpConfirmedUntil: { type: Date, select: false },
		resetPasswordToken: { type: String, select: false },
		resetPasswordExpiry: { type: Date, select: false },
		emailVerificationToken: { type: String, select: false },
		emailVerificationExpiry: { type: Date, select: false },
		refreshTokens: { type: [String], default: [], select: false },
	},
	{
		timestamps: true,
		toJSON: {
			/**
			 * Serialization Transform
			 * Strips internal version keys and explicit password references before JSON serialization,
			 * delivering a clean, predictable API response object.
			 */
			transform(doc, ret: JsonTransformRet) {
				ret.password = undefined;
				delete ret.__v;

				const createdAt = doc.createdAt || (doc._id ? new Date(parseInt(doc._id.toString().substring(0, 8), 16) * 1000) : undefined);
				const updatedAt = doc.updatedAt || createdAt;

				const orderedRet = {
					_id: doc._id,
					name: doc.name,
					email: doc.email,
					phone: doc.phone,
					gender: doc.gender,
					address: doc.address,
					taxRegion: doc.taxRegion,
					lastActiveAt: doc.lastActiveAt,
					lastActiveDevice: doc.lastActiveDevice,
					gstin: doc.gstin,
					pan: doc.pan,
					cin: doc.cin,
					companyName: doc.companyName,
					legalName: doc.legalName,
					billingAddress: doc.billingAddress,
					role: doc.role,
					isEmailVerified: doc.isEmailVerified,
					isPhoneVerified: doc.isPhoneVerified,
					createdAt,
					updatedAt,
				};
				return orderedRet;
			},
		},
	}
);

/**
 * Pre-Save Middleware: Password Hashing
 * 
 * Automatically intercepts document saves and hashes plain-text passwords using
 * bcrypt with the configured salt rounds. Only triggers when the password property
 * has been modified, avoiding redundant re-hashing on regular profile updates.
 */
userSchema.pre('save', async function (next) {
	if (this.isModified('password') && this.password) {
		this.password = await bcrypt.hash(this.password, Number(config.bcrypt_salt_rounds));
	}
	next();
});

/**
 * Post-Save Middleware: In-Memory Password Sanitization
 * 
 * Immediately clears the hashed password from the in-memory document instance after
 * saving to prevent inadvertent leakage down the service call stack.
 */
userSchema.post('save', function (doc, next) {
	doc.password = '';  
	next();
});

export const User = model<TUser>('User', userSchema);

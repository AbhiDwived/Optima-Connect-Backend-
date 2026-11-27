import { z } from 'zod';
import { USER_ROLE } from './user.constants';

/**
 * Zod Schema: UserValidationSchema
 * 
 * Validates request payload for creating or registering a new platform user.
 * Ensures proper string lengths, trimmed white spaces, valid email formatting,
 * and recognized platform roles.
 */
const UserValidationSchema = z.object({
	body: z.object({
		name: z.string().min(1, { message: 'Name is required' }).trim(),
		email: z.string().email({ message: 'Invalid email address' }).trim(),
		password: z.string().min(1, { message: 'Password is required' }).trim(),
		phone: z.string().min(1, { message: 'Phone number is required' }).trim(),
		address: z.string().trim().optional(),
		role: z.nativeEnum(USER_ROLE, {
			message: "Role must be one of 'admin', 'user', 'seller', or 'marketing'",
		}),
	}),
});

/**
 * Zod Schema: UpdateProfileValidationSchema
 * 
 * Validates request body for user self-service profile updates (`PATCH /api/v1/user/me`).
 * 
 * Security Guardrail:
 * Sensitive fields (such as `role`, `email`, `phone`, `password`, and verification flags)
 * are excluded from this schema to protect against privilege escalation and account hijacking.
 * Phone number changes must proceed through the dedicated 2FA OTP flow instead.
 */
const UpdateProfileValidationSchema = z.object({
	body: z.object({
		name: z.string().trim().optional(),
		gender: z.enum(['male', 'female']).optional(),
		address: z.string().trim().optional(),
		gstin: z.string().trim().optional(),
		pan: z.string().trim().optional(),
		cin: z.string().trim().optional(),
		companyName: z.string().trim().optional(),
		legalName: z.string().trim().optional(),
		billingAddress: z.object({
			name: z.string().trim().optional(),
			address: z.string().trim().optional(),
			city: z.string().trim().optional(),
			state: z.string().trim().optional(),
			pincode: z.string().trim().optional(),
			phone: z.string().trim().optional(),
		}).optional(),
	}),
});

/**
 * Zod Schema: RequestPhoneChangeValidationSchema
 * 
 * Validates the initial stage of the phone number change flow.
 * Requires a minimum 10-digit phone number string before normalizing to E.164.
 */
const RequestPhoneChangeValidationSchema = z.object({
	body: z.object({
		newPhone: z.string().min(10, 'A valid phone number is required'),
	}),
});

/**
 * Zod Schema: ConfirmPhoneChangeValidationSchema
 * 
 * Validates the confirmation stage of the phone number change flow.
 * Requires an exact 6-digit numeric OTP code received via SMS on the new phone.
 */
const ConfirmPhoneChangeValidationSchema = z.object({
	body: z.object({
		otp: z.string().length(6, 'OTP must be 6 digits'),
	}),
});

export const UserValidation = {
	UserValidationSchema,
	UpdateProfileValidationSchema,
	RequestPhoneChangeValidationSchema,
	ConfirmPhoneChangeValidationSchema,
};


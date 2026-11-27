import { z } from 'zod';

// Validates user registration fields (name, email, 6+ character password, and 10+ digit phone)
const signupValidationSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'Name is required'),
    email: z.string().email('Invalid email format'),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    phone: z.string().min(10, 'Phone number must be at least 10 digits'),
  }),
});

// Ensures the user provides a password and at least one login identifier (email or phone)
const loginValidationSchema = z.object({
  body: z.object({
    email: z.string().email().optional(),
    phone: z.string().optional(),
    password: z.string().min(1, 'Password is required'),
  }).refine(data => data.email || data.phone, {
    message: 'Either email or phone is required',
  }),
});

// Validates phone number and exact 6-digit OTP during account verification
const verifyOTPValidationSchema = z.object({
  body: z.object({
    phone: z.string().min(10, 'Phone number is required'),
    otp: z.string().length(6, 'OTP must be 6 digits'),
  }),
});

// Validates phone number for sending a new OTP
const resendOTPValidationSchema = z.object({
  body: z.object({
    phone: z.string().min(10, 'Phone number is required'),
  }),
});

// Checks that user provided either email or phone to receive password reset instructions
const forgotPasswordValidationSchema = z.object({
  body: z.object({
    email: z.string().email().optional(),
    phone: z.string().optional(),
  }).refine(data => data.email || data.phone, {
    message: 'Either email or phone is required',
  }),
});

// Validates reset token and enforces a minimum 6-character new password
const resetPasswordValidationSchema = z.object({
  body: z.object({
    token: z.string().min(1, 'Reset token is required'),
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
  }),
});

// Validates phone number, 6-digit OTP, and new password when resetting password by phone
const resetPasswordViaPhoneOtpValidationSchema = z.object({
  body: z.object({
    phone: z.string().min(10, 'Phone number is required'),
    otp: z.string().length(6, 'OTP must be 6 digits'),
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
  }),
});

// Validates the email verification token sent in the confirmation link
const confirmEmailVerificationValidationSchema = z.object({
  body: z.object({
    token: z.string().min(1, 'Verification token is required'),
  }),
});

export const AuthValidation = {
  signupValidationSchema,
  loginValidationSchema,
  verifyOTPValidationSchema,
  resendOTPValidationSchema,
  forgotPasswordValidationSchema,
  resetPasswordValidationSchema,
  resetPasswordViaPhoneOtpValidationSchema,
  confirmEmailVerificationValidationSchema,
};
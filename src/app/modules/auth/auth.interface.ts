// Data required when a user logs in using email or phone with password
export type TLoginUser = {
	email?: string;
	phone?: string;
	password: string;
};

// Data required to request a password reset via email link or phone OTP
export type TForgotPassword = {
	email?: string;
	phone?: string;
};

// Data required to reset password using an email reset token
export type TResetPassword = {
	token: string;
	newPassword: string;
};

// Data required to verify a phone number using a 6-digit OTP
export type TVerifyOTP = {
	phone: string;
	otp: string;
};

// Data required to request a new OTP for a phone number
export type TResendOTP = {
	phone: string;
};
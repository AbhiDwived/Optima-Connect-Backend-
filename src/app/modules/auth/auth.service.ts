import httpStatus from 'http-status';
import { TLoginUser, TForgotPassword, TResetPassword, TVerifyOTP, TResendOTP } from './auth.interface';
import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import config from '../../config';
import AppError from '../../errors/AppError';
import { TUser } from '../user/user.interface';
import { User } from '../user/user.model';
import { isPasswordMatched } from './auth.util';
import { generateOTP, generateResetToken, hashOTP, sendResetPasswordEmail, sendVerificationEmail } from '../../utils/otp';
import { normalizePhoneE164 } from '../../utils/phone';
import { NotificationDispatcher } from '../../notifications/notificationService';
import { emailShell } from '../../utils/emailLayout';
import crypto from 'crypto';
import { OAuth2Client } from 'google-auth-library';
import logger from '../../utils/logger';

// Security configuration: OTP lifetime (30 mins), resend cooldown (60 secs), attempt limit (5), lockout duration (15 mins)
const OTP_EXPIRY_MS = 30 * 60 * 1000; 
const OTP_RESEND_COOLDOWN_MS = 60 * 1000; 
const OTP_MAX_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 15 * 60 * 1000; 

// Prevents spamming SMS gateways by enforcing a 60-second wait between OTP requests
const assertOtpCooldownOk = (otpLastSentAt?: Date | null) => {
	if (!otpLastSentAt) return;
	const elapsed = Date.now() - new Date(otpLastSentAt).getTime();
	if (elapsed < OTP_RESEND_COOLDOWN_MS) {
		const waitSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
		throw new AppError(httpStatus.TOO_MANY_REQUESTS, `Please wait ${waitSeconds}s before requesting another OTP`);
	}
};

// Logs in or creates a new user from Google OAuth profile data, and returns JWT tokens
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const googleLogin = async (googleProfile: any) => {
	try {
		const existingUser = await User.findOne({ email: googleProfile.email });

		if (existingUser) {
			await User.updateOne(
				{ _id: existingUser._id },
				{ $set: { lastActiveAt: new Date() } }
			);
			return {
				user: existingUser,
				accessToken: generateAccessToken(existingUser),
				refreshToken: generateRefreshToken(existingUser),
			};
		}

		const newUser = await User.create({
			name: googleProfile.name,
			email: googleProfile.email,
			phone: googleProfile.phone || undefined,
			address: googleProfile.address || undefined,
			role: "user", // Default role
			googleId: googleProfile.id,
			lastActiveAt: new Date(),
		});

		return {
			user: newUser,
			accessToken: generateAccessToken(newUser),
			refreshToken: generateRefreshToken(newUser),
		};
	} catch  {
		throw new AppError(httpStatus.INTERNAL_SERVER_ERROR, 'Google login failed');
	}
};

// Generates a short-lived access JWT containing user email, role, and a unique jti ID
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const generateAccessToken = (user: any) => {
	const jwtPayload = {
		email: user.email,
		role: user.role,
		jti: crypto.randomUUID(),
	};
	return jwt.sign(jwtPayload, config.jwt_access_secret as string, {
		expiresIn: config.jwt_access_expires_in as SignOptions['expiresIn'],
	});
};

// Generates a long-lived refresh JWT used to obtain new access tokens without re-logging in
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const generateRefreshToken = (user: any) => {
	const jwtPayload = {
		email: user.email,
		role: user.role,
		jti: crypto.randomUUID(),
	};
	return jwt.sign(jwtPayload, config.jwt_refresh_secret as string, {
		expiresIn: config.jwt_refresh_expires_in as SignOptions['expiresIn'],
	});
};

// Registers a new user with default 'user' role and dispatches verification OTP to phone and email.
// If an unverified user already exists with this phone/email, it updates details and resends OTP.
const signup = async (payload: TUser) => {
	const existingUser = await User.findOne({
		$or: [{ email: payload.email }, { phone: payload.phone }]
	}).select('+password +phoneOTP +otpExpiry +otpLastSentAt');

	if (existingUser) {

		if (existingUser.isPhoneVerified) {
			throw new AppError(httpStatus.CONFLICT, 'User already exists with this email or phone');
		}
		// Only the SAME pending identity (same email AND phone) may retry signup and resend its OTP.
		// A different email/phone combination that collides with a pending registration is rejected,
		// so an unverified account cannot be silently taken over by a later signer.
		const samePendingIdentity = existingUser.email === payload.email && existingUser.phone === payload.phone;
		if (!samePendingIdentity) {
			throw new AppError(httpStatus.CONFLICT, 'An account with this email or phone is already pending verification. Please verify it or sign in.');
		}
		assertOtpCooldownOk(existingUser.otpLastSentAt);

		const phoneOTP = generateOTP();
		existingUser.name = payload.name;
		existingUser.email = payload.email;
		existingUser.phone = payload.phone;
		existingUser.password = payload.password;
		existingUser.address = payload.address;
		existingUser.phoneOTP = hashOTP(phoneOTP);
		existingUser.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
		existingUser.otpAttempts = 0;
		existingUser.otpLockedUntil = undefined;
		existingUser.otpLastSentAt = new Date();
		await existingUser.save();

		const formattedPhone = normalizePhoneE164(payload.phone);
		const [{ success: smsDelivered }, { success: emailDelivered }] = await Promise.all([
			NotificationDispatcher.dispatch({
				event: 'auth.signup-otp',
				channel: 'sms',
				recipientId: existingUser._id.toString(),
				recipientContact: formattedPhone,
				templateId: 'auth.signup-otp',
				variables: { otp: phoneOTP },
			}),
			NotificationDispatcher.dispatch({
				event: 'auth.signup-otp',
				channel: 'email',
				recipientId: existingUser._id.toString(),
				recipientContact: existingUser.email,
				templateId: 'auth.signup-otp',
				variables: { otp: phoneOTP },
			}),
		]);
		return { message: 'User registered. Please verify your account with the OTP sent to your phone and email.', smsDelivered, emailDelivered };
	}

	if (payload.role && ['seller', 'admin', 'marketing'].includes(payload.role)) {
		throw new AppError(httpStatus.FORBIDDEN, 'You are not allowed to signup as seller, admin, or marketing');
	}

	const phoneOTP = generateOTP();
	const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);

	const newUser = await User.create({
		...payload,
		role: 'user',
		phoneOTP: hashOTP(phoneOTP),
		otpExpiry,
		otpLastSentAt: new Date(),
		isPhoneVerified: false,
	});

	const formattedPhone = normalizePhoneE164(payload.phone);
	const [{ success: smsDelivered }, { success: emailDelivered }] = await Promise.all([
		NotificationDispatcher.dispatch({
			event: 'auth.signup-otp',
			channel: 'sms',
			recipientId: newUser._id.toString(),
			recipientContact: formattedPhone,
			templateId: 'auth.signup-otp',
			variables: { otp: phoneOTP },
		}),
		NotificationDispatcher.dispatch({
			event: 'auth.signup-otp',
			channel: 'email',
			recipientId: newUser._id.toString(),
			recipientContact: newUser.email,
			templateId: 'auth.signup-otp',
			variables: { otp: phoneOTP },
		}),
	]);

	return { message: 'User registered. Please verify your account with the OTP sent to your phone and email.', smsDelivered, emailDelivered };
};

// Authenticates user by email/phone and password, verifies phone status, and saves refresh token in user document
const login = async (payload: TLoginUser) => {
	if (!payload.email && !payload.phone) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Email or phone is required');
	}

	const query = payload.email
		? { email: payload.email.toLowerCase().trim() }
		: { phone: payload.phone?.trim() };
	const user = await User.findOne(query).select('+password +refreshTokens');

	if (!user) {
		throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid credentials');
	}

	if (!user.isPhoneVerified) {
		throw new AppError(httpStatus.UNAUTHORIZED, 'Please verify your phone number first', { phone: user.phone });
	}

	if (!user.password || !(await isPasswordMatched(payload.password, user.password))) {
		throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid credentials');
	}

	const accessToken = generateAccessToken(user);
	const refreshToken = generateRefreshToken(user);

	await User.updateOne(
		{ _id: user._id },
		{ 
			$push: { refreshTokens: refreshToken },
			$set: { lastActiveAt: new Date() }
		}
	);

	return {
		accessToken,
		refreshToken,
		user,
	};
};

// Verifies phone OTP against the stored hash, enforces 5-attempt limit with 15-minute lockout, and triggers welcome email
const verifyOTP = async (payload: TVerifyOTP) => {
	const user = await User.findOne({ phone: payload.phone }).select('+phoneOTP +otpExpiry +otpAttempts +otpLockedUntil');

	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, 'User not found');
	}

	if (user.otpLockedUntil && user.otpLockedUntil > new Date()) {
		const waitMinutes = Math.ceil((user.otpLockedUntil.getTime() - Date.now()) / 60000);
		throw new AppError(httpStatus.TOO_MANY_REQUESTS, `Too many failed attempts. Try again in ${waitMinutes} minute(s).`);
	}

	if (!user.otpExpiry || user.otpExpiry < new Date()) {
		throw new AppError(httpStatus.BAD_REQUEST, 'OTP expired');
	}

	if (user.phoneOTP !== hashOTP(payload.otp)) {
		user.otpAttempts = (user.otpAttempts || 0) + 1;
		if (user.otpAttempts >= OTP_MAX_ATTEMPTS) {
			user.otpLockedUntil = new Date(Date.now() + OTP_LOCKOUT_MS);
		}
		await user.save();
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid OTP');
	}

	user.isPhoneVerified = true;
	user.phoneOTP = undefined;
	user.otpExpiry = undefined;
	user.otpAttempts = 0;
	user.otpLockedUntil = undefined;
	await user.save();

	const welcomeBody = `
		<p style="margin:0 0 16px;">Hi ${user.name}, your account is verified and ready to go.</p>
		<p style="margin:0;">Start exploring Optima Connect's marketplace for tools, hardware, and industrial supplies.</p>
	`;
	NotificationDispatcher.notifyEmail({
		event: 'auth.welcome',
		to: user.email,
		subject: 'Welcome to Optima Connect!',
		html: emailShell(welcomeBody, { eyebrow: 'Welcome', title: `You're all set, ${user.name}` }),
	}).catch((err) => logger.error('Welcome email failed:', err?.message));

	return { message: 'OTP verified successfully' };
};

// Generates a new OTP, verifies 60-second cooldown, and dispatches to phone and email
const resendOTP = async (payload: TResendOTP) => {
	const user = await User.findOne({ phone: payload.phone }).select('+otpLastSentAt');

	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, 'User not found');
	}

	assertOtpCooldownOk(user.otpLastSentAt);

	const otp = generateOTP();
	user.phoneOTP = hashOTP(otp);
	user.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
	user.otpAttempts = 0;
	user.otpLockedUntil = undefined;
	user.otpLastSentAt = new Date();
	await user.save();

	const formattedPhone = normalizePhoneE164(payload.phone);
	const [{ success: smsDelivered, error: smsError }, { success: emailDelivered }] = await Promise.all([
		NotificationDispatcher.dispatch({
			event: 'auth.resend-otp',
			channel: 'sms',
			recipientId: user._id.toString(),
			recipientContact: formattedPhone,
			templateId: 'auth.resend-otp',
			variables: { otp },
		}),
		NotificationDispatcher.dispatch({
			event: 'auth.resend-otp',
			channel: 'email',
			recipientId: user._id.toString(),
			recipientContact: user.email,
			templateId: 'auth.resend-otp',
			variables: { otp },
		}),
	]);

	if (!smsDelivered && !emailDelivered) {
		throw new AppError(httpStatus.BAD_GATEWAY, smsError || 'Failed to send OTP');
	}

	return { message: 'OTP resent to your phone and email', smsDelivered, emailDelivered };
};

// Generates a password reset email link (1-hour validity) or sends an SMS OTP for phone users
const forgotPassword = async (payload: TForgotPassword) => {
	if (!payload.email && !payload.phone) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Email or phone is required');
	}

	const query = payload.email ? { email: payload.email } : { phone: payload.phone };
	const user = await User.findOne(query).select('+otpLastSentAt');

	if (!user) {
		if (payload.email) {
			return { message: 'If an account exists with this email, a password reset link has been sent.' };
		}
		throw new AppError(httpStatus.NOT_FOUND, 'User not found');
	}

	if (payload.email) {

		const resetToken = generateResetToken();
		user.resetPasswordToken = crypto.createHash('sha256').update(resetToken).digest('hex');
		user.resetPasswordExpiry = new Date(Date.now() + 60 * 60 * 1000); 
		await user.save();

		const resetLink = `${config.domain_url}/reset-password?token=${resetToken}`;
		await sendResetPasswordEmail(payload.email, resetLink);
		// Identical to the "no such user" response so the endpoint never reveals whether an account exists.
		return { message: 'If an account exists with this email, a password reset link has been sent.' };
	} else {
		assertOtpCooldownOk(user.otpLastSentAt);

		const otp = generateOTP();
		user.phoneOTP = hashOTP(otp);
		user.otpExpiry = new Date(Date.now() + OTP_EXPIRY_MS);
		user.otpAttempts = 0;
		user.otpLockedUntil = undefined;
		user.otpLastSentAt = new Date();
		await user.save();

		let smsDelivered = true;
		if (payload.phone) {
			const formattedPhone = normalizePhoneE164(payload.phone);
			const result = await NotificationDispatcher.dispatch({
				event: 'auth.forgot-password-otp',
				channel: 'sms',
				recipientId: user._id.toString(),
				recipientContact: formattedPhone,
				templateId: 'auth.forgot-password-otp',
				variables: { otp },
			});
			smsDelivered = result.success;
		}
		return { message: 'OTP sent to your phone for password reset', smsDelivered };
	}
};

// Resets password using email reset token and clears all active refresh tokens for security
const resetPassword = async (payload: TResetPassword) => {
	const hashedToken = crypto.createHash('sha256').update(payload.token).digest('hex');

	const user = await User.findOne({
		resetPasswordToken: hashedToken,
		resetPasswordExpiry: { $gt: new Date() },
	}).select('+password');

	if (!user) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid or expired reset token');
	}

	user.password = payload.newPassword;
	user.resetPasswordToken = undefined;
	user.resetPasswordExpiry = undefined;
	user.refreshTokens = []; 
	await user.save();

	return { message: 'Password reset successfully' };
};

// Generates a 1-hour verification token and sends an email verification link
const requestEmailVerification = async (email: string) => {
	const user = await User.findOne({ email });
	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, 'User not found');
	}
	if (user.isEmailVerified) {
		return { message: 'Email is already verified' };
	}

	const verificationToken = generateResetToken();
	user.emailVerificationToken = crypto.createHash('sha256').update(verificationToken).digest('hex');
	user.emailVerificationExpiry = new Date(Date.now() + 60 * 60 * 1000); 
	await user.save();

	const verifyLink = `${config.domain_url}/verify-email?token=${verificationToken}`;
	await sendVerificationEmail(user.email, verifyLink);

	return { message: 'Verification email sent' };
};

// Verifies the email token and marks isEmailVerified = true
const confirmEmailVerification = async (token: string) => {
	const hashedToken = crypto.createHash('sha256').update(token).digest('hex');

	const user = await User.findOne({
		emailVerificationToken: hashedToken,
		emailVerificationExpiry: { $gt: new Date() },
	});

	if (!user) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid or expired verification link');
	}

	user.isEmailVerified = true;
	user.emailVerificationToken = undefined;
	user.emailVerificationExpiry = undefined;
	await user.save();

	return { message: 'Email verified successfully' };
};

// Resets password using verified phone OTP and clears existing refresh tokens
const resetPasswordViaPhoneOtp = async (payload: { phone: string; otp: string; newPassword: string }) => {
	await verifyOTP({ phone: payload.phone, otp: payload.otp });

	const user = await User.findOne({ phone: payload.phone }).select('+password +refreshTokens');
	if (!user) {
		throw new AppError(httpStatus.NOT_FOUND, 'User not found');
	}

	user.password = payload.newPassword;
	user.refreshTokens = []; 
	await user.save();

	return { message: 'Password reset successfully' };
};

// Removes current refresh token from database and unsets active session fields
const logout = async (refreshToken: string) => {

	let decoded: JwtPayload;
	try {
		decoded = jwt.verify(refreshToken, config.jwt_refresh_secret as string) as JwtPayload;
	} catch {
		return { message: 'Logged out successfully' };
	}

	if (decoded?.email) {
		await User.updateOne(
			{ email: decoded.email },
			{ 
				$pull: { refreshTokens: refreshToken },
				$set: { lastActiveAt: new Date() },
				$unset: { lastActiveDevice: 1 }
			}
		);
	}

	return { message: 'Logged out successfully' };
};

// Clears all stored refresh tokens for this user email, logging them out on all devices
const logoutAll = async (email: string) => {
	await User.updateOne(
		{ email },
		{ 
			$set: { refreshTokens: [], lastActiveAt: new Date() },
			$unset: { lastActiveDevice: 1 }
		}
	);

	return { message: 'Logged out from all devices successfully' };
};

// Grace window for refresh token rotation (prevents race conditions from concurrent requests / multiple tabs)
interface RotatedTokenInfo {
	newAccessToken: string;
	newRefreshToken: string;
	rotatedAt: number;
}
const recentRotatedTokens = new Map<string, RotatedTokenInfo>();

// Clean up rotated token entries older than 2 minutes every 5 minutes
const cleanupInterval = setInterval(() => {
	const now = Date.now();
	for (const [oldToken, info] of recentRotatedTokens.entries()) {
		if (now - info.rotatedAt > 2 * 60 * 1000) {
			recentRotatedTokens.delete(oldToken);
		}
	}
}, 5 * 60 * 1000);
if (cleanupInterval.unref) {
	cleanupInterval.unref();
}

// Rotates refresh token: checks validity, allows grace period for concurrent requests, and issues a new pair
const refreshToken = async (token: string) => {
	let decoded: JwtPayload;
	try {
		decoded = jwt.verify(token, config.jwt_refresh_secret as string) as JwtPayload;
	} catch {
		throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid or expired refresh token. Please login again.');
	}

	// 1. Check if this token was recently rotated within the 60-second grace window (handles multi-tab/parallel requests)
	const recent = recentRotatedTokens.get(token);
	if (recent && Date.now() - recent.rotatedAt < 60 * 1000) {
		return {
			accessToken: recent.newAccessToken,
			refreshToken: recent.newRefreshToken,
		};
	}

	const user = await User.findOne({ email: decoded.email }).select('+refreshTokens');

	if (!user || !user.refreshTokens?.includes(token)) {
		if (user) {
			user.refreshTokens = [];
			await user.save();
		}
		throw new AppError(httpStatus.UNAUTHORIZED, 'Invalid refresh token');
	}

	const newAccessToken = generateAccessToken(user);
	const newRefreshToken = generateRefreshToken(user);

	// Record token rotation in grace map before updating user
	recentRotatedTokens.set(token, {
		newAccessToken,
		newRefreshToken,
		rotatedAt: Date.now(),
	});

	user.refreshTokens = user.refreshTokens.filter(t => t !== token);
	user.refreshTokens.push(newRefreshToken);
	await user.save();

	return {
		accessToken: newAccessToken,
		refreshToken: newRefreshToken,
	};
};

// Verifies Google One-Tap credential with Google OAuth2, creates or links account, and issues tokens
const googleOneTap = async (credential: string) => {
	const client = new OAuth2Client(config.google_client_id);
	const ticket = await client.verifyIdToken({
		idToken: credential,
		audience: config.google_client_id,
	});

	const payload = ticket.getPayload();
	if (!payload?.email) {
		throw new AppError(httpStatus.BAD_REQUEST, 'Invalid Google credential');
	}

	let user = await User.findOne({ email: payload.email });

	if (user) {
		if (!user.isEmailVerified) {
			user.isEmailVerified = true;
			if (!user.googleId) user.googleId = payload.sub;
			await user.save();
		}
	} else {
		user = await User.create({
			name: payload.name,
			email: payload.email,
			googleId: payload.sub,
			role: 'user',
			isEmailVerified: true,
		});
	}

	return {
		token: generateAccessToken(user),
		refreshToken: generateRefreshToken(user),
		user,
	};
};

export const AuthServices = {
	signup,
	login,
	googleLogin,
	googleOneTap,
	verifyOTP,
	resendOTP,
	forgotPassword,
	resetPassword,
	resetPasswordViaPhoneOtp,
	requestEmailVerification,
	confirmEmailVerification,
	logout,
	logoutAll,
	refreshToken,
};

import httpStatus from "http-status";
import catchAsync from "../../utils/catchAsync";
import sendResponse from "../../utils/sendResponse";
import { AuthServices } from "./auth.service";
import passport from "passport";
import { Request, Response, NextFunction } from "express";
import AppError from "../../errors/AppError";
import config from "../../config";
import { CSRF_COOKIE, REFRESH_COOKIE, clearAuthCookies, csrfCookieDomain, setAuthCookies } from '../../utils/authCookies';
import { AuditService } from '../audit/audit.service';
import { User } from '../user/user.model';

// Handles user registration and returns registration status with OTP delivery info
const signup = catchAsync(async (req: Request, res: Response) => {
	const newUser = await AuthServices.signup(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User registered successfully",
		data: newUser,
	});
});

// Logs in user with email/phone & password, then sets access and refresh tokens into HTTP-only cookies
const login = catchAsync(async (req: Request, res: Response) => {
	const { accessToken, refreshToken, user } = await AuthServices.login(req.body);
	const activeSessionId = req.body?.sessionId || req.cookies?.ig_sid;

	setAuthCookies(res, accessToken, refreshToken, activeSessionId);

	const userObj = user as unknown as Record<string, unknown> | null;
	const userIdStr = userObj?._id?.toString();

	if (userIdStr) {
		await User.updateOne({ _id: userObj?._id }, { $set: { lastActiveAt: new Date() } }).catch(() => {});
	}

	if (activeSessionId && userIdStr) {
		try {
			const { EventLog } = await import('../marketing/eventLog/eventLog.model');
			await EventLog.updateMany(
				{
					sessionId: activeSessionId,
					$or: [{ userId: null }, { userId: { $exists: false } }, { userId: '' }],
				},
				{ $set: { userId: userIdStr } }
			).catch(() => {});
		} catch {}
	}

	AuditService.log({
		userId: userObj?._id?.toString(),
		userEmail: userObj?.email as string | undefined,
		role: userObj?.role as string | undefined,
		action: 'USER_LOGGED_IN',
		resource: 'User',
		resourceId: userObj?._id?.toString(),
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: "User logged in successfully",
		data: user,
	});
});

// Validates that a redirect path is strictly a relative application path (prevents open redirects)
const sanitizeRedirectPath = (path: unknown): string => {
	if (typeof path !== 'string') return '/';
	const trimmed = path.trim();
	if (trimmed.startsWith('/') && !trimmed.startsWith('//') && !trimmed.startsWith('/\\') && !trimmed.includes('://')) {
		return trimmed;
	}
	return '/';
};

// Starts Google OAuth login flow and saves optional redirect URL in the OAuth state
const googleLogin = (req: Request, res: Response, next: NextFunction) => {
	const redirectPath = sanitizeRedirectPath(req.query.redirect);
	passport.authenticate("google", {
		scope: ["profile", "email"],
		state: JSON.stringify({ redirect: redirectPath }),
	})(req, res, next);
};

// Handles Google OAuth callback, sets auth cookies, and redirects the browser back to the frontend
const googleCallback = (req: Request, res: Response) => {
	passport.authenticate("google", { failureRedirect: "/login" }, async (err: unknown, user: unknown) => {
		if (err) {
			return res.status(500).json({ message: "Internal server error", error: err });
		}

		if (!user) {
			return res.status(401).json({ message: "Google login failed, no user found" });
		}

		let redirectPath = "/";
		try {
			const state = req.query.state ? JSON.parse(String(req.query.state)) : {};
			if (state.redirect) {
				redirectPath = sanitizeRedirectPath(state.redirect);
			}
		} catch {
			// malformed/absent state param — fall back to the default redirectPath
		}

		try {
			const { accessToken, refreshToken } = await AuthServices.googleLogin(user);
			const activeSessionId = req.cookies?.ig_sid;

			setAuthCookies(res, accessToken, refreshToken, activeSessionId);

			const userObj = user as unknown as Record<string, unknown> | null;
			const userIdStr = userObj?._id?.toString();
			if (userIdStr) {
				await User.updateOne({ _id: userObj?._id }, { $set: { lastActiveAt: new Date() } }).catch(() => {});
			}
			if (activeSessionId && userIdStr) {
				try {
					const { EventLog } = await import('../marketing/eventLog/eventLog.model');
					await EventLog.updateMany(
						{
							sessionId: activeSessionId,
							$or: [{ userId: null }, { userId: { $exists: false } }, { userId: '' }],
						},
						{ $set: { userId: userIdStr } }
					).catch(() => {});
				} catch {}
			}

			const safeRedirect = sanitizeRedirectPath(redirectPath);
			const redirectURL = `${config.oauth_redirect_base_url}/login?googleAuth=1&redirect=${encodeURIComponent(safeRedirect)}`;
			res.redirect(redirectURL);
		} catch (serviceError) {
			return res.status(500).json({
				message: "Failed to process Google login",
				error: serviceError,
			});
		}
	})(req, res);
};

// Verifies phone OTP submitted by the user and activates their account
const verifyOTP = catchAsync(async (req: Request, res: Response) => {
	const result = await AuthServices.verifyOTP(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Resends a new OTP to the user's phone after checking the 60-second cooldown
const resendOTP = catchAsync(async (req: Request, res: Response) => {
	const result = await AuthServices.resendOTP(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: { smsDelivered: result.smsDelivered, emailDelivered: result.emailDelivered },
	});
});

// Sends a password reset link (if email provided) or phone OTP (if phone provided)
const forgotPassword = catchAsync(async (req: Request, res: Response) => {
	const result = await AuthServices.forgotPassword(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Updates user password using the reset token received in email
const resetPassword = catchAsync(async (req: Request, res: Response) => {
	const result = await AuthServices.resetPassword(req.body);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Sends an email verification link to the currently logged-in user (req.user.email)
const requestEmailVerification = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.user;
	const result = await AuthServices.requestEmailVerification(email);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Verifies email address using the token provided in the verification link
const confirmEmailVerification = catchAsync(async (req: Request, res: Response) => {
	const { token } = req.body;
	const result = await AuthServices.confirmEmailVerification(token);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Resets password using phone number and verified 6-digit OTP
const resetPasswordViaPhoneOtp = catchAsync(async (req: Request, res: Response) => {
	const result = await AuthServices.resetPasswordViaPhoneOtp(req.body);

	AuditService.log({
		action: 'PASSWORD_RESET',
		resource: 'User',
		details: { phone: req.body?.phone ? `${String(req.body.phone).slice(0, 3)}****${String(req.body.phone).slice(-3)}` : undefined },
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Logs out current session by clearing HTTP-only auth cookies and removing refresh token from DB
const logout = catchAsync(async (req: Request, res: Response) => {
	const refreshToken = req.cookies?.[REFRESH_COOKIE] || req.cookies?.refreshToken;
	clearAuthCookies(res);

	if (!refreshToken) {
		return sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: 'Already logged out',
			data: null,
		});
	}

	const result = await AuthServices.logout(refreshToken);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Logs out the user from all devices by invalidating all active sessions for req.user.email
const logoutAll = catchAsync(async (req: Request, res: Response) => {
	const { email } = req.user;
	const result = await AuthServices.logoutAll(email);

	clearAuthCookies(res);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: result.message,
		data: null,
	});
});

// Rotates refresh token and issues a new access token using the HTTP-only refresh cookie
const refreshToken = catchAsync(async (req: Request, res: Response) => {
	const refreshToken = req.cookies?.[REFRESH_COOKIE] || req.cookies?.refreshToken;

	if (!refreshToken) {
		throw new AppError(httpStatus.UNAUTHORIZED, 'Refresh token not found. Please login again.');
	}

	const result = await AuthServices.refreshToken(refreshToken);

	setAuthCookies(res, result.accessToken, result.refreshToken, req.cookies?.ig_sid);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Token refreshed successfully',
		data: null,
	});
});

// Authenticates user with Google One-Tap credential, creates or finds user, and sets auth cookies
const googleOneTap = catchAsync(async (req: Request, res: Response) => {
	const { credential, sessionId } = req.body;
	if (!credential) throw new AppError(httpStatus.BAD_REQUEST, 'Credential is required');

	const { token, refreshToken, user } = await AuthServices.googleOneTap(credential);
	const activeSessionId = sessionId || req.cookies?.ig_sid;

	setAuthCookies(res, token, refreshToken, activeSessionId);

	const userObj = user as unknown as Record<string, unknown> | null;
	const userIdStr = userObj?._id?.toString();

	if (userIdStr) {
		await User.updateOne({ _id: userObj?._id }, { $set: { lastActiveAt: new Date() } }).catch(() => {});
	}

	if (activeSessionId && userIdStr) {
		try {
			const { EventLog } = await import('../marketing/eventLog/eventLog.model');
			await EventLog.updateMany(
				{
					sessionId: activeSessionId,
					$or: [{ userId: null }, { userId: { $exists: false } }, { userId: '' }],
				},
				{ $set: { userId: userIdStr } }
			);
		} catch {}
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Google One Tap login successful',
		data: user,
	});
});

// Generates and returns a CSRF protection token in cookie and header for web forms
const getCsrfToken = catchAsync(async (req: Request, res: Response) => {
	let csrfToken = req.cookies?.[CSRF_COOKIE] || req.cookies?.ig_csrf;
	if (!csrfToken) {
		const crypto = await import('crypto');
		csrfToken = crypto.randomBytes(32).toString('base64url');
		res.cookie(CSRF_COOKIE, csrfToken, {
			secure: config.NODE_ENV === 'production',
			sameSite: 'lax',
			path: '/',
			...(csrfCookieDomain ? { domain: csrfCookieDomain } : {}),
			httpOnly: false,
			maxAge: 30 * 24 * 60 * 60 * 1000,
		});
	}

	res.setHeader('X-CSRF-Token', csrfToken);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'CSRF token retrieved successfully',
		data: { csrfToken },
	});
});

export const AuthControllers = {
	signup,
	login,
	googleLogin,
	googleCallback,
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
	getCsrfToken,
};

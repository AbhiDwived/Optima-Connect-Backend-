import express from 'express';
import { AuthControllers } from './auth.controller';
import authenticate from '../../middlewares/authenticate';
import validateRequest from '../../middlewares/validateRequest';
import { AuthValidation } from './auth.validation';
import { otpRateLimiter, otpVerifyRateLimiter, loginRateLimiter } from '../../middlewares/rateLimiter';
import verifyCaptcha from '../../middlewares/verifyCaptcha';

const router = express.Router();

// Registers a new user account and sends OTP. Public route with rate limiting and captcha.
router.post(
	'/register',
	otpRateLimiter,
	verifyCaptcha(),
	validateRequest(AuthValidation.signupValidationSchema),
	AuthControllers.signup,
);

// Logs in user with email/phone and password. Public route protected by login rate limiter.
router.post('/login', loginRateLimiter, validateRequest(AuthValidation.loginValidationSchema), AuthControllers.login);

// Verifies phone OTP to activate account. Public route protected by OTP attempt rate limiter.
router.post(
	'/verify-otp',
	otpVerifyRateLimiter,
	validateRequest(AuthValidation.verifyOTPValidationSchema),
	AuthControllers.verifyOTP,
);

// Resends a new OTP to user phone. Public route with rate limiter and captcha protection.
router.post(
	'/resend-otp',
	otpRateLimiter,
	verifyCaptcha(),
	validateRequest(AuthValidation.resendOTPValidationSchema),
	AuthControllers.resendOTP,
);

// Sends password reset link (email) or OTP (phone). Public route with rate limiter and captcha.
router.post(
	'/forgot-password',
	otpRateLimiter,
	verifyCaptcha(),
	validateRequest(AuthValidation.forgotPasswordValidationSchema),
	AuthControllers.forgotPassword,
);

// Resets password using token received via email link. Public route.
router.post('/reset-password', validateRequest(AuthValidation.resetPasswordValidationSchema), AuthControllers.resetPassword);

// Resets password using phone number and verified OTP. Public route with OTP rate limiter.
router.post(
	'/reset-password-phone',
	otpVerifyRateLimiter,
	validateRequest(AuthValidation.resetPasswordViaPhoneOtpValidationSchema),
	AuthControllers.resetPasswordViaPhoneOtp,
);

// Sends an email verification link to the logged-in user. Requires authentication.
router.post('/verify-email/request', authenticate, otpRateLimiter, AuthControllers.requestEmailVerification);

// Confirms email verification using token from email link. Public route.
router.post(
	'/verify-email/confirm',
	validateRequest(AuthValidation.confirmEmailVerificationValidationSchema),
	AuthControllers.confirmEmailVerification,
);

// Generates or fetches CSRF token to protect web forms against cross-site attacks. Public route.
router.get('/csrf', AuthControllers.getCsrfToken);

// Issues a new access token using the HTTP-only refresh token cookie. Public route.
router.post('/refresh-token', AuthControllers.refreshToken);

// Clears auth cookies and revokes refresh token for the current session. Public route.
router.post('/logout', AuthControllers.logout);

// Logs out user from all devices by invalidating all active sessions. Requires authentication.
router.post('/logout-all', authenticate, AuthControllers.logoutAll);

// Redirects user to Google OAuth consent screen for social login. Public route.
router.get('/google', AuthControllers.googleLogin);

// Google OAuth callback endpoint that receives auth code and sets login cookies. Public route.
router.get('/google/callback', AuthControllers.googleCallback);

// Verifies Google One-Tap token credential and logs in the user. Public route.
router.post('/google-onetap', AuthControllers.googleOneTap);

export const AuthRoutes = router;

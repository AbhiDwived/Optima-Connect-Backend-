import rateLimit from 'express-rate-limit';

const validate = { xForwardedForHeader: false };

export const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many OTP requests. Please try again later.' },
});

export const otpVerifyRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many verification attempts. Please try again later.' },
});

export const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many login attempts. Please try again later.' },
});

export const eventTrackRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many requests. Please slow down.' },
});

export const paymentCreateOrderRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many payment attempts. Please try again later.' },
});

export const paymentGatewayRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many requests. Please try again later.' },
});

export const contactFormRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  validate,
  message: { success: false, message: 'Too many contact inquiries. Please try again later.' },
});

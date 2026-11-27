import httpStatus from 'http-status';
import AppError from '../errors/AppError';
import { generateOTP, hashOTP } from './otp';
import { NotificationDispatcher } from '../notifications/notificationService';

const ACTION_OTP_EXPIRY_MS = 30 * 60 * 1000; 
const ACTION_OTP_RESEND_COOLDOWN_MS = 60 * 1000; 
const ACTION_OTP_MAX_ATTEMPTS = 5;
const ACTION_OTP_LOCKOUT_MS = 15 * 60 * 1000; 

export type ActionOtpPurpose = 'phone-change' | 'withdrawal' | 'checkout-cod';

export const requestActionOtp = async (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  user: any,
  purpose: ActionOtpPurpose,
  phone: string,
  event: string,
  templateId: string,
  templateVars: Record<string, string> = {},
): Promise<{ smsDelivered: boolean }> => {
  if (user.actionOtpLastSentAt) {
    const elapsed = Date.now() - new Date(user.actionOtpLastSentAt).getTime();
    if (elapsed < ACTION_OTP_RESEND_COOLDOWN_MS) {
      const waitSeconds = Math.ceil((ACTION_OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
      throw new AppError(httpStatus.TOO_MANY_REQUESTS, `Please wait ${waitSeconds}s before requesting another OTP`);
    }
  }

  const otp = generateOTP();
  user.actionOtp = hashOTP(otp);
  user.actionOtpPurpose = purpose;
  user.actionOtpExpiry = new Date(Date.now() + ACTION_OTP_EXPIRY_MS);
  user.actionOtpAttempts = 0;
  user.actionOtpLockedUntil = undefined;
  user.actionOtpLastSentAt = new Date();
  await user.save();

  const result = await NotificationDispatcher.dispatch({
    event,
    channel: 'sms',
    recipientId: user._id.toString(),
    recipientContact: phone,
    templateId,
    variables: { otp, ...templateVars },
  });

  return { smsDelivered: result.success };
};

export const verifyActionOtp = async (
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  user: any,
  purpose: ActionOtpPurpose,
  otp: string,
): Promise<void> => {
  if (user.actionOtpLockedUntil && user.actionOtpLockedUntil > new Date()) {
    const waitMinutes = Math.ceil((user.actionOtpLockedUntil.getTime() - Date.now()) / 60000);
    throw new AppError(httpStatus.TOO_MANY_REQUESTS, `Too many failed attempts. Try again in ${waitMinutes} minute(s).`);
  }

  if (user.actionOtpPurpose !== purpose || !user.actionOtpExpiry || user.actionOtpExpiry < new Date()) {
    throw new AppError(httpStatus.BAD_REQUEST, 'OTP expired or was never requested for this action');
  }

  if (user.actionOtp !== hashOTP(otp)) {
    user.actionOtpAttempts = (user.actionOtpAttempts || 0) + 1;
    if (user.actionOtpAttempts >= ACTION_OTP_MAX_ATTEMPTS) {
      user.actionOtpLockedUntil = new Date(Date.now() + ACTION_OTP_LOCKOUT_MS);
    }
    await user.save();
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid OTP');
  }

  user.actionOtp = undefined;
  user.actionOtpPurpose = undefined;
  user.actionOtpExpiry = undefined;
  user.actionOtpAttempts = 0;
  user.actionOtpLockedUntil = undefined;
};

export const ACTION_OTP_SELECT_FIELDS =
  '+actionOtp +actionOtpPurpose +actionOtpExpiry +actionOtpAttempts +actionOtpLockedUntil +actionOtpLastSentAt';

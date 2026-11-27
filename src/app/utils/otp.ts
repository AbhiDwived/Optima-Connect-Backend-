import crypto from 'crypto';
import axios from 'axios';
import config from '../config';
import fs from 'fs';
import path from 'path';
import { sendMail, EMAIL_FROM } from './mailer';
import { emailShell, emailButton, TOKENS } from './emailLayout';

const logFile = path.join(process.cwd(), 'logs', 'sms.log');

const writeLog = (msg: string) => {
  const line = `[${new Date().toISOString()}] ${msg}\n`;
  process.stdout.write(line);
  try {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.appendFileSync(logFile, line);
  } catch {
    // best-effort file log; already written to stdout above
  }
};

export const generateOTP = (): string => {
  return crypto.randomInt(100000, 999999).toString();
};

export const hashOTP = (otp: string): string => {
  return crypto.createHash('sha256').update(otp).digest('hex');
};

export const generateResetToken = (): string => {
  return crypto.randomBytes(32).toString('hex');
};

export const sendResetPasswordEmail = async (email: string, resetLink: string): Promise<void> => {
  const body = `
    <p style="margin:0 0 20px;">We received a request to reset your Optima Connect account password. Click below to choose a new one.</p>
    ${emailButton(resetLink, 'Reset Password')}
    <p style="margin:20px 0 4px;font-size:13px;color:${TOKENS.muted};">This link is valid for <strong>1 hour</strong>.</p>
    <p style="margin:0;font-size:13px;color:${TOKENS.muted};">If you didn't request this, you can safely ignore this email.</p>
  `;

  await sendMail({
    from: EMAIL_FROM,
    to: email,
    subject: 'Reset Password',
    html: emailShell(body, { eyebrow: 'Account Security', title: 'Reset your password' }),
  });
};

export const sendVerificationEmail = async (email: string, verifyLink: string): Promise<void> => {
  const body = `
    <p style="margin:0 0 20px;">Click below to verify this email address for your Optima Connect account.</p>
    ${emailButton(verifyLink, 'Verify Email')}
    <p style="margin:20px 0 4px;font-size:13px;color:${TOKENS.muted};">This link is valid for <strong>1 hour</strong>.</p>
    <p style="margin:0;font-size:13px;color:${TOKENS.muted};">If you didn't request this, you can safely ignore this email.</p>
  `;

  await sendMail({
    from: EMAIL_FROM,
    to: email,
    subject: 'Verify your email address',
    html: emailShell(body, { eyebrow: 'Account Security', title: 'Verify your email' }),
  });
};

export const sendSMS = async (phone: string, message: string): Promise<void> => {
  const { base_url, authentic_key, sender_id, route, template_id } = config.sms;

  writeLog('========== SMS DEBUG ==========');
  writeLog(`📱 Phone      : ${phone}`);
  writeLog(`🌐 Base URL   : ${base_url}`);
  writeLog(`🛣️ Route      : ${route}`);
  writeLog('====================================');

  if (!base_url) {
    writeLog('❌ SMS_BASE_URL is not set in config');
    throw new Error('SMS_BASE_URL is not configured');
  }

  const phoneForApi = phone.replace(/^\+/, '');

  const params = new URLSearchParams({
    'authentic-key': authentic_key || '',
    senderid: sender_id || '',
    route: route || '2',
    number: phoneForApi,
    message: message,
    templateid: template_id || '',
  });

  const fullUrl = `${base_url}?${params.toString()}`;
  const redactedParams = new URLSearchParams(params);
  redactedParams.set('authentic-key', '****');
  redactedParams.set('message', '[REDACTED]');
  const redactedUrlForLog = `${base_url}?${redactedParams.toString()}`;
  try {
    writeLog(`🚀 Calling SMS API URL: ${redactedUrlForLog}`);

    const response = await axios.get(fullUrl, {
      timeout: 10000, // 10 seconds timeout
      headers: {
        'Accept': 'application/json, text/plain, */*',
      }
    });

    const result = typeof response.data === 'string' ? response.data : JSON.stringify(response.data);

    writeLog(`📡 SMS API Response Status : ${response.status}`);
    writeLog(`📡 SMS API Response Body   : ${result}`);

    const lowerResult = result.toLowerCase();
    const isSuccess = response.status === 200 && lowerResult.includes('msg-id') && !lowerResult.includes('error') && !lowerResult.includes('fail');

    if (isSuccess) {
      writeLog(`✅ SMS SENT SUCCESSFULLY — ${result}`);
    } else {
      writeLog(`❌ SMS FAILED — Response: ${result}`);
      throw new Error(`SMS API returned failure: ${result}`);
    }
  } catch (error: unknown) {
    if (axios.isAxiosError(error)) {
      const errorMsg = error.response 
        ? `Status: ${error.response.status}, Data: ${JSON.stringify(error.response.data)}`
        : error.message;
      writeLog(`❌ SMS API CALL ERROR (Axios): ${errorMsg}`);
    } else {
      writeLog(`❌ SMS API CALL ERROR: ${(error as Error).message}`);
    }
    throw error;
  }
};
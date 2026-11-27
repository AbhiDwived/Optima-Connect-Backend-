import dotenv from 'dotenv';
import path from 'path';
import { parseEncryptionKey } from '../utils/privateCrypto';

dotenv.config({ path: path.join(process.cwd(), '.env') });

export const requiredEnvVariables = [
  'NODE_ENV',
  'DATABASE_URL',
  'BCRYPT_SALT_ROUNDS',
  'JWT_ACCESS_SECRET',
  'JWT_ACCESS_EXPIRES_IN',
  'JWT_REFRESH_SECRET',
  'JWT_REFRESH_EXPIRES_IN',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GOOGLE_CALLBACK_URL',
  'SESSION_SECRET',
  'NEXT_PUBLIC_SITE_URL',
  'ADMIN_EMAIL',
  'SMTP_HOST',
  'SMTP_PORT',
  'SMTP_USER',
  'SMTP_PASS',
  'EMAIL_FROM',
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_REGION',
  'AWS_S3_BUCKET',
  'SMS_BASE_URL',
  'SMS_AUTHENTIC_KEY',
  'SMS_SENDER_ID',
  'SMS_ROUTE',
  'SMS_TEMPLATE_ID',
  'WHATSAPP_BASE_URL',
  'WHATSAPP_API_KEY',
  'WHATSAPP_FROM_NUMBER',
];

const secretVariables = ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'SESSION_SECRET'] as const;

export function validateConfig(env: NodeJS.ProcessEnv = process.env): void {

  requiredEnvVariables.forEach((key) => {
    if (!env[key] || env[key]!.trim() === '') {
      throw new Error(`Missing required environment variable: ${key}`);
    }
  });

  if (env.NODE_ENV === 'production') {
    for (const key of secretVariables) {
      const value = env[key]!;
      if (
        value.length < 24 ||
        new Set(value).size < 12 ||
        /^(secret|password|changeme|your[-_ ]?fallback)/i.test(value)
      ) {
        throw new Error(`${key} is too weak; use a unique random value of at least 24 characters`);
      }
    }

    if (new Set(secretVariables.map((key) => env[key])).size !== secretVariables.length) {
      throw new Error('JWT and session secrets must be different values');
    }

    if (env.SHIPROCKET_WEBHOOK_TOKEN && env.SHIPROCKET_WEBHOOK_TOKEN.length < 16) {
      throw new Error('SHIPROCKET_WEBHOOK_TOKEN is too weak; must be at least 16 characters in production');
    }
  }

  const parsedSaltRounds = Number(env.BCRYPT_SALT_ROUNDS);
  if (!Number.isInteger(parsedSaltRounds) || parsedSaltRounds < 10 || parsedSaltRounds > 15) {
    throw new Error('BCRYPT_SALT_ROUNDS must be an integer between 10 and 15');
  }

  for (const key of [
    'DATABASE_URL',
    'GOOGLE_CALLBACK_URL',
    'NEXT_PUBLIC_SITE_URL',
    'SMS_BASE_URL',
    'WHATSAPP_BASE_URL',
  ] as const) {
    if (env[key]) {
      try {
        new URL(env[key]!);
      } catch {
        throw new Error(`${key} must be a valid URL`);
      }
    }
  }

  const dbUrl = env.DATABASE_URL!;
  if (!dbUrl.startsWith('mongodb://') && !dbUrl.startsWith('mongodb+srv://')) {
    throw new Error('DATABASE_URL must be a valid MongoDB connection string starting with mongodb:// or mongodb+srv://');
  }

  const parsedSmtpPort = Number(env.SMTP_PORT);
  if (!Number.isInteger(parsedSmtpPort) || parsedSmtpPort < 1 || parsedSmtpPort > 65535) {
    throw new Error('SMTP_PORT must be a valid port number between 1 and 65535');
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  for (const key of ['ADMIN_EMAIL', 'EMAIL_FROM'] as const) {
    const emailVal = env[key]!;

    const extractedEmail = emailVal.includes('<') && emailVal.includes('>')
      ? emailVal.substring(emailVal.indexOf('<') + 1, emailVal.indexOf('>'))
      : emailVal;
    if (!emailRegex.test(extractedEmail)) {
      throw new Error(`${key} must be a valid email address`);
    }
  }

  if (env.AWS_REGION && !/^[a-z0-9-]+$/i.test(env.AWS_REGION)) {
    throw new Error('AWS_REGION contains invalid characters');
  }

  if (env.AWS_S3_BUCKET && !/^[a-z0-9.-]+$/i.test(env.AWS_S3_BUCKET)) {
    throw new Error('AWS_S3_BUCKET contains invalid characters');
  }
  if (env.PRIVATE_DOC_ENCRYPTION_KEY) {
    parseEncryptionKey(env.PRIVATE_DOC_ENCRYPTION_KEY);
  } else if (env.NODE_ENV === 'production') {
    throw new Error('Missing required environment variable in production: PRIVATE_DOC_ENCRYPTION_KEY');
  }
  if (env.AWS_PRIVATE_BUCKET && !/^[a-z0-9.-]+$/i.test(env.AWS_PRIVATE_BUCKET)) {
    throw new Error('AWS_PRIVATE_BUCKET contains invalid characters');
  }
}

validateConfig(process.env);

export default {
  NODE_ENV: process.env.NODE_ENV!,
  port: parseInt(process.env.PORT || '5000'),
  database_url: process.env.DATABASE_URL!,
  bcrypt_salt_rounds: process.env.BCRYPT_SALT_ROUNDS!,
  jwt_access_secret: process.env.JWT_ACCESS_SECRET!,
  jwt_access_expires_in: process.env.JWT_ACCESS_EXPIRES_IN!,
  jwt_refresh_secret: process.env.JWT_REFRESH_SECRET!,
  jwt_refresh_expires_in: process.env.JWT_REFRESH_EXPIRES_IN!,
  google_client_id: process.env.GOOGLE_CLIENT_ID!,
  google_client_secret: process.env.GOOGLE_CLIENT_SECRET!,
  google_callback_url: process.env.GOOGLE_CALLBACK_URL!,
  admin_email: process.env.ADMIN_EMAIL!,
  session_secret: process.env.SESSION_SECRET!,

  domain_url: process.env.NEXT_PUBLIC_SITE_URL!,

  oauth_redirect_base_url: process.env.OAUTH_REDIRECT_BASE_URL || process.env.NEXT_PUBLIC_SITE_URL!,
  email: {
    host: process.env.SMTP_HOST!,
    port: parseInt(process.env.SMTP_PORT || '587'),
    user: process.env.SMTP_USER!,
    pass: process.env.SMTP_PASS!,
    from: process.env.EMAIL_FROM!,
  },
  aws: {
    access_key_id: process.env.AWS_ACCESS_KEY_ID!,
    secret_access_key: process.env.AWS_SECRET_ACCESS_KEY!,
    region: process.env.AWS_REGION!,
    s3_bucket: process.env.AWS_S3_BUCKET!,
    // Bucket for invoices, shipping labels and DB backups (customer PII). Must NOT be public/CDN-fronted;
    // falls back to the public bucket only so existing setups keep working until it is configured.
    private_bucket: process.env.AWS_PRIVATE_BUCKET || process.env.AWS_S3_BUCKET!,
    cloudfront_url: process.env.AWS_CLOUDFRONT_URL || process.env.NEXT_PUBLIC_IMAGE_CDN_URL || 'https://d1byysqtn3kc9d.cloudfront.net',
  },
  sms: {
    base_url: process.env.SMS_BASE_URL!,
    authentic_key: process.env.SMS_AUTHENTIC_KEY!,
    sender_id: process.env.SMS_SENDER_ID!,
    route: process.env.SMS_ROUTE!,
    template_id: process.env.SMS_TEMPLATE_ID!,
  },
  whatsapp: {
    base_url: process.env.WHATSAPP_BASE_URL!,
    api_key: process.env.WHATSAPP_API_KEY!,
    from_number: process.env.WHATSAPP_FROM_NUMBER!,
    default_image_url: process.env.WHATSAPP_DEFAULT_IMAGE_URL || `${process.env.NEXT_PUBLIC_SITE_URL}/logo.png`,
  },

  recaptcha_secret_key: process.env.RECAPTCHA_SECRET_KEY,
  shiprocket_webhook_token: process.env.SHIPROCKET_WEBHOOK_TOKEN,
};

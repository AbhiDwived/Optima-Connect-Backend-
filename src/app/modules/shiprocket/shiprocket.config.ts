import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(process.cwd(), '.env') });

/**
 * SHIPROCKET_CONFIG: Centralized configuration dictionary for Shiprocket logistics API integration.
 * In a multi-vendor industrial e-commerce architecture, Shiprocket provides automated courier assignment,
 * AWB generation, shipping label printing, real-time tracking, and reverse pickup logistics.
 */
export const SHIPROCKET_CONFIG = {
  /** Shiprocket API v2 base endpoint (defaults to external v2 gateway) */
  BASE_URL: process.env.SHIPROCKET_BASE_URL || 'https://apiv2.shiprocket.in/v1/external',
  /** Account credentials used to obtain or refresh JWT bearer tokens */
  EMAIL: process.env.SHIPROCKET_EMAIL,
  PASSWORD: process.env.SHIPROCKET_PASSWORD,
  /** Pre-configured static token override (optional; dynamic login is preferred) */
  TOKEN: process.env.SHIPROCKET_TOKEN,

  /** HTTP request timeout in milliseconds to prevent hung outbound connections (default: 15 seconds) */
  TIMEOUT_MS: Number(process.env.SHIPROCKET_TIMEOUT_MS) || 15000,

  /** Default warehouse nickname used if a seller has not registered a custom pickup location */
  FALLBACK_PICKUP_LOCATION: process.env.SHIPROCKET_FALLBACK_PICKUP_LOCATION || 'Primary',
};
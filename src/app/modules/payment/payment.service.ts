/* eslint-disable @typescript-eslint/no-require-imports -- expresscheckout-nodejs ships no types; fs/path loaded CommonJS-style */
import { emailShell } from '../../utils/emailLayout';
import { NotificationDispatcher } from '../../notifications/notificationService';
import appConfig from '../../config';
import logger from '../../utils/logger';
import type { Juspay as JuspayClient } from 'expresscheckout-nodejs';

const fs = require('fs');
const path = require('path');
const { Juspay } = require('expresscheckout-nodejs');

const SANDBOX_BASE_URL = "https://smartgateway.hdfc.bank.in";
const PRODUCTION_BASE_URL = "https://smartgateway.hdfc.bank.in/";

let fileConfig: Record<string, string> = {};
try {
  fileConfig = require('./hdfc/config.json');
} catch {
  // Expected in production — file isn't part of the deploy.
}

// HDFC SmartGateway / Juspay credentials
const config = {
  MERCHANT_ID: process.env.HDFC_MERCHANT_ID || fileConfig.MERCHANT_ID,
  KEY_UUID: process.env.HDFC_KEY_UUID || fileConfig.KEY_UUID,
  PAYMENT_PAGE_CLIENT_ID: process.env.HDFC_PAYMENT_PAGE_CLIENT_ID || fileConfig.PAYMENT_PAGE_CLIENT_ID,
};

let publicKey: string | Buffer = '';
let privateKey: string | Buffer = '';
try {
  if (process.env.HDFC_PUBLIC_KEY && process.env.HDFC_PRIVATE_KEY) {
    publicKey = process.env.HDFC_PUBLIC_KEY.replace(/\\n/g, '\n');
    privateKey = process.env.HDFC_PRIVATE_KEY.replace(/\\n/g, '\n');
  } else if (fileConfig.PUBLIC_KEY_PATH && fileConfig.PRIVATE_KEY_PATH) {

    const publicKeyPath = path.join(__dirname, 'hdfc', fileConfig.PUBLIC_KEY_PATH);
    const privateKeyPath = path.join(__dirname, 'hdfc', fileConfig.PRIVATE_KEY_PATH);
    publicKey = fs.readFileSync(publicKeyPath);
    privateKey = fs.readFileSync(privateKeyPath);
  }
} catch  {
  logger.warn('HDFC payment certificates not found, payment service may not work properly');
  publicKey = '';
  privateKey = '';
}

logger.info('HDFC Configuration Loaded:', {
  MERCHANT_ID: config.MERCHANT_ID,
  KEY_UUID: config.KEY_UUID,
  PAYMENT_PAGE_CLIENT_ID: config.PAYMENT_PAGE_CLIENT_ID,
  PUBLIC_KEY_LOADED: !!publicKey,
  PRIVATE_KEY_LOADED: !!privateKey,
});

let juspay: JuspayClient | null = null;
if (publicKey && privateKey) {
  juspay = new Juspay({
    merchantId: config.MERCHANT_ID,
    baseUrl: process.env.NODE_ENV === 'production' ? PRODUCTION_BASE_URL : SANDBOX_BASE_URL,
    jweAuth: {
      keyId: config.KEY_UUID,
      publicKey,
      privateKey,
    },
  });
}

interface CreateOrderData {
  amount: number;
  currency: string;
  receipt: string;
  customer_id?: string;
  customer_email?: string;
  customer_phone?: string;
  customer_name?: string;
  customer_address?: string;
  customer_city?: string;
  customer_state?: string;
  customer_pincode?: string;
  description?: string;
  return_url?: string;
}

interface VerifyPaymentData {
  order_id: string;
}

/** One refund attempt as reported by the gateway order-status / refund responses. */
export interface GatewayRefundEntry {
  unique_request_id?: string;
  amount?: number;
  status?: string;
  sent_to_gateway?: boolean;
  error_message?: string;
  created: string | number | Date;
}

interface RefundData {
  order_id: string;
  amount: number;
  unique_request_id: string;
}

/**
 * Initializes a new checkout session with HDFC SmartGateway / Juspay.
 * Generates an internal order identifier, sets payment page action, and returns the session payload.
 */
const createOrder = async (orderData: CreateOrderData) => {
  if (!juspay) {
    throw new Error('Payment service not configured properly');
  }

  try {
    const orderId = `order_${Date.now()}`;

    const nameParts = (orderData.customer_name || '').trim().split(' ');
    const firstName = nameParts[0] || '';
    const lastName = nameParts.slice(1).join(' ') || firstName;

    const sessionResponse = await juspay.orderSession.create({
      order_id: orderId,
      amount: orderData.amount,
      payment_page_client_id: config.PAYMENT_PAGE_CLIENT_ID,
      customer_id: orderData.customer_id || 'customer_' + Date.now(),
      customer_email: orderData.customer_email,
      customer_phone: orderData.customer_phone,
      action: "paymentPage",
      return_url: orderData.return_url || `${process.env.NEXT_PUBLIC_SITE_URL}/payment/callback`,
      currency: orderData.currency || "INR",
      description: orderData.description || 'Optima Connect Order',
      udf1: orderData.receipt || '',
      ...(firstName ? {
        billing_address: {
          first_name: firstName,
          last_name: lastName,
          line1: orderData.customer_address || '',
          city: orderData.customer_city || '',
          state: orderData.customer_state || '',
          zip_code: orderData.customer_pincode || '',
          country: "IN",
          phone: orderData.customer_phone || '',
        },
      } : {}),
    });

    return sessionResponse;
  } catch  {
    throw new Error('Failed to create payment order');
  }
};

/**
 * Queries the payment gateway to determine the authoritative settlement status of an order.
 * Maps low-level gateway codes (NEW, AUTHENTICATION_FAILED, CHARGED, CUSTOMER_DROPPED)
 * into human-readable customer messages. Sends high-priority admin alert emails on communication failures.
 */
const verifyPayment = async (paymentData: VerifyPaymentData) => {
  if (!juspay) {
    return {
      isValid: false,
      status: 'FAILED',
      error: 'Payment service not configured properly'
    };
  }

  try {
    const statusResponse = await juspay.order.status(paymentData.order_id);

    let message = 'Payment verification failed';
    const status = statusResponse.status || '';

    if (status === 'CHARGED') {
      message = 'Payment successful';
    } else if (status === 'NEW') {
      message = 'Payment was not completed (Transaction abandoned or not initiated)';
    } else if (status === 'AUTHENTICATION_FAILED') {
      message = 'Payment authentication failed (OTP / 3D Secure verification unsuccessful)';
    } else if (status === 'AUTHORIZATION_FAILED') {
      message = 'Payment authorization failed by issuing bank';
    } else if (status === 'JUSPAY_DECLINED') {
      message = 'Payment was declined by payment gateway';
    } else if (status === 'CAPTURE_FAILED') {
      message = 'Payment capture failed';
    } else if (status === 'CUSTOMER_DROPPED') {
      message = 'Payment was cancelled by user';
    } else if (statusResponse.error_message) {
      message = statusResponse.error_message;
    } else if (statusResponse.payment_gateway_response?.resp_message) {
      message = statusResponse.payment_gateway_response.resp_message;
    } else if (statusResponse.payment_gateway_response?.epg_error_reason) {
      message = statusResponse.payment_gateway_response.epg_error_reason;
    } else if (status) {
      message = `Payment ${status.toLowerCase().replace(/_/g, ' ')}`;
    }

    return {
      isValid: status === 'CHARGED',
      status: statusResponse.status,
      message: message, // Adding readable message
      txn_id: statusResponse.txn_id,
      order_id: statusResponse.order_id
    };
  } catch (error: unknown) {
    const errObj = error as Record<string, unknown> | undefined;
    const errMessage = (error as Error | undefined)?.message || '';
    const errInfo = (errObj?.error_info || errObj?.errorInfo) as Record<string, unknown> | undefined;

    const isOrderNotFound =
      errObj?.status === 'NOT_FOUND' ||
      errObj?.status_id === 40 ||
      errInfo?.code === 'RESOURCE_NOT_FOUND' ||
      errInfo?.developer_message === 'Order Not Found' ||
      errInfo?.user_message === 'Order Not Found' ||
      errMessage.includes('RESOURCE_NOT_FOUND') ||
      errMessage.includes('Order Not Found');

    if (isOrderNotFound) {
      logger.info(`[PaymentService] Order ${paymentData.order_id} not found on gateway (uninitiated or abandoned checkout).`);
      return {
        isValid: false,
        status: 'NOT_FOUND',
        message: 'Payment was not completed (Order not found on payment gateway)',
        order_id: paymentData.order_id,
      };
    }

    NotificationDispatcher.notifyEmail({
      event: 'system.payment-verification-failed',
      to: appConfig.admin_email,
      subject: 'Critical: Payment Verification Failed',
      html: emailShell(
        `
          <p style="margin:0 0 16px;">A payment verification call to the gateway threw an error.</p>
          <p style="margin:0;font-size:13px;color:#7A7168;">Order ID: ${paymentData.order_id}</p>
          <p style="margin:12px 0 0;">${errMessage || 'Unknown error'}</p>
        `,
        { eyebrow: 'System Alert', title: 'Payment verification failed' }
      ),
    }).catch((err) => logger.error('Payment failure admin alert failed:', err?.message));

    return {
      isValid: false,
      status: 'FAILED',
      message: errMessage || 'Payment verification failed',
      error: errMessage || 'Payment verification failed'
    };
  }
};

/**
 * Queries the gateway for any refund requests that have not yet been transmitted to the banking network.
 */
const getPendingRefunds = async (orderId: string) => {
  if (!juspay) {
    return { success: false as const, error: 'Payment service not configured properly' };
  }
  try {
    const response = await juspay.order.status(orderId);
    const pending = (response?.refunds || []).filter((r: GatewayRefundEntry) => r.sent_to_gateway !== true);
    return {
      success: true as const,
      maximumEligibleRefundAmount: response?.maximum_eligible_refund_amount,
      pending,
    };
  } catch (error: unknown) {
    return { success: false as const, error: (error as Error | undefined)?.message || 'Failed to check refund status' };
  }
};

/**
 * Dispatches an automated refund to the payment gateway with an idempotency key (`unique_request_id`).
 * Checks that the refund was accepted and successfully routed to the bank network (`sent_to_gateway === true`).
 * If delayed or failed (e.g., due to insufficient merchant account balance), sends an immediate alert to administrators.
 */
const refund = async (refundData: RefundData) => {
  if (!juspay) {
    return { success: false, error: 'Payment service not configured properly' };
  }

  try {
    const response = await juspay.order.refund(refundData.order_id, {
      unique_request_id: refundData.unique_request_id,
      order_id: refundData.order_id,
      amount: refundData.amount,
    });

    const entry = response?.refunds?.find(
      (r: GatewayRefundEntry) => r.unique_request_id === refundData.unique_request_id
    );

    if (!entry || entry.sent_to_gateway !== true) {
      const message = entry?.error_message || `Refund accepted but not yet sent to gateway (status: ${entry?.status || 'unknown'})`;

      NotificationDispatcher.notifyEmail({
        event: 'system.refund-not-completed',
        to: appConfig.admin_email,
        subject: 'Action needed: Gateway Refund Not Completed',
        html: emailShell(
          `
            <p style="margin:0 0 16px;">A refund request was accepted by the payment gateway but has not actually completed — no money has moved yet. This often means an insufficient merchant settlement balance and needs manual review.</p>
            <p style="margin:0;font-size:13px;color:#7A7168;">Order ID: ${refundData.order_id} · Amount: ₹${refundData.amount} · Request ID: ${refundData.unique_request_id}</p>
            <p style="margin:12px 0 0;">${message}</p>
          `,
          { eyebrow: 'System Alert', title: 'Refund not completed' }
        ),
      }).catch((err) => logger.error('Refund-not-completed admin alert failed:', err?.message));

      return { success: false, error: message, raw: response };
    }

    return {
      success: true,
      status: entry.status,
      refundId: entry.unique_request_id,
      raw: response,
    };
  } catch (error: unknown) {
    NotificationDispatcher.notifyEmail({
      event: 'system.refund-failed',
      to: appConfig.admin_email,
      subject: 'Critical: Gateway Refund Failed — Manual Action Needed',
      html: emailShell(
        `
          <p style="margin:0 0 16px;">A refund call to the payment gateway failed. This return/refund needs manual review.</p>
          <p style="margin:0;font-size:13px;color:#7A7168;">Order ID: ${refundData.order_id} · Amount: ₹${refundData.amount}</p>
          <p style="margin:12px 0 0;">${(error as Error | undefined)?.message || 'Unknown error'}</p>
        `,
        { eyebrow: 'System Alert', title: 'Gateway refund failed' }
      ),
    }).catch((err) => logger.error('Refund failure admin alert failed:', err?.message));

    return {
      success: false,
      error: (error as Error | undefined)?.message || 'Refund failed',
    };
  }
};

export const PaymentService = {
  createOrder,
  verifyPayment,
  refund,
  getPendingRefunds,
};
import { z } from 'zod';

/**
 * Validation schema for initiating a payment gateway session.
 * Requires a strictly positive numeric amount, with optional receipt IDs
 * representing single or split multi-vendor checkout orders.
 */
const createOrderValidationSchema = z.object({
  body: z.object({
    amount: z.number({ invalid_type_error: 'amount must be a number' }).positive('amount must be greater than 0'),
    currency: z.string().optional(),
    receipt: z.string().optional(),
    customer_id: z.string().optional(),

    additionalReceipts: z.array(z.string()).optional(),
  }),
});

/**
 * Validation schema for checking or verifying payment status with the gateway.
 * Requires a non-empty gateway or application order identifier.
 */
const verifyPaymentValidationSchema = z.object({
  body: z.object({
    order_id: z.string().min(1, 'order_id is required'),
  }),
});

export const PaymentValidation = {
  createOrderValidationSchema,
  verifyPaymentValidationSchema,
};

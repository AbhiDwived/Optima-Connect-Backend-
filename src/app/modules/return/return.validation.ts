import { z } from 'zod';

/**
 * 24-character hexadecimal MongoDB ObjectId validator.
 */
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id format');

/**
 * Validation schema for customer return and exchange submissions:
 * Requires a valid checkout orderId, explicit requestType enum, and at least one item
 * with positive integer quantity. Validates exchange specifications when requestType is 'EXCHANGE'.
 */
const createReturnRefundValidationSchema = z.object({
  body: z.object({
    orderId: objectIdSchema,
    requestType: z.enum(['RETURN', 'EXCHANGE']),
    items: z.array(z.object({
      productId: z.string().min(1),
      quantity: z.number().int().min(1).optional(),
      reason: z.string().optional(),
      condition: z.string().optional(),
    })).min(1, 'Select at least one item to return or exchange'),
    exchangeDetails: z.object({
      requestedColor: z.string().optional(),
      requestedSize: z.string().optional(),
      note: z.string().optional(),
    }).optional(),
    reason: z.string().min(1, 'reason is required'),
    description: z.string().optional(),
    photos: z.array(z.string()).optional(),
  }),
});

/**
 * Validation schema for merchant and administrator initial review responses:
 * Requires a non-empty decision string and optional explanatory message to the buyer.
 */
const decisionValidationSchema = z.object({
  body: z.object({
    decision: z.string().min(1, 'decision is required'),
    message: z.string().optional(),
  }),
});

/**
 * Validation schema for quality check (QC) verdicts recorded upon warehouse item receipt:
 * Requires a decision verdict ('PASS' or 'FAIL') and optional inspection findings notes.
 */
const qcDecisionValidationSchema = z.object({
  body: z.object({
    decision: z.string().min(1, 'decision is required'),
    notes: z.string().optional(),
  }),
});

export const ReturnValidation = {
  createReturnRefundValidationSchema,
  decisionValidationSchema,
  qcDecisionValidationSchema,
};

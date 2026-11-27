import { z } from 'zod';

// Helper schemas to sanitize empty string / null inputs from web forms into undefined
const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid id format');
const optionalObjectIdSchema = z.union([objectIdSchema, z.literal(''), z.null()]).optional().transform((val) => val || undefined);
const optionalDateSchema = z.union([z.coerce.date(), z.literal(''), z.null()]).optional().transform((val) => (val === '' || val === null ? undefined : val));
const optionalNumberSchema = z.union([z.number(), z.literal(''), z.null()]).optional().transform((val) => (val === '' || val === null || val === undefined ? undefined : Number(val)));

/**
 * Validates requests to create a new promotional coupon.
 * Enforces positive discount values and caps percentage discounts at 100%.
 */
const createCouponValidationSchema = z.object({
  body: z.object({
    code: z.string().min(1, 'code is required'),
    discountType: z.enum(['percentage', 'fixed'], {
      errorMap: () => ({ message: 'discountType must be "percentage" or "fixed"' }),
    }),
    discountValue: z.number().positive('discountValue must be greater than 0'),
    productId: optionalObjectIdSchema,
    sellerId: optionalObjectIdSchema,
    isActive: z.boolean().optional(),
    minOrderAmount: optionalNumberSchema,
    perUserLimit: optionalNumberSchema,
    isNewUserOnly: z.boolean().optional(),
    usageLimit: optionalNumberSchema,
    startsAt: optionalDateSchema,
    expiresAt: optionalDateSchema,
  }).refine(
    (data) => data.discountType !== 'percentage' || data.discountValue <= 100,
    { message: 'A percentage discount cannot exceed 100', path: ['discountValue'] },
  ),
});

/**
 * Validates partial updates to an existing coupon.
 */
const updateCouponValidationSchema = z.object({
  body: z.object({
    code: z.string().min(1).optional(),
    discountType: z.enum(['percentage', 'fixed']).optional(),
    discountValue: z.number().positive().optional(),
    productId: optionalObjectIdSchema,
    sellerId: optionalObjectIdSchema,
    isActive: z.boolean().optional(),
    minOrderAmount: optionalNumberSchema,
    perUserLimit: optionalNumberSchema,
    isNewUserOnly: z.boolean().optional(),
    usageLimit: optionalNumberSchema,
    startsAt: optionalDateSchema,
    expiresAt: optionalDateSchema,
  }).passthrough(),
});

/**
 * Validates coupon application requests during cart checkout.
 */
const applyCouponValidationSchema = z.object({
  body: z.object({
    code: z.string().min(1, 'code is required'),
    productId: z.string().optional(),
    totalAmount: z.number().optional(),
    userId: z.string().optional(),
  }),
});

export const CouponValidation = {
  createCouponValidationSchema,
  updateCouponValidationSchema,
  applyCouponValidationSchema,
};


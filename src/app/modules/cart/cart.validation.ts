import { z } from 'zod';

// Validates product ID, optional quantity (minimum 1), and variant parameters when adding to cart
const addToCartValidationSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'productId is required'),
    quantity: z.number().int().min(1).optional(),
    color: z.string().optional(),
    size: z.string().optional(),
    innerSlug: z.string().optional(),
    innerSubSlug: z.string().optional(),
    sku: z.string().optional(),
    couponCode: z.string().nullable().optional(),
    couponDiscount: z.number().min(0).optional(),
    variantPrice: z.number().optional(),
  }),
});

// Validates product ID and variant properties to identify the exact item to remove from cart
const removeFromCartValidationSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'productId is required'),
    color: z.string().optional(),
    size: z.string().optional(),
    innerSlug: z.string().optional(),
    innerSubSlug: z.string().optional(),
  }),
});

// Validates cart item ID and coerces quantity to an integer with a minimum of 1
const updateCartQuantityValidationSchema = z.object({
  body: z.object({
    itemId: z.string().min(1, 'itemId is required'),
    quantity: z.coerce.number().int().min(1, 'quantity must be at least 1'),
  }),
});

export const CartValidation = {
  addToCartValidationSchema,
  removeFromCartValidationSchema,
  updateCartQuantityValidationSchema,
};

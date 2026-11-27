import { z } from 'zod';

/**
 * Zod Schema: productIdBodyValidationSchema
 * 
 * Validates request payload for wishlist mutations (`/add` and `/remove`).
 * Enforces that `productId` is provided as a non-empty string in `req.body`.
 */
const productIdBodyValidationSchema = z.object({
  body: z.object({
    productId: z.string().min(1, 'productId is required'),
  }),
});

export const WishlistValidation = {
  addToWishlistValidationSchema: productIdBodyValidationSchema,
  removeFromWishlistValidationSchema: productIdBodyValidationSchema,
};


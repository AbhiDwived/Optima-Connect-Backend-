import { z } from 'zod';

/** Valid Indian GST slabs. Free-form values (e.g. 15.25) are rejected so checkout never taxes at a non-existent rate. */
const GST_SLABS = [0, 0.25, 3, 5, 12, 18, 28];
const gstRateSchema = z
  .number({ invalid_type_error: 'gstRate must be a number' })
  .refine((rate) => GST_SLABS.includes(rate), {
    message: `gstRate must be one of ${GST_SLABS.join(', ')}`,
  });

/**
 * Validation schema for individual product variants.
 * Supports dimensional attributes (size, color), custom SKUs, independent stock levels,
 * and variant-specific pricing and imagery.
 */
const variantSchema = z.object({
  innerSlug: z.string().optional(),
  innerSubSlug: z.string().optional(),
  color: z.array(z.string()).optional(),
  size: z.array(z.string()).optional(),
  baseprice: z.number().optional(),
  discount: z.number().optional(),
  finalprice: z.number().optional(),
  stock: z.number().optional(),
  description: z.string().optional(),
  variantDescription: z.string().optional(),
  sku: z.string().optional(),
  price: z.number().optional(),
  images: z.array(z.string()).optional(),
  weight: z.number().optional(),
}).passthrough();

/**
 * Validation schema for creating a new product catalog item.
 * Enforces required attributes, category assignment, and non-negative stock counts.
 * 
 * Refinements:
 * 1. Standard products must have price > 0 unless explicitly flagged as `isPriceOnRequest` (e.g. custom industrial machinery).
 * 2. `discountPrice` cannot exceed the standard selling `price`.
 */
const createProductValidationSchema = z.object({
  body: z.object({
    name: z.string().min(1, 'name is required'),
    description: z.string().min(1, 'description is required'),
    price: z.number({ invalid_type_error: 'price must be a number' }).min(0, 'price cannot be negative'),
    isPriceOnRequest: z.boolean().optional(),
    priceNeedsReview: z.boolean().optional(),
    priceCurrency: z.string().optional(),
    discountPrice: z.number().min(0).optional(),
    discountPercentage: z.number().min(0).max(100).optional(),
    gstRate: gstRateSchema.optional(),
    stockQuantity: z.number({ invalid_type_error: 'stockQuantity must be a number' }).min(0, 'stockQuantity cannot be negative'),
    category: z.string().min(1, 'category is required'),
    type: z.enum(['own', 'affiliate']).optional(),
    productImages: z.array(z.string().refine((url) => !url.includes('example.com'), { message: 'Placeholder URLs like example.com are not permitted' })).optional(),
    variants: z.array(variantSchema).optional(),
    tags: z.array(z.string()).optional(),
  }).passthrough().refine(
    (data) => data.isPriceOnRequest === true || data.price > 0,
    {
      message: 'Price must be greater than 0 for standard products (set isPriceOnRequest for quote-only products)',
      path: ['price'],
    }
  ).refine(
    (data) => !data.discountPrice || data.discountPrice <= data.price,
    {
      message: 'Discount price cannot exceed the regular price',
      path: ['discountPrice'],
    }
  ),
});

/**
 * Validation schema for partial updates to an existing product.
 * Permits partial fields while maintaining price validity and discount rules.
 */
const updateProductValidationSchema = z.object({
  body: z.object({
    name: z.string().min(1).optional(),
    description: z.string().min(1).optional(),
    price: z.number().min(0).optional(),
    isPriceOnRequest: z.boolean().optional(),
    priceNeedsReview: z.boolean().optional(),
    priceCurrency: z.string().optional(),
    discountPrice: z.number().min(0).optional(),
    discountPercentage: z.number().min(0).max(100).optional(),
    gstRate: gstRateSchema.optional(),
    stockQuantity: z.number().min(0).optional(),
    category: z.string().min(1).optional(),
    type: z.enum(['own', 'affiliate']).optional(),
    productImages: z.array(z.string().refine((url) => !url.includes('example.com'), { message: 'Placeholder URLs like example.com are not permitted' })).optional(),
    variants: z.array(variantSchema).optional(),
    tags: z.array(z.string()).optional(),
  }).passthrough().refine(
    (data) => {
      if (data.price !== undefined && data.isPriceOnRequest !== true && data.price <= 0) {
        return false;
      }
      return true;
    },
    {
      message: 'Price must be greater than 0 for standard products',
      path: ['price'],
    }
  ).refine(
    (data) => {
      if (data.discountPrice !== undefined && data.price !== undefined) {
        return data.discountPrice <= data.price;
      }
      return true;
    },
    {
      message: 'Discount price cannot exceed the regular price',
      path: ['discountPrice'],
    }
  ),
});

export const ProductValidation = {
  createProductValidationSchema,
  updateProductValidationSchema,
};

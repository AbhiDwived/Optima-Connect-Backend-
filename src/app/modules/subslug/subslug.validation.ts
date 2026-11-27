import { z } from 'zod';

/**
 * Validation schema for creating a new second-tier SubSlug taxonomy node.
 * Requires `name`, `slug`, and `parentSlug` reference while supporting optional descriptions,
 * tertiary `innerSubSlugs`, and visibility status.
 */
const createSubSlugValidationSchema = z.object({
  body: z.object({
    name: z.string({
      required_error: 'Name is required',
    }),
    slug: z.string({
      required_error: 'Slug is required',
    }),
    description: z.string().optional(),
    parentSlug: z.string({
      required_error: 'Parent Slug is required',
    }),
    innerSubSlugs: z.array(z.string()).optional(),
    status: z.boolean().optional(),
  }),
});

/**
 * Validation schema for updating an existing SubSlug node.
 * Supports partial attribute patches across all attributes.
 */
const updateSubSlugValidationSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    slug: z.string().optional(),
    description: z.string().optional(),
    parentSlug: z.string().optional(),
    innerSubSlugs: z.array(z.string()).optional(),
    status: z.boolean().optional(),
  }),
});

export const SubSlugValidation = {
  createSubSlugValidationSchema,
  updateSubSlugValidationSchema,
};
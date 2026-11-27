import { z } from 'zod';

/**
 * Validation schema for creating a new taxonomy slug node.
 * Requires `name` and `slug` while allowing optional description, nested inner slugs, and active status flag.
 */
const createSlugValidationSchema = z.object({
  body: z.object({
    name: z.string({
      required_error: 'Name is required',
    }),
    slug: z.string({
      required_error: 'Slug is required',
    }),
    description: z.string().optional(),
    innerSlugs: z.array(z.string()).optional(),
    status: z.boolean().optional(),
  }),
});

/**
 * Validation schema for updating an existing taxonomy slug node.
 * All fields are optional to support partial attribute patches.
 */
const updateSlugValidationSchema = z.object({
  body: z.object({
    name: z.string().optional(),
    slug: z.string().optional(),
    description: z.string().optional(),
    innerSlugs: z.array(z.string()).optional(),
    status: z.boolean().optional(),
  }),
});

export const SlugValidation = {
  createSlugValidationSchema,
  updateSlugValidationSchema,
};
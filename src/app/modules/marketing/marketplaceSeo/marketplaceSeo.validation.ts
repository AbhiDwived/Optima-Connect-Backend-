import { z } from 'zod';

/**
 * Zod validation schema for registering a marketplace template surface.
 * Requires surfaceType and descriptive label; indexing, schema, and priority fields are optional.
 */
const createSurfaceValidationSchema = z.object({
  body: z.object({
    surfaceType: z.enum(['category', 'productTemplate', 'sellerProfile']),
    label: z.string({ required_error: 'Label is required' }).min(1),
    url: z.string().optional(),
    indexingStatus: z.enum(['indexed', 'noindex', 'pending']).optional(),
    schemaStatus: z.enum(['implemented', 'partial', 'missing']).optional(),
    owner: z.string().optional(),
    priority: z.enum(['Critical', 'High', 'Medium', 'Low']).optional(),
    taskRef: z.string().optional(),
    notes: z.string().optional(),
  }),
});

export const MarketplaceSeoValidation = {
  createSurfaceValidationSchema,
};


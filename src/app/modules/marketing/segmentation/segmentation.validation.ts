import { z } from 'zod';

/**
 * Zod validation schema for manually applying a B2B business-type segment tag to a user.
 * Restricts input to valid commercial classifications.
 */
const setBusinessTypeTagValidationSchema = z.object({
  body: z.object({
    userId: z.string({ required_error: 'userId is required' }),
    segment: z.enum(['retail', 'dealer', 'distributor', 'wholesaler', 'manufacturer', 'exporter', 'governmentBuyer']),
  }),
});

export const SegmentationValidation = {
  setBusinessTypeTagValidationSchema,
};


import { z } from 'zod';

/** Allowed NAP consistency states */
const napStatusEnum = z.enum(['consistent', 'inconsistent', 'pending']);

/**
 * Zod validation schema for creating a new local SEO directory listing.
 * Platform and business name are mandatory; contact and NAP audit fields are optional.
 */
const createListingValidationSchema = z.object({
  body: z.object({
    platform: z.string({ required_error: 'Platform is required' }).min(1),
    name: z.string({ required_error: 'Name is required' }).min(1),
    address: z.string().optional(),
    phone: z.string().optional(),
    napStatus: napStatusEnum.optional(),
    napIssueDetail: z.string().optional(),
    reviewCount: z.number().optional(),
    avgRating: z.number().optional(),
    postingCadence: z.string().optional(),
    isGbpVerified: z.boolean().optional(),
    notes: z.string().optional(),
  }),
});

/**
 * Zod validation schema for updating an existing local SEO directory listing.
 * All properties are optional to facilitate partial updates (such as updating star ratings or notes).
 */
const updateListingValidationSchema = z.object({
  body: z.object({
    platform: z.string().min(1).optional(),
    name: z.string().min(1).optional(),
    address: z.string().optional(),
    phone: z.string().optional(),
    napStatus: napStatusEnum.optional(),
    napIssueDetail: z.string().optional(),
    reviewCount: z.number().optional(),
    avgRating: z.number().optional(),
    postingCadence: z.string().optional(),
    isGbpVerified: z.boolean().optional(),
    notes: z.string().optional(),
  }),
});

export const LocalSeoValidation = {
  createListingValidationSchema,
  updateListingValidationSchema,
};


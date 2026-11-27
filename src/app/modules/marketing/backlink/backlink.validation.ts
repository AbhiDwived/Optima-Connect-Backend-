import { z } from 'zod';

/** Allowed link statuses and follow types */
const statusEnum = z.enum(['live', 'lost', 'toxic', 'disavowed']);
const linkTypeEnum = z.enum(['dofollow', 'nofollow']);

/**
 * Zod validation schema for creating a new backlink.
 * Requires both the referring domain and internal target URL.
 */
const createBacklinkValidationSchema = z.object({
  body: z.object({
    referringDomain: z.string({ required_error: 'Referring domain is required' }).min(1),
    targetUrl: z.string({ required_error: 'Target URL is required' }).min(1),
    anchorText: z.string().optional(),
    domainRating: z.number().optional(),
    checkedVia: z.string().optional(),
    checkedAt: z.string().optional(),
    firstSeen: z.string().optional(),
    lastSeen: z.string().optional(),
    status: statusEnum.optional(),
    linkType: linkTypeEnum.optional(),
    notes: z.string().optional(),
  }),
});

/**
 * Zod validation schema for updating an existing backlink.
 * All fields are optional to facilitate partial updates (e.g., status changes or note adjustments).
 */
const updateBacklinkValidationSchema = z.object({
  body: z.object({
    referringDomain: z.string().min(1).optional(),
    targetUrl: z.string().min(1).optional(),
    anchorText: z.string().optional(),
    domainRating: z.number().optional(),
    checkedVia: z.string().optional(),
    checkedAt: z.string().optional(),
    firstSeen: z.string().optional(),
    lastSeen: z.string().optional(),
    status: statusEnum.optional(),
    linkType: linkTypeEnum.optional(),
    notes: z.string().optional(),
  }),
});

export const BacklinkValidation = {
  createBacklinkValidationSchema,
  updateBacklinkValidationSchema,
};


import { z } from 'zod';

/** Sub-schema validating keyword gap array items */
const keywordGapSchema = z.object({
  keyword: z.string().min(1),
  competitorRank: z.number().optional(),
  ourRank: z.number().optional(),
});

/**
 * Zod validation schema for creating a competitor profile.
 * Domain is mandatory; all competitive benchmarks and catalog counts are optional.
 */
const createCompetitorValidationSchema = z.object({
  body: z.object({
    domain: z.string({ required_error: 'Domain is required' }).min(1),
    domainRating: z.number().optional(),
    estMonthlyTraffic: z.number().optional(),
    categories: z.array(z.string()).optional(),
    brands: z.array(z.string()).optional(),
    productCount: z.number().optional(),
    blogCount: z.number().optional(),
    strengths: z.string().optional(),
    weaknesses: z.string().optional(),
    notes: z.string().optional(),
    screenshotUrls: z.array(z.string()).optional(),
    keywordGaps: z.array(keywordGapSchema).optional(),
    lastReviewedAt: z.string().optional(),
    lastCheckedBy: z.string().optional(),
  }),
});

export const CompetitorValidation = {
  createCompetitorValidationSchema,
};


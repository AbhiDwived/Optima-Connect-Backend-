import { z } from 'zod';

const engineEnum = z.enum(['chatgpt', 'gemini', 'perplexity', 'aiOverview']);

/**
 * Validation schema for logging an AI visibility check.
 * Requires natural language queryText, valid AI engine, and boolean brandMentioned flag.
 */
const createCheckValidationSchema = z.object({
  body: z.object({
    queryText: z.string({ required_error: 'Query text is required' }).min(1),
    engine: engineEnum,
    brandMentioned: z.boolean({ required_error: 'brandMentioned is required' }),
    citedUrl: z.string().optional(),
    screenshotUrl: z.string().optional(),
    verificationNotes: z.string().optional(),
    checkedAt: z.string().optional(),
  }),
});

/**
 * Validation schema for adding a testing prompt to the GEO prompt library.
 */
const createPromptValidationSchema = z.object({
  body: z.object({
    promptText: z.string({ required_error: 'Prompt text is required' }).min(1),
    engine: engineEnum,
    category: z.string().optional(),
  }),
});

/**
 * Validation schema for logging an actionable GEO remediation recommendation.
 */
const createRecommendationValidationSchema = z.object({
  body: z.object({
    aiVisibilityCheckId: z.string({ required_error: 'aiVisibilityCheckId is required' }),
    recommendation: z.string({ required_error: 'Recommendation text is required' }).min(1),
  }),
});

export const GeoAiValidation = {
  createCheckValidationSchema,
  createPromptValidationSchema,
  createRecommendationValidationSchema,
};


import { z } from 'zod';

/** Reusable enums for keyword attributes */
const deviceEnum = z.enum(['desktop', 'mobile', 'both']);
const intentEnum = z.enum(['informational', 'transactional', 'navigational', 'commercial']);
const sourceEnum = z.enum(['manual', 'gsc']);

/**
 * Zod validation schema for creating a single keyword.
 * Requires non-empty search term up to 200 characters.
 * All performance and SERP metrics are optional to support initial exploratory tracking.
 */
const createKeywordValidationSchema = z.object({
  body: z.object({
    term: z.string({ required_error: 'Keyword term is required' }).min(1).max(200),
    searchVolume: z.number().optional(),
    estimatedDifficulty: z.number().optional(),
    currentRank: z.number().optional(),
    clicks: z.number().optional(),
    impressions: z.number().optional(),
    ctr: z.number().optional(),
    country: z.string().optional(),
    device: deviceEnum.optional(),
    targetUrl: z.string().optional(),
    searchIntent: intentEnum.optional(),
    phaseTag: z.string().optional(),
    source: sourceEnum.optional(),
    notes: z.string().optional(),
    featuredSnippet: z.boolean().optional(),
    featuredSnippetOwner: z.string().optional(),
    peopleAlsoAsk: z.boolean().optional(),
    aiOverviewPresence: z.boolean().optional(),
    localPackPresence: z.boolean().optional(),
    competitorDomain: z.string().optional(),
    competitorRank: z.number().optional(),
    isSeasonal: z.boolean().optional(),
    seasonalNote: z.string().optional(),
  }),
});

/**
 * Zod validation schema for updating an existing keyword.
 * All fields are optional to allow partial updates (such as refreshing ranks or adding notes).
 */
const updateKeywordValidationSchema = z.object({
  body: z.object({
    term: z.string().min(1).max(200).optional(),
    searchVolume: z.number().optional(),
    estimatedDifficulty: z.number().optional(),
    currentRank: z.number().optional(),
    clicks: z.number().optional(),
    impressions: z.number().optional(),
    ctr: z.number().optional(),
    country: z.string().optional(),
    device: deviceEnum.optional(),
    targetUrl: z.string().optional(),
    searchIntent: intentEnum.optional(),
    phaseTag: z.string().optional(),
    source: sourceEnum.optional(),
    notes: z.string().optional(),
    featuredSnippet: z.boolean().optional(),
    featuredSnippetOwner: z.string().optional(),
    peopleAlsoAsk: z.boolean().optional(),
    aiOverviewPresence: z.boolean().optional(),
    localPackPresence: z.boolean().optional(),
    competitorDomain: z.string().optional(),
    competitorRank: z.number().optional(),
    isSeasonal: z.boolean().optional(),
    seasonalNote: z.string().optional(),
  }),
});

/**
 * Zod validation schema for bulk keyword CSV / spreadsheet import.
 * Enforces that at least one keyword row is provided in the payload array.
 */
const bulkImportValidationSchema = z.object({
  body: z.object({
    rows: z.array(z.record(z.any())).min(1, 'Provide at least one row'),
  }),
});

export const KeywordValidation = {
  createKeywordValidationSchema,
  updateKeywordValidationSchema,
  bulkImportValidationSchema,
};


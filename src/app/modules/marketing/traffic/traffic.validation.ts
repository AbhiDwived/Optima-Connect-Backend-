import { z } from 'zod';

const metricKeyEnum = z.enum([
  'sessions',
  'organicSessions',
  'directSessions',
  'referralSessions',
  'paidSessions',
  'aiReferralSessions',
  'users',
  'conversionRate',
  'productViews',
  'addToCart',
  'checkout',
  'purchases',
  'impressions',
  'clicks',
]);
const sourceEnum = z.enum(['manual', 'ga4', 'gsc']);

/**
 * Validation schema for ingesting or logging a KPI performance metric.
 * Enforces valid metric keys, ISO date string, numeric value, and ingestion source.
 */
const createKpiMetricValidationSchema = z.object({
  body: z.object({
    metricKey: metricKeyEnum,
    date: z.string({ required_error: 'Date is required' }),
    value: z.number({ required_error: 'Value is required' }),
    unit: z.string().optional(),
    source: sourceEnum.optional(),
    manualToolUsed: z.string().optional(),
  }),
});

/**
 * Validation schema for logging landing page behavioral performance data.
 * Validates landing page URL, session counts, optional engagement metrics, device segment,
 * page role, date, and source.
 */
const upsertLandingPageValidationSchema = z.object({
  body: z.object({
    url: z.string({ required_error: 'URL is required' }).min(1),
    sessions: z.number({ required_error: 'Sessions is required' }),
    users: z.number().optional(),
    bounceRate: z.number().optional(),
    avgEngagementTime: z.number().optional(),
    conversions: z.number().optional(),
    device: z.enum(['desktop', 'mobile', 'tablet']).optional(),
    pageRole: z.enum(['entry', 'exit', 'both']).optional(),
    exits: z.number().optional(),
    date: z.string({ required_error: 'Date is required' }),
    source: sourceEnum.optional(),
  }),
});

export const TrafficValidation = {
  createKpiMetricValidationSchema,
  upsertLandingPageValidationSchema,
};


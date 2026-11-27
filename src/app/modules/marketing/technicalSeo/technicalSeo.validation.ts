import { z } from 'zod';

const cwvEnum = z.enum(['pass', 'fail', 'unknown']);

/**
 * Validation schema for recording a new technical SEO snapshot.
 * Validates Core Web Vitals status values, numeric metric scores (LCP, CLS, INP),
 * indexing numbers, and operational audit notes.
 */
const createSnapshotValidationSchema = z.object({
  body: z.object({
    cwvMobileStatus: cwvEnum.optional(),
    cwvDesktopStatus: cwvEnum.optional(),
    clsMobile: z.number().optional(),
    lcpMobile: z.number().optional(),
    inpMobile: z.number().optional(),
    clsDesktop: z.number().optional(),
    lcpDesktop: z.number().optional(),
    inpDesktop: z.number().optional(),
    indexedPages: z.number().optional(),
    excludedPages: z.number().optional(),
    sitemapStatus: z.string().optional(),
    sitemapLastSubmitted: z.string().optional(),
    robotsStatus: z.string().optional(),
    sslExpiryDate: z.string().optional(),
    notes: z.string().optional(),
  }),
});

/**
 * Validation schema for logging an on-page crawl defect.
 * Validates issue type taxonomy, required source pageUrl, optional destination targetUrl,
 * defect description, and linked SEO roadmap task reference.
 */
const createIssueValidationSchema = z.object({
  body: z.object({
    type: z.enum([
      'brokenLink',
      'brokenImage',
      'orphanPage',
      'redirectChain',
      'duplicateTitle',
      'duplicateMetaDescription',
      'missingAltText',
      'thinContent',
      'badSlug',
      'missingCanonical',
      'conflictingCanonical',
    ]),
    pageUrl: z.string({ required_error: 'Page URL is required' }).min(1),
    targetUrl: z.string().optional(),
    detail: z.string().optional(),
    taskRef: z.string().optional(),
  }),
});

/**
 * Validation schema for establishing a server URL redirection rule.
 * Enforces valid origin and destination paths, supported HTTP status codes (301 or 302),
 * and active status flags.
 */
const createRedirectValidationSchema = z.object({
  body: z.object({
    fromPath: z.string({ required_error: 'From path is required' }).min(1),
    toPath: z.string({ required_error: 'To path is required' }).min(1),
    statusCode: z.union([z.literal(301), z.literal(302)]).optional(),
    isActive: z.boolean().optional(),
    notes: z.string().optional(),
  }),
});

export const TechnicalSeoValidation = {
  createSnapshotValidationSchema,
  createIssueValidationSchema,
  createRedirectValidationSchema,
};


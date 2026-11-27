import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { TechnicalSeoController } from './technicalSeo.controller';
import { TechnicalSeoValidation } from './technicalSeo.validation';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/technical-seo/summary
 * Purpose: Retrieve high-level summary metrics (CWV pass rate, open issues count, active redirects, schema coverage).
 * Access Control: Restricted to 'marketing' role (and superAdmin/admin).
 */
router.get('/summary', auth('marketing'), TechnicalSeoController.getSummary);

/**
 * Route: GET /api/v1/marketing/technical-seo/banner
 * Purpose: Retrieve data accuracy warning banner alerting marketers if audit data might be compromised by pending SSR fixes.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/banner', auth('marketing'), TechnicalSeoController.getDataAccuracyBanner);

/**
 * Route: POST /api/v1/marketing/technical-seo/snapshots
 * Purpose: Record a new point-in-time Technical SEO audit snapshot (Core Web Vitals, index counts, SSL expiry).
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates payload using `createSnapshotValidationSchema`.
 */
router.post(
  '/snapshots',
  auth('marketing'),
  validateRequest(TechnicalSeoValidation.createSnapshotValidationSchema),
  TechnicalSeoController.createSnapshot
);

/**
 * Route: GET /api/v1/marketing/technical-seo/snapshots/latest
 * Purpose: Fetch the most recent technical snapshot for live dashboard gauges.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/snapshots/latest', auth('marketing'), TechnicalSeoController.getLatestSnapshot);

/**
 * Route: GET /api/v1/marketing/technical-seo/snapshots
 * Purpose: Retrieve chronological snapshot audit history to visualize performance trends over time.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/snapshots', auth('marketing'), TechnicalSeoController.getSnapshotHistory);

/**
 * Route: POST /api/v1/marketing/technical-seo/issues
 * Purpose: Log an on-page crawl issue (broken link, duplicate title, missing canonical, etc.).
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates issue details using `createIssueValidationSchema`.
 */
router.post(
  '/issues',
  auth('marketing'),
  validateRequest(TechnicalSeoValidation.createIssueValidationSchema),
  TechnicalSeoController.createIssue
);

/**
 * Route: GET /api/v1/marketing/technical-seo/issues
 * Purpose: Fetch filterable list of technical and on-page crawl defects (by status, type, pageUrl).
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/issues', auth('marketing'), TechnicalSeoController.getIssues);

/**
 * Route: PUT /api/v1/marketing/technical-seo/issues/:id
 * Purpose: Update defect details or transition defect lifecycle status ('open' -> 'fixed').
 * Access Control: Restricted to 'marketing' role.
 */
router.put('/issues/:id', auth('marketing'), TechnicalSeoController.updateIssue);

/**
 * Route: DELETE /api/v1/marketing/technical-seo/issues/:id
 * Purpose: Remove an on-page defect entry from the tracking register.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/issues/:id', auth('marketing'), TechnicalSeoController.deleteIssue);

/**
 * Route: POST /api/v1/marketing/technical-seo/redirects
 * Purpose: Establish a new server-side URL redirect rule (301 Permanent or 302 Temporary).
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates paths and status codes via `createRedirectValidationSchema`.
 */
router.post(
  '/redirects',
  auth('marketing'),
  validateRequest(TechnicalSeoValidation.createRedirectValidationSchema),
  TechnicalSeoController.createRedirect
);

/**
 * Route: GET /api/v1/marketing/technical-seo/redirects
 * Purpose: Retrieve all active and inactive URL redirect rules.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/redirects', auth('marketing'), TechnicalSeoController.getRedirects);

/**
 * Route: PUT /api/v1/marketing/technical-seo/redirects/:id
 * Purpose: Modify destination target path or toggle active status of a redirect rule.
 * Access Control: Restricted to 'marketing' role.
 */
router.put('/redirects/:id', auth('marketing'), TechnicalSeoController.updateRedirect);

/**
 * Route: DELETE /api/v1/marketing/technical-seo/redirects/:id
 * Purpose: Delete a URL redirection rule.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/redirects/:id', auth('marketing'), TechnicalSeoController.deleteRedirect);

/**
 * Route: GET /api/v1/marketing/technical-seo/schema-coverage
 * Purpose: Retrieve implementation status across all Schema.org structured data types.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/schema-coverage', auth('marketing'), TechnicalSeoController.getSchemaCoverage);

/**
 * Route: PUT /api/v1/marketing/technical-seo/schema-coverage/:schemaType
 * Purpose: Update implementation maturity ('implemented' | 'partial' | 'missing') for a specific Schema.org type.
 * Access Control: Restricted to 'marketing' role.
 */
router.put('/schema-coverage/:schemaType', auth('marketing'), TechnicalSeoController.updateSchemaCoverage);

/**
 * Route: POST /api/v1/marketing/technical-seo/js-errors
 * Purpose: Ingest client-side JavaScript execution errors reported during Googlebot crawl rendering.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/js-errors', auth('marketing'), TechnicalSeoController.logJsError);

/**
 * Route: POST /api/v1/marketing/technical-seo/structured-data-tests
 * Purpose: Log an individual Schema.org rich snippet verification test result against a URL.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/structured-data-tests', auth('marketing'), TechnicalSeoController.addStructuredDataTest);

/**
 * Route: GET /api/v1/marketing/technical-seo/structured-data-tests
 * Purpose: Retrieve recent structured data validation logs.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/structured-data-tests', auth('marketing'), TechnicalSeoController.getStructuredDataTests);

/**
 * Route: GET /api/v1/marketing/technical-seo/validate/robots
 * Purpose: Live fetch and validate target robots.txt with strict SSRF loopback protections.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/validate/robots', auth('marketing'), TechnicalSeoController.validateRobotsTxt);

/**
 * Route: GET /api/v1/marketing/technical-seo/validate/sitemap
 * Purpose: Live fetch and inspect target XML sitemap with strict SSRF loopback protections.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/validate/sitemap', auth('marketing'), TechnicalSeoController.validateSitemap);

export const TechnicalSeoRoutes = router;


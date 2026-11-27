import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { TrafficController } from './traffic.controller';
import { TrafficValidation } from './traffic.validation';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/traffic/summary
 * Purpose: Retrieve aggregated traffic KPIs (total sessions, organic share, conversion rate, impressions).
 * Access Control: Restricted to 'marketing' role (and superAdmin/admin).
 */
router.get('/summary', auth('marketing'), TrafficController.getSummary);

/**
 * Route: GET /api/v1/marketing/traffic/funnel
 * Purpose: Retrieve eCommerce funnel stage drop-offs (productViews -> addToCart -> checkout -> purchases).
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/funnel', auth('marketing'), TrafficController.getFunnel);

/**
 * Route: POST /api/v1/marketing/traffic/kpi
 * Purpose: Log an individual KPI metric data point.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates payload structure using `createKpiMetricValidationSchema`.
 */
router.post(
  '/kpi',
  auth('marketing'),
  validateRequest(TrafficValidation.createKpiMetricValidationSchema),
  TrafficController.createKpiMetric
);

/**
 * Route: GET /api/v1/marketing/traffic/kpi
 * Purpose: Query KPI time-series metrics filtered by key and date range.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/kpi', auth('marketing'), TrafficController.getKpiMetrics);

/**
 * Route: DELETE /api/v1/marketing/traffic/kpi/:id
 * Purpose: Remove an errant or deprecated KPI metric entry.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/kpi/:id', auth('marketing'), TrafficController.deleteKpiMetric);

/**
 * Route: POST /api/v1/marketing/traffic/landing-pages
 * Purpose: Upsert landing page session, bounce, and conversion metrics.
 * Access Control: Restricted to 'marketing' role.
 * Validation: Validates landing page payload using `upsertLandingPageValidationSchema`.
 */
router.post(
  '/landing-pages',
  auth('marketing'),
  validateRequest(TrafficValidation.upsertLandingPageValidationSchema),
  TrafficController.upsertLandingPage
);

/**
 * Route: GET /api/v1/marketing/traffic/landing-pages
 * Purpose: List top landing pages ranked by traffic volume.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/landing-pages', auth('marketing'), TrafficController.getLandingPages);

/**
 * Route: DELETE /api/v1/marketing/traffic/landing-pages/:id
 * Purpose: Delete an individual landing page metric record.
 * Access Control: Restricted to 'marketing' role.
 */
router.delete('/landing-pages/:id', auth('marketing'), TrafficController.deleteLandingPage);

/**
 * Route: GET /api/v1/marketing/traffic/entry-exit
 * Purpose: Retrieve breakdown of landing URLs segmented by role ('entry' vs 'exit' vs 'both').
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/entry-exit', auth('marketing'), TrafficController.getEntryExitBreakdown);

/**
 * Route: POST /api/v1/marketing/traffic/page-speed
 * Purpose: Record Google PageSpeed Insights mobile and desktop Lighthouse scores for a URL.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/page-speed', auth('marketing'), TrafficController.logPageSpeed);

/**
 * Route: GET /api/v1/marketing/traffic/page-speed
 * Purpose: Retrieve page speed audit history for performance monitoring.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/page-speed', auth('marketing'), TrafficController.getPageSpeedHistory);

/**
 * Route: POST /api/v1/marketing/traffic/clarity-links
 * Purpose: Configure or update Microsoft Clarity heatmap/recording deep link for a target URL.
 * Access Control: Restricted to 'marketing' role.
 */
router.post('/clarity-links', auth('marketing'), TrafficController.setClarityLink);

/**
 * Route: GET /api/v1/marketing/traffic/clarity-links
 * Purpose: Fetch all configured Microsoft Clarity session recording deep links.
 * Access Control: Restricted to 'marketing' role.
 */
router.get('/clarity-links', auth('marketing'), TrafficController.getClarityLinks);

export const TrafficRoutes = router;


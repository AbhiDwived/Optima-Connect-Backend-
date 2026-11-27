import express from 'express';
import { auth } from '../../../middlewares/auth';
import { MarketplaceAnalyticsController } from './marketplaceAnalytics.controller';

const router = express.Router();

/**
 * GET /api/v1/marketing/marketplace-analytics/summary
 * Retrieves headline vendor statistics: pending applications, total marketplace sellers, and active sellers.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/summary', auth('marketing'), MarketplaceAnalyticsController.getSummary);

/**
 * GET /api/v1/marketing/marketplace-analytics/vendor-lifecycle
 * Returns breakdown of seller onboarding pipeline (pending, approved, rejected) and the 15 most recent applications.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/vendor-lifecycle', auth('marketing'), MarketplaceAnalyticsController.getVendorLifecycle);

/**
 * GET /api/v1/marketing/marketplace-analytics/vendor-activity
 * Computes active vs inactive vendor engagement based on live catalog listings and 30-day order fulfillment.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/vendor-activity', auth('marketing'), MarketplaceAnalyticsController.getVendorActivity);

/**
 * GET /api/v1/marketing/marketplace-analytics/vendor-ratings
 * Returns marketplace sellers ranked by customer ratings, review volume, and verification badge status.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/vendor-ratings', auth('marketing'), MarketplaceAnalyticsController.getVendorRatings);

/**
 * GET /api/v1/marketing/marketplace-analytics/vendor-leads
 * Aggregates inbound B2B product inquiries to reveal which vendors generate the highest lead volume.
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/vendor-leads', auth('marketing'), MarketplaceAnalyticsController.getVendorLeads);

/**
 * GET /api/v1/marketing/marketplace-analytics/top-vendors
 * Retrieves the highest performing marketplace vendors sorted by gross merchandise value (GMV).
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/top-vendors', auth('marketing'), MarketplaceAnalyticsController.getTopVendors);

export const MarketplaceAnalyticsRoutes = router;

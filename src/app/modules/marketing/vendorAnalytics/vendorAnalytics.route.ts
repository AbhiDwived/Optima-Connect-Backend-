import express from 'express';
import { auth } from '../../../middlewares/auth';
import { VendorAnalyticsController } from './vendorAnalytics.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/vendor-analytics/summary
 * Purpose: Retrieve macro vendor ecosystem KPIs (total vendors, average platform growth score, top-ranked vendor).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/summary', auth('marketing'), VendorAnalyticsController.getSummary);

/**
 * Route: GET /api/v1/marketing/vendor-analytics/weights
 * Purpose: Retrieve the active algorithmic weights used for calculating Vendor Growth Scores.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/weights', auth('marketing'), VendorAnalyticsController.getWeights);

/**
 * Route: PUT /api/v1/marketing/vendor-analytics/weights
 * Purpose: Update the algorithmic weights (sales, productViews, inquiries, conversionRate).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.put('/weights', auth('marketing'), VendorAnalyticsController.updateWeights);

/**
 * Route: GET /api/v1/marketing/vendor-analytics
 * Purpose: Retrieve ranked list of all platform merchants with individual performance metrics and growth scores.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), VendorAnalyticsController.getVendorAnalytics);

export const VendorAnalyticsRoutes = router;


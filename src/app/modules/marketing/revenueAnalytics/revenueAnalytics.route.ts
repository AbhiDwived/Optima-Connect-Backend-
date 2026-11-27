import express from 'express';
import { auth } from '../../../middlewares/auth';
import { RevenueAnalyticsController } from './revenueAnalytics.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/revenue-analytics/metrics
 * Purpose: Retrieve core e-commerce financial KPIs including revenue, AOV, repeat purchase rates,
 *          Customer Lifetime Value (CLV), Customer Acquisition Cost (CAC), and Marketing ROI.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/metrics', auth('marketing'), RevenueAnalyticsController.getRevenueMetrics);

export const RevenueAnalyticsRoutes = router;


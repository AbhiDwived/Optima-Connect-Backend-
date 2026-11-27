import express from 'express';
import { auth } from '../../../middlewares/auth';
import { ProductPerformanceController } from './productPerformance.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/product-performance/summary
 * Purpose: Retrieve high-level aggregate catalog metrics (total products, views, revenue, low stock counts).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/summary', auth('marketing'), ProductPerformanceController.getSummary);

/**
 * Route: GET /api/v1/marketing/product-performance/rankings
 * Purpose: Retrieve categorized product leaderboards (most viewed, most wishlisted, top revenue, low performers, inventory risks).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/rankings', auth('marketing'), ProductPerformanceController.getRankings);

export const ProductPerformanceRoutes = router;


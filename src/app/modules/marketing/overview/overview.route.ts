import express from 'express';
import { auth } from '../../../middlewares/auth';
import { OverviewController } from './overview.controller';

const router = express.Router();

/**
 * GET /api/v1/marketing/overview
 * Fetches the core SEO operations overview:
 * - High-level KPIs (total tasks, % complete, overdue count, blocked count)
 * - Per-phase breakdown (Phase 0 through 5)
 * - Immediate bottlenecks (overdue and blocked tasks)
 * - Critical Phase 0 launch-blocker check
 * - Recent 10 task changelog entries
 * Restricted to authenticated users with the 'marketing' role.
 */
router.get('/', auth('marketing'), OverviewController.getOverview);

export const MarketingOverviewRoutes = router;

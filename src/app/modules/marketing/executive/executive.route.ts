import express from 'express';
import { auth } from '../../../middlewares/auth';
import { ExecutiveController } from './executive.controller';

const router = express.Router();

/**
 * GET /api/v1/marketing/executive/summary
 * Retrieves high-level executive dashboard intelligence across revenue, traffic,
 * inbound leads, marketplace vendor performance, AI visibility score, and SEO task velocity.
 * Restricted to authenticated users with the 'marketing' (or higher) role.
 */
router.get('/summary', auth('marketing'), ExecutiveController.getExecutiveSummary);

export const ExecutiveRoutes = router;

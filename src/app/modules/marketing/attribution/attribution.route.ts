import express from 'express';
import { auth } from '../../../middlewares/auth';
import { AttributionController } from './attribution.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/attribution/revenue-by-channel
 * Purpose: Retrieve multi-channel revenue attribution analyzing lead acquisition touchpoints
 *          and order revenue (SEO, Google Ads, Facebook, WhatsApp, Email, Direct).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/revenue-by-channel', auth('marketing'), AttributionController.getRevenueByChannel);

export const AttributionRoutes = router;


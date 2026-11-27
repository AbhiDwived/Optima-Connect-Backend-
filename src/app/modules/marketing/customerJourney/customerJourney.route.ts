import express from 'express';
import { auth } from '../../../middlewares/auth';
import { CustomerJourneyController } from './customerJourney.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/customer-journey/funnel
 * Purpose: Retrieve stage-by-stage storefront conversion funnel metrics and drop-off rates.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/funnel', auth('marketing'), CustomerJourneyController.getFunnel);

/**
 * Route: GET /api/v1/marketing/customer-journey/entry-overview
 * Purpose: Check customer entry channel and device breakdown instrumentation availability.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/entry-overview', auth('marketing'), CustomerJourneyController.getEntryOverview);

export const CustomerJourneyRoutes = router;


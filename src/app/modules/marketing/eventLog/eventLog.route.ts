import express from 'express';
import { auth } from '../../../middlewares/auth';
import validateRequest from '../../../middlewares/validateRequest';
import { EventLogController } from './eventLog.controller';
import { EventLogValidation } from './eventLog.validation';
import { eventTrackRateLimiter } from '../../../middlewares/rateLimiter';

const router = express.Router();

/**
 * Route: POST /api/v1/marketing/event-log/track
 * Purpose: Ingest storefront user interaction events (clicks, searches, cart actions).
 * Access: Public (rate-limited via eventTrackRateLimiter to prevent flood attacks).
 * Middleware: eventTrackRateLimiter, validateRequest(trackEventValidationSchema).
 */
router.post(
  '/track',
  eventTrackRateLimiter,
  validateRequest(EventLogValidation.trackEventValidationSchema),
  EventLogController.track
);

/**
 * Route: GET /api/v1/marketing/event-log/summary
 * Purpose: Retrieve a 30-day aggregated summary of telemetry events and unique visitor counts.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/summary', auth('marketing'), EventLogController.getSummary);
router.get('/timeline', auth('marketing'), EventLogController.getTimeline);
router.get('/live-sessions', auth('marketing'), EventLogController.getLiveSessions);

/**
 * Route: GET /api/v1/marketing/event-log
 * Purpose: Query and filter raw telemetry log entries with support for type, session, and date range filters.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), EventLogController.getEvents);

export const EventLogRoutes = router;


import express from 'express';
import { ShiprocketControllers } from './shiprocket.controller';

const router = express.Router();

/**
 * Route: POST /api/v1/logistics-webhook/events
 * Description: Public receiver endpoint for inbound Shiprocket logistics webhook events.
 * Access / Role: Webhook / Shiprocket Event Dispatcher.
 * Business Intent:
 *  - Shiprocket notifies Optima Connect in real-time as shipments traverse carrier networks
 *    (e.g., AWB assigned, pickup scheduled, in-transit, out for delivery, delivered, RTO initiated).
 *  - Token validation (`x-api-key` or `x-webhook-token`) is enforced in the controller handler
 *    against `SHIPROCKET_WEBHOOK_TOKEN` to prevent spoofed status injections.
 */
router.post('/events', ShiprocketControllers.webhookHandler);

export const LogisticsWebhookRoutes = router;


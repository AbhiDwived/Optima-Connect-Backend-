import express from 'express';
import { auth } from '../../../middlewares/auth';
import { SystemHealthController } from './systemHealth.controller';

const router = express.Router();

/**
 * Route: GET /api/v1/marketing/system-health
 * Purpose: Retrieve real-time operational status of backend services, including server uptime,
 *          Node memory consumption, database connectivity, and registered background cron jobs.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), SystemHealthController.getSystemHealth);

export const SystemHealthRoutes = router;


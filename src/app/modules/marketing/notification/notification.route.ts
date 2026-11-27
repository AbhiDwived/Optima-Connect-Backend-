import express from 'express';
import { auth } from '../../../middlewares/auth';
import { NotificationController } from './notification.controller';

const router = express.Router();

/**
 * Route: POST /api/v1/marketing/notification/scan
 * Purpose: Manually trigger an operational scan (overdue/blocked tasks, keyword rank drops, SSL expiry, content reviews, lead reminders).
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.post('/scan', auth('marketing'), NotificationController.runScan);

/**
 * Route: GET /api/v1/marketing/notification
 * Purpose: Retrieve recent in-app notifications with optional read status filtering.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/', auth('marketing'), NotificationController.getNotifications);

/**
 * Route: GET /api/v1/marketing/notification/unread-count
 * Purpose: Retrieve count of unread notifications for UI badge counters.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/unread-count', auth('marketing'), NotificationController.getUnreadCount);

/**
 * Route: POST /api/v1/marketing/notification/read-all
 * Purpose: Mark all unread notifications as read in bulk.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.post('/read-all', auth('marketing'), NotificationController.markAllRead);

/**
 * Route: PATCH /api/v1/marketing/notification/:id/read
 * Purpose: Mark a specific notification as read by its ID.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.patch('/:id/read', auth('marketing'), NotificationController.markRead);

/**
 * Route: GET /api/v1/marketing/notification/preferences
 * Purpose: Retrieve alert category enablement toggles.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.get('/preferences', auth('marketing'), NotificationController.getPreferences);

/**
 * Route: PUT /api/v1/marketing/notification/preferences/:type
 * Purpose: Enable or disable alerts for a specific notification type.
 * Access: Restricted to users with 'marketing' permission.
 * Middleware: auth('marketing').
 */
router.put('/preferences/:type', auth('marketing'), NotificationController.updatePreference);

export const NotificationRoutes = router;


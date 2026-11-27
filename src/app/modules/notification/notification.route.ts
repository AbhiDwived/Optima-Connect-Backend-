import express from 'express';
import { NotificationController } from './notification.controller';
import authenticate from '../../middlewares/authenticate';

const router = express.Router();

/**
 * GET /api/v1/notification
 * Retrieves paginated in-app notifications for the authenticated user,
 * along with the total unread badge count.
 * Requires an authenticated user session.
 */
router.get('/', authenticate, NotificationController.getUserNotifications);

/**
 * PATCH /api/v1/notification/:id/read
 * Marks an individual notification as read.
 * Validates ownership ensuring only the notification recipient can mark it as read.
 * Requires an authenticated user session.
 */
router.patch('/:id/read', authenticate, NotificationController.markAsRead);

/**
 * GET /api/v1/notification/unread-count
 * Returns the numeric count of unread notifications for navbar badges and UI counters.
 * Requires an authenticated user session.
 */
router.get('/unread-count', authenticate, NotificationController.getUnreadCount);

/**
 * PATCH /api/v1/notification/mark-all-read
 * Bulk marks all active unread notifications as read for the authenticated caller.
 * Requires an authenticated user session.
 */
router.patch('/mark-all-read', authenticate, NotificationController.markAllAsRead);

export const NotificationRoutes = router;

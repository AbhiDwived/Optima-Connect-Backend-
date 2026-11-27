import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../../utils/catchAsync';
import sendResponse from '../../../utils/sendResponse';
import { NotificationService } from './notification.service';

/**
 * Controller: Runs an immediate operational scan for tasks, keywords, SSL, content, and reminders.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with success confirmation.
 */
const runScan = catchAsync(async (req: Request, res: Response) => {
  await NotificationService.runScan();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Scan completed successfully', data: null });
});

/**
 * Controller: Retrieves a list of marketing alerts with optional read status filter.
 * Request: req.query containing optional isRead boolean string.
 * Response: 200 OK with array of notifications.
 */
const getNotifications = catchAsync(async (req: Request, res: Response) => {
  const result = await NotificationService.getNotifications(req.query);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Notifications retrieved successfully', data: result });
});

/**
 * Controller: Retrieves count of active unread notifications.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with unread count.
 */
const getUnreadCount = catchAsync(async (req: Request, res: Response) => {
  const count = await NotificationService.getUnreadCount();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Unread count retrieved successfully', data: { count } });
});

/**
 * Controller: Marks a single notification as read.
 * Request: req.params.id - Notification ID.
 * Response: 200 OK with confirmation.
 */
const markRead = catchAsync(async (req: Request, res: Response) => {
  await NotificationService.markRead(req.params.id);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Marked as read', data: null });
});

/**
 * Controller: Marks all unread notifications as read.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with confirmation.
 */
const markAllRead = catchAsync(async (req: Request, res: Response) => {
  await NotificationService.markAllRead();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'All marked as read', data: null });
});

/**
 * Controller: Retrieves user preference toggles for each notification category.
 * Request: None required (uses standard authorization context).
 * Response: 200 OK with array of preferences.
 */
const getPreferences = catchAsync(async (req: Request, res: Response) => {
  const result = await NotificationService.getPreferences();
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Preferences retrieved successfully', data: result });
});

/**
 * Controller: Updates the enablement preference for a specific alert type.
 * Request: req.params.type - Notification type; req.body - { isEnabled: boolean }.
 * Response: 200 OK with updated preference.
 */
const updatePreference = catchAsync(async (req: Request, res: Response) => {
  const { type } = req.params;
  const { isEnabled } = req.body;
  const result = await NotificationService.updatePreference(type as never, isEnabled);
  sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Preference updated successfully', data: result });
});

export const NotificationController = {
  runScan,
  getNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  getPreferences,
  updatePreference,
};


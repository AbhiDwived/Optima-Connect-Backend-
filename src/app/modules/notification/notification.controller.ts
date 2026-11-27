import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { NotificationService } from './notification.service';
import logger from '../../utils/logger';

/**
 * Retrieves the notification inbox for the authenticated user (`req.user._id`).
 * Returns notifications sorted newest first up to the specified `limit`
 * alongside the current total unread counter.
 */
export const getUserNotifications = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user._id;
	const limit = parseInt(req.query.limit as string) || 20;

	logger.info('Backend: Fetching notifications for userId:', userId);
	const notifications = await NotificationService.getUserNotifications(userId, limit);
	const unreadCount = await NotificationService.getUnreadCount(userId);

	logger.info('Backend: Found notifications:', notifications.length, 'unread:', unreadCount);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Notifications fetched successfully',
		data: {
			notifications,
			unreadCount
		},
	});
});

/**
 * Marks a specific notification as read.
 * Validates that the requested notification belongs to `req.user._id` before mutating,
 * preventing cross-tenant unauthorized state changes.
 */
export const markAsRead = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const userId = req.user._id;

	const notification = await NotificationService.getUserNotifications(userId, 1000);
	const targetNotification = notification.find(n => n._id.toString() === id);

	if (!targetNotification) {
		return sendResponse(res, {
			statusCode: httpStatus.NOT_FOUND,
			success: false,
			message: 'Notification not found',
			data: null,
		});
	}

	const result = await NotificationService.markAsRead(id);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Notification marked as read',
		data: result,
	});
});

/**
 * Fetches the count of unread notifications for the caller (`req.user._id`).
 * Used primarily for real-time header bell badges and notification counters.
 */
export const getUnreadCount = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user._id;

	const count = await NotificationService.getUnreadCount(userId);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Unread count fetched successfully',
		data: { unreadCount: count },
	});
});

/**
 * Marks all pending unread notifications as read for `req.user._id`.
 * Executes an atomic bulk update on unread items belonging to the caller.
 */
export const markAllAsRead = catchAsync(async (req: Request, res: Response) => {
	const userId = req.user._id;

	const { Notification } = await import('./notification.model');
	await Notification.updateMany(
		{ user: userId, isRead: false },
		{ isRead: true }
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'All notifications marked as read',
		data: null,
	});
});

export const NotificationController = {
	getUserNotifications,
	markAsRead,
	getUnreadCount,
	markAllAsRead
};

import { Notification } from './notification.model';
import { User } from '../user/user.model';
import logger from '../../utils/logger';

export const NotificationService = {

	/**
	 * Creates and delivers an in-app notification to a seller regarding an updated marketplace commission rate.
	 * Formats a descriptive message detailing the change, effective date, and administrative rationale.
	 */
	createCommissionNotification: async (
		sellerEmail: string,
		oldPercentage: number,
		newPercentage: number,
		effectiveDate: Date,
		reason: string,
		changedBy: string
	) => {

		const user = await User.findOne({ email: sellerEmail });
		if (!user) {
			throw new Error('User not found for seller email');
		}

		const message = `Your commission rate has been updated from ${oldPercentage}% to ${newPercentage}%. This change will be effective from ${effectiveDate.toLocaleDateString()}. ${reason ? `Reason: ${reason}` : ''}`;

		const notification = await Notification.create({
			user: user._id,
			type: 'commission_update',
			message,
			link: '/dashboard/seller',
			triggeredBy: user._id, // The seller this notification is about, not the admin who made the change
			metadata: {
				oldPercentage,
				newPercentage,
				effectiveDate,
				reason,
				changedBy
			}
		});

		return notification;
	},

	/**
	 * Retrieves notifications addressed to the specified user,
	 * populating details of the user who triggered the alert, sorted newest first.
	 */
	getUserNotifications: async (userId: string, limit: number = 20) => {
		logger.info('Service: Querying notifications for userId:', userId);
		const notifications = await Notification.find({ user: userId })
			.populate('triggeredBy', 'email name')
			.sort({ createdAt: -1 })
			.limit(limit);
		logger.info('Service: Query result:', notifications.length, 'notifications found');
		return notifications;
	},

	/**
	 * Updates the read flag of a specific notification document to true.
	 */
	markAsRead: async (notificationId: string) => {
		return Notification.findByIdAndUpdate(
			notificationId,
			{ isRead: true },
			{ new: true }
		);
	},

	/**
	 * Computes the total number of unread notifications for a user.
	 */
	getUnreadCount: async (userId: string) => {
		return Notification.countDocuments({ 
			user: userId, 
			isRead: false 
		});
	},

	/**
	 * Retention maintenance job that prunes read notifications older than a given number of days.
	 */
	deleteOldNotifications: async (daysOld: number = 30) => {
		const cutoffDate = new Date();
		cutoffDate.setDate(cutoffDate.getDate() - daysOld);

		return Notification.deleteMany({
			createdAt: { $lt: cutoffDate },
			isRead: true
		});
	},

	/**
	 * Generic factory method to generate and persist a notification record.
	 */
	createNotification: async (data: {
		user: string;
		type: string;
		message: string;
		link?: string;
		triggeredBy?: string;
	}) => {
		return Notification.create(data);
	}
};

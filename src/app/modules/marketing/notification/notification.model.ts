import { Schema, model } from 'mongoose';
import { IMarketingNotification, INotificationPreference } from './notification.interface';

const TYPE_ENUM = [
  'taskOverdue',
  'taskBlocked',
  'rankDrop',
  'sslExpiring',
  'contentReviewDue',
  'automationTriggered',
  'leadFollowUp',
];

/**
 * Mongoose schema for in-app marketing notifications.
 */
const notificationSchema = new Schema<IMarketingNotification>(
  {
    type: { type: String, enum: TYPE_ENUM, required: true },
    severity: { type: String, enum: ['critical', 'high', 'medium', 'low'], default: 'medium' },
    title: { type: String, required: true },
    message: { type: String, required: true },
    entityType: { type: String },
    entityId: { type: String },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Compound index on isRead and createdAt (descending).
 * Optimizes fetching unread notifications and badge counters in notification bars.
 */
notificationSchema.index({ isRead: 1, createdAt: -1 });

/**
 * Compound index on type and entityId.
 * Accelerates duplicate alert detection so the scanner doesn't create duplicate unread notifications for the same entity.
 */
notificationSchema.index({ type: 1, entityId: 1 });

/**
 * Mongoose schema for user notification preferences.
 */
const preferenceSchema = new Schema<INotificationPreference>(
  {
    type: { type: String, enum: TYPE_ENUM, required: true, unique: true },
    isEnabled: { type: Boolean, default: true },
  },
  { timestamps: false }
);

export const MarketingNotification = model<IMarketingNotification>(
  'MarketingNotification',
  notificationSchema
);
export const NotificationPreference = model<INotificationPreference>(
  'MarketingNotificationPreference',
  preferenceSchema
);


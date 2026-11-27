import { Schema, model, Types } from 'mongoose';

/** Supported delivery mediums for external multichannel notifications */
export type TNotificationChannel = 'sms' | 'email' | 'whatsapp';

/** Final delivery attempt outcome for external dispatch providers */
export type TNotificationStatus = 'sent' | 'failed';

/**
 * Audit log entry recording an external notification dispatch attempt (SMS, Email, WhatsApp).
 * Captures provider responses, delivery status, and retry metrics to diagnose communication issues.
 */
export interface TNotificationLog {
  /** Business event triggering the alert (e.g., 'checkout.order-placed', 'auth.otp') */
  event: string;
  /** Delivery medium utilized for the message */
  channel: TNotificationChannel;
  /** Optional reference to the registered user recipient */
  recipientId?: Types.ObjectId;
  /** Destination phone number (E.164 format) or email address */
  recipientContact: string;
  /** Vendor or system template identifier used to render message content */
  templateId: string;
  /** Dispatch outcome status */
  status: TNotificationStatus;
  /** Raw error message or acknowledgment ID returned by the gateway */
  providerResponse?: string;
  /** Total retry attempts executed */
  retryCount: number;
  /** Timestamp of the dispatch event */
  createdAt: Date;
}

/**
 * Notification Log Schema
 * Immutable audit trail for all outbound transactional communications.
 * Includes indexes on `event`, `channel`, and `status` for rapid troubleshooting and delivery dashboards.
 */
const notificationLogSchema = new Schema<TNotificationLog>(
  {
    event: { type: String, required: true, index: true },
    channel: { type: String, enum: ['sms', 'email', 'whatsapp'], required: true, index: true },
    recipientId: { type: Schema.Types.ObjectId, ref: 'User' },
    recipientContact: { type: String, required: true },
    templateId: { type: String, required: true },
    status: { type: String, enum: ['sent', 'failed'], required: true, index: true },
    providerResponse: { type: String },
    retryCount: { type: Number, default: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

export const NotificationLog = model<TNotificationLog>('NotificationLog', notificationLogSchema);

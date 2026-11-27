import { Types } from 'mongoose';

/**
 * Interface representing an immutable tracking event checkpoint.
 * Records discrete milestone updates received from logistics carrier partners
 * via webhooks, periodic cron polling, or manual entry.
 */
export interface TTrackingEvent {
  _id?: string;

  /** Reference to the associated Shipment record */
  shipmentId: Types.ObjectId | string;

  /** Normalized system status of the event */
  status: string;

  /** Unaltered status text provided by carrier */
  rawStatus?: string;

  /** Physical hub or transit city where the event occurred */
  location?: string;

  /** Additional commentary or carrier remarks */
  remark?: string;

  /** Timestamp when the event actually happened at the carrier facility */
  occurredAt?: Date;

  /** Timestamp when the event was ingested by Optima Connect */
  receivedAt: Date;

  /** Channel through which the tracking update was ingested */
  source: 'webhook' | 'cron' | 'manual';

  /** Raw payload object from the carrier partner for audit and debugging */
  raw?: unknown;

  /** Timestamp when document was created */
  createdAt?: Date;

  /** Timestamp when document was updated */
  updatedAt?: Date;
}

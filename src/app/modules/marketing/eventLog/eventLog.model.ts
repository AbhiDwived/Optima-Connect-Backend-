import { Schema, model } from 'mongoose';
import { IEventLog } from './eventLog.interface';

/**
 * Marketing event log schema.
 * Represents high-frequency storefront and platform telemetry records.
 * 
 * Design considerations:
 * - Immutability: 'updatedAt' is disabled because telemetry records are write-once event streams.
 * - Flexible payload: 'metadata' allows arbitrary key-value pairs depending on the event type.
 */
const eventLogSchema = new Schema<IEventLog>(
  {
    sessionId: { type: String },
    userId: { type: String },
    eventType: {
      type: String,
      enum: [
        'pageView',
        'search',
        'categoryClick',
        'productClick',
        'inquiry',
        'whatsappClick',
        'callClick',
        'addToCart',
        'removeFromCart',
        'checkout',
        'purchase',
        'downloadBrochure',
        'catalogDownload',
        'vendorRegistration',
      ],
      required: true,
    },
    pageUrl: { type: String },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Compound index on eventType and createdAt (descending).
 * Optimizes filtered queries in marketing dashboards, enabling instant retrieval
 * of recent events by type (e.g. recent purchases or searches) without scanning all records.
 */
eventLogSchema.index({ eventType: 1, createdAt: -1 });

/**
 * Single field index on sessionId.
 * Optimizes user journey stitching, allowing fast grouping and tracking of all events
 * generated during a single visitor session.
 */
eventLogSchema.index({ sessionId: 1 });

export const EventLog = model<IEventLog>('MarketingEventLog', eventLogSchema);


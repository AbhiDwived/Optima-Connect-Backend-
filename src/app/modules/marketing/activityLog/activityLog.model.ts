import { Schema, model } from 'mongoose';
import { IActivityLogEntry } from './activityLog.interface';

/**
 * Mongoose schema for marketing activity log entries.
 * Configured with updatedAt: false to strictly enforce append-only audit log immutability.
 */
const activityLogSchema = new Schema<IActivityLogEntry>(
  {
    module: {
      type: String,
      enum: [
        'seo-tasks',
        'keywords',
        'traffic',
        'backlinks',
        'reports',
        'technical-seo',
        'local-seo',
        'marketplace-seo',
        'geo-ai',
        'competitors',
        'content',
        'crm',
        'events',
        'campaigns',
        'settings',
      ],
      required: true,
    },
    action: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String },
    summary: { type: String, required: true },
    previousValue: { type: Schema.Types.Mixed },
    newValue: { type: Schema.Types.Mixed },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/** Single-field index for querying activity logs by recency */
activityLogSchema.index({ createdAt: -1 });

/** Compound index for filtering activity by specific marketing module and timestamp */
activityLogSchema.index({ module: 1, createdAt: -1 });

export const ActivityLogEntry = model<IActivityLogEntry>('MarketingActivityLogEntry', activityLogSchema);

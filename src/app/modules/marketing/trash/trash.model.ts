import { Schema, model } from 'mongoose';
import { ITrashRecord } from './trash.interface';

/**
 * Mongoose schema for marketing trash records.
 * Acts as a centralized recycle bin across marketing entities.
 * 
 * Design considerations:
 * - 'snapshotJson': Retains the full document payload so it can be re-instantiated.
 * - 'purgeAt': Enforces a hard retention deadline (default 30 days).
 * - 'timestamps': Disabled because deletion and restoration dates are tracked explicitly.
 */
const trashSchema = new Schema<ITrashRecord>(
  {
    entityType: {
      type: String,
      enum: ['keyword', 'backlink', 'reportTemplate', 'localListing', 'competitor', 'contentItem', 'lead', 'campaign'],
      required: true,
    },
    entityLabel: { type: String, required: true },
    snapshotJson: { type: Schema.Types.Mixed, required: true },
    deletedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    deletedByName: { type: String },
    deletedAt: { type: Date, default: Date.now },
    purgeAt: { type: Date, required: true },
    restoredAt: { type: Date, default: null },
  },
  { timestamps: false }
);

/**
 * Ascending index on purgeAt.
 * Enables high-performance identification and batch purging of expired trash records.
 */
trashSchema.index({ purgeAt: 1 });

export const TrashRecord = model<ITrashRecord>('MarketingTrashRecord', trashSchema);


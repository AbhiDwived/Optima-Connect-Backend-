import { Schema, model } from 'mongoose';
import { ISeoTaskChangeLog } from './seoTask.interface';

/**
 * Mongoose Schema for SEO Task Change Logs (`SeoTaskChangeLog`).
 *
 * Why this schema exists:
 * Enterprise SEO task workflows involve multiple stakeholders (marketers, copywriters, devs).
 * To maintain total auditability and governance over deadlines, dependencies, and state changes,
 * any modification to critical fields (status, priority, blocker linkages) automatically generates
 * an immutable historical record with before/after diffs and operator attribution.
 */
const seoTaskChangeLogSchema = new Schema<ISeoTaskChangeLog>(
  {
    // Task reference to which this change log entry belongs
    taskId: { type: Schema.Types.ObjectId, ref: 'SeoTask', required: true, index: true },
    // Specific field that was modified
    field: {
      type: String,
      enum: ['status', 'priority', 'dependsOnTaskIds', 'blockedByTaskIds', 'relatedTaskIds'],
      required: true,
    },
    // Value prior to the update
    previousValue: { type: Schema.Types.Mixed },
    // Value after the update took effect
    newValue: { type: Schema.Types.Mixed },
    // User account that executed the change
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    // Cached display name of the operator for quick UI rendering without user population
    changedByName: { type: String, trim: true },
    // Optional explanation or justification provided during the edit
    note: { type: String, trim: true },
  },
  {
    // Record immutable timestamp when the change occurred; updates to logs are disallowed
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const SeoTaskChangeLog = model<ISeoTaskChangeLog>('SeoTaskChangeLog', seoTaskChangeLogSchema);


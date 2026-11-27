import { Schema, model } from 'mongoose';
import { IBackupRecord } from './backup.interface';

/**
 * Mongoose schema for marketing backup audit records.
 * Keeps an append-only log of all backup jobs, whether completed or failed.
 */
const backupSchema = new Schema<IBackupRecord>(
  {
    status: { type: String, enum: ['completed', 'failed'], required: true },
    fileUrl: { type: String },
    sizeBytes: { type: Number },
    collectionCounts: { type: Schema.Types.Mixed },
    errorMessage: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    createdByName: { type: String },
    createdAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

/**
 * Descending index on createdAt.
 * Enables instant retrieval of the most recent backups for administration dashboards.
 */
backupSchema.index({ createdAt: -1 });

export const BackupRecord = model<IBackupRecord>('MarketingBackupRecord', backupSchema);


import { Schema, model } from 'mongoose';
import { IBackupLog } from './backupLog.interface';

// Mongoose schema for tracking database backup jobs, AWS S3 upload records, and retry attempts
const backupLogSchema = new Schema<IBackupLog>(
  {
    fileName: { type: String, required: false },
    s3Key: { type: String, required: false },
    fileSizeBytes: { type: Number, required: false },
    fileSizeFormatted: { type: String, required: false },
    // Indexed so the system can quickly find active in-progress backups or alert on recent failures
    status: {
      type: String,
      enum: ['IN_PROGRESS', 'SUCCESS', 'FAILED'],
      default: 'IN_PROGRESS',
      required: true,
      index: true,
    },
    // Distinguishes automated scheduled cron jobs from manual admin dashboard triggers
    triggerType: {
      type: String,
      enum: ['SCHEDULED_CRON', 'MANUAL'],
      default: 'SCHEDULED_CRON',
      required: true,
    },
    // Supports up to 3 automatic retry attempts if database dump or S3 upload fails
    attemptNumber: { type: Number, default: 1, required: true },
    maxAttempts: { type: Number, default: 3, required: true },
    durationMs: { type: Number, required: false },
    errorMessage: { type: String, required: false },
  },
  {
    timestamps: true,
  }
);

// Index to quickly load the most recent backup history for admin monitoring
backupLogSchema.index({ createdAt: -1 });

export const BackupLog = model<IBackupLog>('BackupLog', backupLogSchema);
export default BackupLog;

// Current status of the database backup operation
export type TBackupStatus = 'IN_PROGRESS' | 'SUCCESS' | 'FAILED';

// Indicates whether the backup was triggered automatically by a cron job or manually by an admin
export type TBackupTriggerType = 'SCHEDULED_CRON' | 'MANUAL';

// Details recorded for each database backup job, including file info, S3 path, and retry metrics
export interface IBackupLog {
  fileName?: string;
  s3Key?: string;
  fileSizeBytes?: number;
  fileSizeFormatted?: string;
  status: TBackupStatus;
  triggerType: TBackupTriggerType;
  attemptNumber: number;
  maxAttempts: number;
  durationMs?: number;
  errorMessage?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

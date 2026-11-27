import { Types } from 'mongoose';

/**
 * Execution status for a manual or scheduled marketing database backup.
 */
export type TBackupStatus = 'completed' | 'failed';

/**
 * Historical record of a marketing collection backup export.
 * 
 * Tracks:
 * - 'status': Whether the backup succeeded or encountered an error.
 * - 'fileUrl': Secure AWS S3 object URL where the JSON archive is stored.
 * - 'sizeBytes': Total size of the compressed or JSON backup payload.
 * - 'collectionCounts': Dictionary mapping collection name to document count exported.
 * - 'errorMessage': Details of failure if status is 'failed'.
 * - 'createdBy' & 'createdByName': Identity of the administrator who triggered the backup.
 * - 'createdAt': Timestamp of backup execution.
 */
export interface IBackupRecord {
  _id?: Types.ObjectId;
  status: TBackupStatus;
  fileUrl?: string;
  sizeBytes?: number;
  collectionCounts?: Record<string, number>;
  errorMessage?: string;
  createdBy?: Types.ObjectId;
  createdByName?: string;
  createdAt?: Date;
}


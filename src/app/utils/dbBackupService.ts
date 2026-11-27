import {
  S3Client,
  PutObjectCommand,
  ListObjectsV2Command,
  DeleteObjectsCommand,
  GetObjectCommand,
} from '@aws-sdk/client-s3';
import { execFile } from 'child_process';
import util from 'util';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import mongoose, { HydratedDocument } from 'mongoose';
import config from '../config';
import { encryptPrivateBuffer, decryptPrivateBuffer } from './privateCrypto';
import logger from './logger';
import BackupLog from '../modules/backup/backupLog.model';
import { IBackupLog, TBackupTriggerType } from '../modules/backup/backupLog.interface';

const execFilePromise = util.promisify(execFile);

const s3 = new S3Client({
  region: config.aws.region,
  credentials: {
    accessKeyId: config.aws.access_key_id,
    secretAccessKey: config.aws.secret_access_key,
  },
});

export const BACKUP_S3_PREFIX = 'db-backups/';
export const RETENTION_DAYS = 7; 
export const LOCAL_BACKUP_DIR = path.join(process.cwd(), 'database_backup');
export const BACKUP_LOG_FILE = path.join(process.cwd(), 'logs', 'backup-history.log');

export class DbBackupService {

  public static getIstTimestamp(): string {
    const d = new Date();
    const formatter = new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    const parts = formatter.formatToParts(d);
    const getPart = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return `${getPart('year')}-${getPart('month')}-${getPart('day')}_${getPart('hour')}-${getPart('minute')}-${getPart('second')}-IST`;
  }

  private static appendFileLog(message: string): void {
    try {
      const logsDir = path.join(process.cwd(), 'logs');
      if (!fs.existsSync(logsDir)) {
        fs.mkdirSync(logsDir, { recursive: true });
      }
      const istTime = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'medium',
        timeStyle: 'medium',
      });
      const logLine = `[${istTime} IST] ${message}\n`;
      fs.appendFileSync(BACKUP_LOG_FILE, logLine, 'utf-8');
    } catch {
      // Ignore file log errors
    }
  }

  private static async isCommandAvailable(cmd: string): Promise<boolean> {
    try {
      await execFilePromise('which', [cmd]);
      return true;
    } catch {
      return false;
    }
  }

  private static async generateBackupArchive(outputPath: string): Promise<void> {
    const hasMongodump = await this.isCommandAvailable('mongodump');

    if (hasMongodump) {
      logger.info('📦 Using system mongodump for backup creation...');
      await execFilePromise('mongodump', [
        `--uri=${config.database_url}`,
        `--archive=${outputPath}`,
        '--gzip',
      ]);
    } else {
      logger.info('📦 mongodump not found in PATH; using native MongoDB collection export stream...');
      let db = mongoose.connection.db;

      if (!db || mongoose.connection.readyState !== 1) {
        await mongoose.connect(config.database_url);
        db = mongoose.connection.db;
      }

      if (!db) {
        throw new Error('Database connection is not available for backup.');
      }

      const collections = await db.collections();
      const backupData: Record<string, unknown[]> = {};

      for (const col of collections) {
        const name = col.collectionName;

        if (name.startsWith('system.')) continue;
        const docs = await col.find({}).toArray();
        backupData[name] = docs;
      }

      const jsonString = JSON.stringify(backupData);
      const compressedBuffer = zlib.gzipSync(Buffer.from(jsonString, 'utf-8'));
      fs.writeFileSync(outputPath, compressedBuffer);
    }
  }

  public static async createAndUploadBackup(
    triggerType: TBackupTriggerType = 'SCHEDULED_CRON',
    attemptNumber: number = 1,
    maxAttempts: number = 3
  ): Promise<string> {
    const startTime = Date.now();
    const istTimestamp = this.getIstTimestamp();
    const fileName = `optima-connect-backup-${istTimestamp}.archive.gz`;

    const tempDir = path.join(process.cwd(), 'logs');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    const tempFilePath = path.join(tempDir, fileName);

    let logDoc: HydratedDocument<IBackupLog> | null = null;
    try {
      if (mongoose.connection.readyState === 1) {
        logDoc = await BackupLog.create({
          fileName,
          status: 'IN_PROGRESS',
          triggerType,
          attemptNumber,
          maxAttempts,
        });
      }
    } catch {
      // Non-blocking log init error
    }

    try {
      logger.info(
        `🔄 [DbBackupService] Starting backup attempt ${attemptNumber}/${maxAttempts} (${triggerType}): ${fileName}`
      );
      this.appendFileLog(`START | Attempt ${attemptNumber}/${maxAttempts} | File: ${fileName}`);

      await this.generateBackupArchive(tempFilePath);

      const stats = fs.statSync(tempFilePath);
      const fileSizeBytes = stats.size;
      const fileSizeFormatted = `${(fileSizeBytes / (1024 * 1024)).toFixed(2)} MB`;
      logger.info(`🗜️ Backup archive created locally: ${fileName} (${fileSizeFormatted})`);

      const fileBuffer = fs.readFileSync(tempFilePath);
      const s3Key = `${BACKUP_S3_PREFIX}${fileName}`;

      await s3.send(
        new PutObjectCommand({
          Bucket: config.aws.private_bucket,
          Key: s3Key,
          Body: encryptPrivateBuffer(fileBuffer),
          ContentType: 'application/octet-stream',
          Metadata: { 'doc-content-type': 'application/gzip' },
        })
      );

      logger.info(`☁️ [DbBackupService] Backup successfully uploaded to S3: s3://${config.aws.private_bucket}/${s3Key}`);

      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }

      await this.cleanupOldBackups(RETENTION_DAYS);

      const durationMs = Date.now() - startTime;

      if (logDoc) {
        logDoc.status = 'SUCCESS';
        logDoc.s3Key = s3Key;
        logDoc.fileSizeBytes = fileSizeBytes;
        logDoc.fileSizeFormatted = fileSizeFormatted;
        logDoc.durationMs = durationMs;
        await logDoc.save();
      }

      const istEndTime = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'full',
        timeStyle: 'medium',
      });

      const successReport = [
        '============================================================',
        '📊 DATABASE BACKUP REPORT (INDIAN STANDARD TIME)',
        '============================================================',
        `📅 Timestamp (IST)  : ${istEndTime}`,
        '⚡ Backup Status    : ✅ SUCCESS',
        `🔄 Attempt Info     : Attempt ${attemptNumber} of ${maxAttempts} (Succeeded)`,
        `🎯 Trigger Type     : ${triggerType}`,
        `📦 File Name        : ${fileName}`,
        `🗜️ Backup Size       : ${fileSizeFormatted}`,
        `☁️ S3 Location       : s3://${config.aws.private_bucket}/${s3Key}`,
        `⏱️ Duration          : ${(durationMs / 1000).toFixed(2)}s`,
        '============================================================\n',
      ].join('\n');

      this.appendFileLog(successReport);

      return s3Key;
    } catch (error: unknown) {
      const durationMs = Date.now() - startTime;
      const errorMessage = error instanceof Error ? error.message : String(error);

      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }

      if (logDoc) {
        logDoc.status = 'FAILED';
        logDoc.errorMessage = errorMessage;
        logDoc.durationMs = durationMs;
        await logDoc.save();
      }

      const istFailTime = new Date().toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        dateStyle: 'full',
        timeStyle: 'medium',
      });

      const failureReport = [
        '============================================================',
        '📊 DATABASE BACKUP REPORT (INDIAN STANDARD TIME)',
        '============================================================',
        `📅 Timestamp (IST)  : ${istFailTime}`,
        '⚡ Backup Status    : ❌ FAILED',
        `🔄 Attempt Info     : Attempt ${attemptNumber} of ${maxAttempts}`,
        `🎯 Trigger Type     : ${triggerType}`,
        `📦 File Name        : ${fileName}`,
        `⏱️ Duration          : ${(durationMs / 1000).toFixed(2)}s`,
        `⚠️ Error Details     : ${errorMessage}`,
        '============================================================\n',
      ].join('\n');

      this.appendFileLog(failureReport);

      logger.error(`❌ [DbBackupService] Attempt ${attemptNumber}/${maxAttempts} failed:`, errorMessage);
      throw error;
    }
  }

  public static async executeBackupWithRetry(
    triggerType: TBackupTriggerType = 'SCHEDULED_CRON',
    maxAttempts: number = 3,
    retryDelayMs: number = 10 * 60 * 1000 
  ): Promise<string> {
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const s3Key = await this.createAndUploadBackup(triggerType, attempt, maxAttempts);
        return s3Key;
      } catch (error) {
        if (attempt < maxAttempts) {
          logger.warn(
            `⚠️ [DbBackupService] Attempt ${attempt} failed. Retrying in ${retryDelayMs / 60000} minutes (Attempt ${
              attempt + 1
            }/${maxAttempts})...`
          );
          this.appendFileLog(
            `RETRY_SCHEDULED | Next attempt ${attempt + 1}/${maxAttempts} scheduled in ${retryDelayMs / 60000} mins.`
          );

          await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
        } else {
          logger.error(
            `💥 [DbBackupService] All ${maxAttempts} backup attempts failed for today! Please check database/S3 connectivity.`
          );
          this.appendFileLog(`FINAL_FAILURE | All ${maxAttempts} attempts exhausted.`);
          throw error;
        }
      }
    }
    throw new Error('Backup failed after all attempts.');
  }

  public static async cleanupOldBackups(retentionDays: number = RETENTION_DAYS): Promise<void> {
    try {
      logger.info(`🧹 [DbBackupService] Checking for S3 backups older than ${retentionDays} days...`);

      const listRes = await s3.send(
        new ListObjectsV2Command({
          Bucket: config.aws.private_bucket,
          Prefix: BACKUP_S3_PREFIX,
        })
      );

      if (!listRes.Contents || listRes.Contents.length === 0) {
        logger.info('ℹ️ No backups found in S3 to clean up.');
        return;
      }

      const cutoffTime = new Date();
      cutoffTime.setDate(cutoffTime.getDate() - retentionDays);

      const expiredObjects = listRes.Contents
        .filter(
          (item) =>
            item.LastModified &&
            item.LastModified < cutoffTime &&
            item.Key &&
            item.Key !== BACKUP_S3_PREFIX
        )
        .map((item) => ({ Key: item.Key! }));

      if (expiredObjects.length > 0) {
        logger.info(
          `🗑️ [DbBackupService] Deleting ${expiredObjects.length} expired backup(s) older than ${retentionDays} days from S3...`
        );
        await s3.send(
          new DeleteObjectsCommand({
            Bucket: config.aws.private_bucket,
            Delete: { Objects: expiredObjects },
          })
        );
        logger.info(`✅ Successfully purged ${expiredObjects.length} old backup(s) from S3.`);
        this.appendFileLog(`CLEANUP | Purged ${expiredObjects.length} backups older than ${retentionDays} days.`);
      } else {
        logger.info(`✅ All S3 backups are within the ${retentionDays}-day retention window.`);
      }
    } catch (error) {
      logger.error('⚠️ [DbBackupService] S3 cleanup error (non-fatal):', error);
    }
  }

  public static async downloadLatestBackup(targetDir: string = LOCAL_BACKUP_DIR): Promise<string | null> {
    try {
      logger.info('🔍 [DbBackupService] Querying S3 for latest database backup...');

      if (!fs.existsSync(targetDir)) {
        fs.mkdirSync(targetDir, { recursive: true });
      }

      const listRes = await s3.send(
        new ListObjectsV2Command({
          Bucket: config.aws.private_bucket,
          Prefix: BACKUP_S3_PREFIX,
        })
      );

      if (!listRes.Contents || listRes.Contents.length === 0) {
        logger.warn('⚠️ No backups found in S3 bucket.');
        return null;
      }

      const sorted = listRes.Contents
        .filter((item) => item.Key && item.Key !== BACKUP_S3_PREFIX)
        .sort((a, b) => (b.LastModified?.getTime() || 0) - (a.LastModified?.getTime() || 0));

      const latest = sorted[0];
      if (!latest || !latest.Key) {
        logger.warn('⚠️ Could not determine the latest backup in S3.');
        return null;
      }

      const fileName = path.basename(latest.Key);
      const destPath = path.join(targetDir, fileName);
      const latestShortcutPath = path.join(targetDir, 'latest-backup.archive.gz');

      const sizeMb = ((latest.Size || 0) / (1024 * 1024)).toFixed(2);
      logger.info(`⬇️ Found latest backup: ${fileName} (${sizeMb} MB)`);
      logger.info(`📥 Downloading into: ${destPath}...`);

      const getRes = await s3.send(
        new GetObjectCommand({
          Bucket: config.aws.private_bucket,
          Key: latest.Key,
        })
      );

      if (getRes.Body) {
        const raw = Buffer.from(await getRes.Body.transformToByteArray());
        fs.writeFileSync(destPath, decryptPrivateBuffer(raw));

        fs.copyFileSync(destPath, latestShortcutPath);

        logger.info(`✅ Backup successfully saved to ${destPath} and ${latestShortcutPath}`);
        return destPath;
      }

      return null;
    } catch (error) {
      logger.error('❌ [DbBackupService] Failed to download latest backup from S3:', error);
      throw error;
    }
  }
}

export default DbBackupService;

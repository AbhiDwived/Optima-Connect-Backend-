import cron from 'node-cron';
import { DbBackupService } from '../utils/dbBackupService';
import config from '../config';
import logger from '../utils/logger';

export const startDbBackupJob = (): void => {

  cron.schedule(
    '0 3 * * *',
    async () => {
      try {
        const istStartTime = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
        logger.info(`⏰ [CRON] Starting Daily Database Backup (Triggered: ${istStartTime} IST)`);

        const s3Key = await DbBackupService.executeBackupWithRetry(
          'SCHEDULED_CRON',
          3, // Total 3 attempts (1 initial + 2 retries)
          10 * 60 * 1000 
        );

        const istEndTime = new Date().toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'full',
          timeStyle: 'medium',
        });
        logger.info('\n============================================================');
        logger.info('📊 DAILY DATABASE BACKUP STATUS (INDIAN STANDARD TIME)');
        logger.info('============================================================');
        logger.info(`📅 Timestamp (IST)  : ${istEndTime}`);
        logger.info('⚡ Backup Status    : ✅ SUCCESS');
        logger.info(`☁️ S3 Destination    : s3://${config.aws.private_bucket}/${s3Key}`);
        logger.info('🔄 Attempts Tried    : Attempt 1 of 3 (Successful)');
        logger.info('============================================================\n');
      } catch (err) {
        const istFailTime = new Date().toLocaleString('en-IN', {
          timeZone: 'Asia/Kolkata',
          dateStyle: 'full',
          timeStyle: 'medium',
        });
        logger.info('\n============================================================');
        logger.info('📊 DAILY DATABASE BACKUP STATUS (INDIAN STANDARD TIME)');
        logger.info('============================================================');
        logger.info(`📅 Timestamp (IST)  : ${istFailTime}`);
        logger.info('⚡ Backup Status    : ❌ FAILED (All 3 attempts exhausted)');
        logger.info(`⚠️ Error Details     : ${err instanceof Error ? err.message : err}`);
        logger.info('============================================================\n');
      }
    },
    {
      timezone: 'Asia/Kolkata',
    }
  );

  logger.info('📅 DB Backup cron job registered (03:00 AM IST - Asia/Kolkata)');
};

export default startDbBackupJob;

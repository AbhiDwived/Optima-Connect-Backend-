import cron from 'node-cron';
import { syncPendingShipmentStatuses } from '../modules/shiprocket/shiprocket.service';
import logger from '../utils/logger';

const shiprocketTrackingSyncJob = cron.schedule('*/30 * * * *', async () => {
  try {
    const result = await syncPendingShipmentStatuses();
    if (result.updated > 0 || result.failed > 0) {
      logger.info(
        `📦 Shiprocket tracking sync: checked ${result.checked}, updated ${result.updated}, failed ${result.failed}`
      );
    }
  } catch (error) {
    logger.error('Error in Shiprocket tracking sync cron:', error);
  }
});

export const startShiprocketTrackingSyncJob = () => {
  shiprocketTrackingSyncJob.start();
  logger.info('📅 Shiprocket tracking sync cron job started');
};

export const stopShiprocketTrackingSyncJob = () => {
  shiprocketTrackingSyncJob.stop();
  logger.info('⏹️ Shiprocket tracking sync cron job stopped');
};

export default shiprocketTrackingSyncJob;

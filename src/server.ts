/* eslint-disable @typescript-eslint/no-require-imports -- cron jobs are loaded conditionally (PM2 instance 0 only) so they run once per cluster */
import mongoose from 'mongoose';
import app from './app';
import config from './app/config';
import { Server } from 'http'
import { seedGSTRates } from './app/modules/tax/gst.seed';
import { seedHSNCodes } from './app/modules/hsn/hsn.seed';
import { ensureProductIndex } from './app/elasticsearch/product.index';
import { ensureCategoryIndex } from './app/elasticsearch/category.index';
import { ensureSellerIndex } from './app/elasticsearch/seller.index';
import { ensureBrandIndex } from './app/elasticsearch/brand.index';
import logger from './app/utils/logger';

if ((process.env.NODE_APP_INSTANCE ?? '0') === '0') {
  require('./app/cron/lowStockAlertJob');
  require('./app/cron/stockAlertJob');
  require('./app/cron/priceDropAlertJob');
}

let server: Server;
let isConnected = false;

async function connectDB() {
  if (isConnected) {
    return;
  }

  try {
    logger.info('🔄 Connecting to MongoDB...');
    await mongoose.connect(config.database_url as string);
    logger.info('✅ MongoDB connected successfully');

    // Homepage category menu: build product lists in the background, refresh every 25 minutes
    import('./app/modules/product/product.service')
      .then(({ warmMenuProducts }) => {
        warmMenuProducts().catch(() => undefined);
        setInterval(() => warmMenuProducts().catch(() => undefined), 25 * 60 * 1000);
      })
      .catch(() => undefined);

    try {
      await seedGSTRates();
      await seedHSNCodes();
    } catch  {
      logger.info('GST rates, HSN codes, or Diwali coupon already seeded or error occurred');
    }

    ensureProductIndex().catch((err) =>
      logger.warn('⚠️  Elasticsearch index setup skipped:', err instanceof Error ? err.message : err)
    );
    ensureCategoryIndex().catch((err) =>
      logger.warn('⚠️  Elasticsearch category index setup skipped:', err instanceof Error ? err.message : err)
    );
    ensureSellerIndex().catch((err) =>
      logger.warn('⚠️  Elasticsearch seller index setup skipped:', err instanceof Error ? err.message : err)
    );
    ensureBrandIndex().catch((err) =>
      logger.warn('⚠️  Elasticsearch brand index setup skipped:', err instanceof Error ? err.message : err)
    );

    isConnected = true;
  } catch (err) {
    logger.error('❌ MongoDB connection failed:', err);
    throw err;
  }
}

async function main() {
  try {
    logger.info('🚀 Starting server...');

    server = app.listen(config.port, '0.0.0.0', () => {

      server.keepAliveTimeout = 65_000;
      server.headersTimeout = 66_000;
      logger.info(`✅ Server running on port ${config.port}`);
      logger.info(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    });

    connectDB()
      .then(() => {
        logger.info(`📡 Database: Connected`);
      })
      .catch((err) => {
        logger.error('❌ Database connection failed during startup:', err);
      });

  } catch (err) {
    logger.error('❌ Server startup failed:', err);
  }
}

main();

process.on('unhandledRejection', () => {
  if (server) {
    server.close(() => {
      process.exit(1)
    })
  }
  process.exit(1)
})

let shuttingDown = false;
function gracefulShutdown(signal: string) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received: closing HTTP server`);

  const forceExit = setTimeout(() => {
    logger.error('⏱️ Shutdown timed out, forcing exit');
    process.exit(1);
  }, 10_000);
  forceExit.unref();

  server?.close(async () => {
    try {
      await mongoose.connection.close(false);
      logger.info('MongoDB connection closed');
    } catch (err) {
      logger.error('Error closing MongoDB connection:', err);
    } finally {
      clearTimeout(forceExit);
      process.exit(0);
    }
  });
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

export default app;
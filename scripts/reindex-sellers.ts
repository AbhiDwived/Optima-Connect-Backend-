#!/usr/bin/env ts-node
/**
 * Bulk backfill of the Elasticsearch `sellers` index from MongoDB.
 *
 * Usage:
 *   npm run reindex:sellers
 *   npm run reindex:sellers -- --fresh
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';
import config from '../src/app/config';
import { reindexSellers } from '../src/app/elasticsearch/reindex.service';
import logger from '../src/app/utils/logger';

async function main() {
  const isFresh = process.argv.includes('--fresh') || process.argv.includes('--clean');

  logger.info('🔄 Connecting to MongoDB...');
  await mongoose.connect(config.database_url as string);
  logger.info('✅ MongoDB connected');

  try {
    const result = await reindexSellers({ fresh: isFresh });
    logger.info(`✅ Sellers reindex complete: ${result.indexed}/${result.total} indexed, ${result.errors} errors in ${(result.durationMs / 1000).toFixed(2)}s`);
    await mongoose.disconnect();
    process.exit(result.errors > 0 ? 1 : 0);
  } catch (err: any) {
    logger.error('❌ Sellers reindex failed:', err?.message || err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal crash:', err);
  process.exit(1);
});


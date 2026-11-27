#!/usr/bin/env ts-node
/**
 * Bulk backfill of all Elasticsearch indices (Categories, Brands, Sellers, Products)
 * from MongoDB.
 *
 * Usage:
 *   npm run reindex:all
 *   npm run reindex:all -- --fresh    # Deletes and recreates all indices from scratch
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';
import config from '../src/app/config';
import { reindexAll } from '../src/app/elasticsearch/reindex.service';
import logger from '../src/app/utils/logger';

async function main() {
  const isFresh = process.argv.includes('--fresh') || process.argv.includes('--clean');
  const nodeArg = process.argv.find((a) => a.startsWith('--node='));
  const nodeUrl = nodeArg ? nodeArg.split('=')[1] : undefined;

  logger.info('=======================================================');
  logger.info(`🚀 Starting Full Elasticsearch Reindex (fresh=${isFresh}, node=${nodeUrl || 'auto'})`);
  logger.info('=======================================================');

  logger.info('🔄 Connecting to MongoDB...');
  await mongoose.connect(config.database_url as string);
  logger.info('✅ MongoDB connected successfully');

  try {
    const startAll = Date.now();
    const results = await reindexAll({ fresh: isFresh, nodeUrl });
    const totalDuration = ((Date.now() - startAll) / 1000).toFixed(2);

    logger.info('\n=======================================================');
    logger.info('📊 Elasticsearch Bulk Reindex Summary');
    logger.info('=======================================================');
    for (const r of results) {
      const statusIcon = r.errors === 0 ? '✅' : '⚠️';
      logger.info(
        `${statusIcon} ${r.entity.padEnd(12)}: ${String(r.indexed).padStart(6)} / ${String(r.total).padStart(6)} indexed | ${r.errors} errors | ${(r.durationMs / 1000).toFixed(2)}s`
      );
    }
    logger.info('-------------------------------------------------------');
    logger.info(`⏱️  Total Duration: ${totalDuration}s`);
    logger.info('=======================================================\n');

    const totalErrors = results.reduce((acc, r) => acc + r.errors, 0);
    await mongoose.disconnect();
    process.exit(totalErrors > 0 ? 1 : 0);
  } catch (err: any) {
    logger.error('❌ Reindex failed with fatal error:', err?.message || err);
    await mongoose.disconnect();
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal crash:', err);
  process.exit(1);
});


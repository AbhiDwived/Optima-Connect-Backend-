#!/usr/bin/env ts-node
/**
 * Deletes every customer review and resets the review/rating fields on products.
 * Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/clear-reviews.ts           # dry run (shows counts)
 *   npx ts-node scripts/clear-reviews.ts --apply   # deletes
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') throw new Error(`Refusing: connected to "${db.databaseName}"`);
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');

  const reviews = db.collection('reviews');
  const products = db.collection('products');
  const reviewCount = await reviews.countDocuments();
  const ratedFilter = {
    $or: [
      { rating: { $gt: 0 } },
      { averageRating: { $gt: 0 } },
      { totalReviews: { $gt: 0 } },
      { 'reviews.0': { $exists: true } },
    ],
  };
  const ratedProducts = await products.countDocuments(ratedFilter);
  console.log(`reviews to delete: ${reviewCount}`);
  console.log(`products with a rating / review count to reset: ${ratedProducts}`);

  if (APPLY) {
    const r = await reviews.deleteMany({});
    const p = await products.updateMany(ratedFilter, { $set: { rating: 0, averageRating: 0, totalReviews: 0, reviews: [] } });
    console.log(`\ndeleted ${r.deletedCount} reviews, reset ${p.modifiedCount} products`);
  }
  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

#!/usr/bin/env ts-node
/**
 * Deletes all blogs and page content from the Optima Connect database.
 * Refuses to run against any database other than `optima-connect`.
 *
 *   npx ts-node scripts/clear-content.ts            # dry run: shows counts only
 *   npx ts-node scripts/clear-content.ts --apply    # deletes
 *   add --banners to also delete the banners imported from IndustryGuru
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');
const COLLECTIONS = process.argv.includes('--banners') ? ['blogs', 'pagecontents', 'banners'] : ['blogs', 'pagecontents'];

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') {
    throw new Error(`Refusing: connected to "${db.databaseName}", expected "optima-connect"`);
  }
  for (const name of COLLECTIONS) {
    const count = await db.collection(name).countDocuments();
    if (APPLY) {
      const res = await db.collection(name).deleteMany({});
      console.log(`${name}: deleted ${res.deletedCount}`);
    } else {
      console.log(`${name}: ${count} (would delete)`);
    }
  }
  await conn.close();
  console.log(APPLY ? 'Done.' : 'Dry run. Add --apply to delete.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

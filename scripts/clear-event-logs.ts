#!/usr/bin/env ts-node
/**
 * Deletes all visitor tracking events (Customer Journey / live sessions data).
 * Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/clear-event-logs.ts           # dry run (shows counts)
 *   npx ts-node scripts/clear-event-logs.ts --apply   # deletes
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
  const col = db.collection('marketingeventlogs');
  const total = await col.countDocuments();
  const sessions = (await col.distinct('sessionId')).length;
  const days = await col.aggregate([
    { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, n: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]).toArray();
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');
  console.log(`events: ${total} from ${sessions} sessions`);
  for (const d of days) console.log(`  ${d._id}: ${d.n}`);
  if (APPLY) {
    const r = await col.deleteMany({});
    console.log(`\ndeleted ${r.deletedCount} events`);
  }
  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

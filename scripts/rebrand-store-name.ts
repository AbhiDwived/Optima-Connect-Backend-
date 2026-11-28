#!/usr/bin/env ts-node
/**
 * Renames the store account's display name "Industry Guru" -> "Optima Connect".
 * Emails are NOT changed. Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/rebrand-store-name.ts           # dry run (shows counts)
 *   npx ts-node scripts/rebrand-store-name.ts --apply   # writes
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');
const NAME = /industry\s*guru/i;

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') throw new Error(`Refusing: connected to "${db.databaseName}"`);
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');
  const users = db.collection('users');
  const list = await users.find({ name: NAME }, { projection: { name: 1 } }).toArray();
  console.log(`users named like "Industry Guru": ${list.length}`);
  for (const u of list) console.log(`  "${u.name}" -> "Optima Connect"`);
  if (APPLY) {
    const r = await users.updateMany({ name: NAME }, { $set: { name: 'Optima Connect' } });
    console.log(`\nrenamed ${r.modifiedCount}`);
  }
  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

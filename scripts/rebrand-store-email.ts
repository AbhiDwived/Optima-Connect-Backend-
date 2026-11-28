#!/usr/bin/env ts-node
/**
 * Removes the old IndustryGuru identity from the Optima Connect store account:
 *   info@industryguru.in -> info@optimaconnect.in, and the store user's name "Industry Guru" -> "Optima Connect".
 * Updates users, sellers, products.sellerEmail, notification logs, and STORE_EMAIL in backend .env.
 * The admin login (your own Gmail) is NOT changed. Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/rebrand-store-email.ts           # dry run (shows counts)
 *   npx ts-node scripts/rebrand-store-email.ts --apply   # writes
 */
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
const ENV_PATH = path.resolve(__dirname, '../.env');
dotenv.config({ path: ENV_PATH });
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');
const OLD = 'info@industryguru.in';
const NEW = 'info@optimaconnect.in';
const ci = (s: string) => new RegExp(`^${s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') throw new Error(`Refusing: connected to "${db.databaseName}"`);
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');

  const users = db.collection('users');
  if (await users.findOne({ email: ci(NEW) })) throw new Error(`A user with ${NEW} already exists; stopping.`);

  const counts = {
    users: await users.countDocuments({ email: ci(OLD) }),
    usersNamedIndustryGuru: await users.countDocuments({ name: /industry\s*guru/i }),
    sellers: await db.collection('sellers').countDocuments({ userEmail: ci(OLD) }),
    products: await db.collection('products').countDocuments({ sellerEmail: ci(OLD) }),
    notificationlogs: await db.collection('notificationlogs').countDocuments({ recipientContact: ci(OLD) }),
  };
  console.log(`${OLD} -> ${NEW}`);
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k}: ${v}`);
  const env = fs.readFileSync(ENV_PATH, 'utf8');
  const envHasOld = /^STORE_EMAIL=info@industryguru\.in\s*$/im.test(env);
  console.log(`  backend .env STORE_EMAIL: ${envHasOld ? 'will change' : 'already changed or not set'}`);

  if (APPLY) {
    await users.updateMany({ email: ci(OLD) }, { $set: { email: NEW } });
    await users.updateMany({ name: /industry\s*guru/i }, { $set: { name: 'Optima Connect' } });
    await db.collection('sellers').updateMany({ userEmail: ci(OLD) }, { $set: { userEmail: NEW } });
    await db.collection('products').updateMany({ sellerEmail: ci(OLD) }, { $set: { sellerEmail: NEW } });
    await db.collection('notificationlogs').updateMany({ recipientContact: ci(OLD) }, { $set: { recipientContact: NEW } });
    if (envHasOld) fs.writeFileSync(ENV_PATH, env.replace(/^STORE_EMAIL=info@industryguru\.in\s*$/im, `STORE_EMAIL=${NEW}`));
    console.log('\nUpdated. The store account now logs in with', NEW, '(same password).');
  }
  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

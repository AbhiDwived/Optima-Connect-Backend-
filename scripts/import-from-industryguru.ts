#!/usr/bin/env ts-node
/**
 * One-way catalog import: IndustryGuru live MongoDB (READ ONLY) -> Optima Connect MongoDB.
 *
 * The source connection only ever runs find()/countDocuments(). Nothing is written to it.
 *
 * Env (backend .env):
 *   SOURCE_DATABASE_URL   IndustryGuru connection string (read only use)
 *   DATABASE_URL          Optima Connect connection string (target)
 *   STORE_SELLER_NAME     optional, default "OPTIMA CONNECT PVT. LTD" (seller whose profile becomes the store)
 *
 * Usage:
 *   npx ts-node scripts/import-from-industryguru.ts            # dry run: prints what would be copied
 *   npx ts-node scripts/import-from-industryguru.ts --apply    # writes into the target DB (upsert by _id, safe to re-run)
 *   add --only-store-products to import only the store seller's own products
 */
import dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.resolve(__dirname, '../.env') });

import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');
const ONLY_STORE = process.argv.includes('--only-store-products');
const STORE_SELLER_NAME = process.env.STORE_SELLER_NAME || 'OPTIMA CONNECT PVT. LTD';

// Catalog collections copied as-is (filtered where noted).
const CATALOG_COLLECTIONS: Array<{ name: string; filter?: Record<string, unknown> }> = [
  { name: 'categories' },
  { name: 'brands' },
  { name: 'slugs' },
  { name: 'subslugs' },
  { name: 'hsns' },
  { name: 'taxregions' },
  { name: 'blogs' },
  { name: 'banners' },
  // Drop marketplace-only page content (store directory, seller signup pages).
  { name: 'pagecontents', filter: { route: { $not: /^\/(stores|seller-)/ } } },
];

// Rebrand text inside imported documents. S3/CDN image URLs are left untouched.
const SITE_DOMAIN = process.env.STORE_DOMAIN || 'optimaconnect.in';
const rebrandString = (v: string) =>
  v
    .replace(/industryguru\.s3/gi, '__KEEP_S3__')
    .replace(/(www\.)?industryguru\.in/gi, `www.${SITE_DOMAIN}`)
    .replace(/Industry\s?Guru/gi, 'Optima Connect')
    .replace(/__KEEP_S3__/g, 'industryguru.s3');
const rebrand = (v: any): any => {
  if (typeof v === 'string') return rebrandString(v);
  if (Array.isArray(v)) return v.map(rebrand);
  if (v && typeof v === 'object' && v.constructor === Object) {
    for (const k of Object.keys(v)) if (k !== '_id') v[k] = rebrand(v[k]);
  }
  return v;
};

const hostAndDb = (url: string, dbName: string) => {
  const host = url.replace(/^mongodb(\+srv)?:\/\/([^@]*@)?/, '').split('/')[0].split('?')[0];
  return `${host}/${dbName}`;
};

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL;
  const targetUrl = process.env.DATABASE_URL;
  if (!sourceUrl) throw new Error('Set SOURCE_DATABASE_URL in .env');
  if (APPLY && !targetUrl) throw new Error('Set DATABASE_URL (the Optima Connect DB) in .env before --apply');

  const source = await mongoose.createConnection(sourceUrl, { readPreference: 'secondaryPreferred' }).asPromise();
  const target = targetUrl ? await mongoose.createConnection(targetUrl).asPromise() : null;
  const src = source.db!;
  const dst = target?.db;

  if (dst && hostAndDb(sourceUrl, src.databaseName) === hostAndDb(targetUrl!, dst.databaseName)) {
    throw new Error(`Target is the same database as the source (${src.databaseName}). Refusing to run.`);
  }
  console.log(`Source (read only): ${src.databaseName}`);
  console.log(`Target:             ${dst?.databaseName ?? '(not set)'}`);
  console.log(APPLY ? 'Mode: APPLY (writing to target)\n' : 'Mode: DRY RUN (nothing is written; pass --apply to write)\n');

  const upsertAll = async (name: string, docs: Record<string, any>[]) => {
    if (!APPLY || !dst || docs.length === 0) return;
    const ops = docs.map((d) => ({ replaceOne: { filter: { _id: d._id }, replacement: d, upsert: true } }));
    for (let i = 0; i < ops.length; i += 500) {
      await dst.collection(name).bulkWrite(ops.slice(i, i + 500), { ordered: false });
    }
  };

  // 1. Store profile: the existing seller profile becomes the single store.
  const sellerProfile = await src.collection('sellers').findOne({ 'brand.name': STORE_SELLER_NAME })
    ?? await src.collection('sellers').findOne({ 'brand.address.companyName': STORE_SELLER_NAME });
  const sampleProduct = await src.collection('products').findOne({ sellerName: STORE_SELLER_NAME, isDeleted: { $ne: true } });
  const storeEmail: string | undefined = sellerProfile?.userEmail || sampleProduct?.sellerEmail;
  if (!storeEmail) throw new Error(`Could not find seller "${STORE_SELLER_NAME}" in the source DB`);
  const storeUser = await src.collection('users').findOne({ email: storeEmail });
  if (!storeUser) throw new Error(`Store user ${storeEmail} not found in source users`);
  const adminUsers = await src.collection('users').find({ role: 'admin' }).toArray();
  console.log(`Store account: ${storeEmail} (seller profile ${sellerProfile ? 'found' : 'missing'})`);
  console.log(`Admin accounts to copy: ${adminUsers.length}`);

  if (sellerProfile) {
    sellerProfile.sellerModel = 'subscription';
    sellerProfile.commissionPercentage = 0;
    sellerProfile.commissionHistory = [];
    sellerProfile.validTill = null;
    sellerProfile.status = 'active';
    sellerProfile.isBlocked = false;
    await upsertAll('sellers', [sellerProfile]);
  }
  await upsertAll('users', [storeUser, ...adminUsers]);

  // 2. Catalog collections.
  for (const { name, filter } of CATALOG_COLLECTIONS) {
    const docs = (await src.collection(name).find(filter ?? {}).toArray()).map(rebrand);
    console.log(`${name.padEnd(14)} ${docs.length}`);
    await upsertAll(name, docs);
  }

  // 3. Products: every product is re-assigned to the single store.
  const productFilter: Record<string, unknown> = { isDeleted: { $ne: true } };
  if (ONLY_STORE) productFilter.sellerName = STORE_SELLER_NAME;
  const products = (await src.collection('products').find(productFilter).toArray()).map(rebrand);
  const bySeller = new Map<string, number>();
  for (const p of products) {
    bySeller.set(p.sellerName || '(none)', (bySeller.get(p.sellerName || '(none)') || 0) + 1);
    p.sellerEmail = storeEmail;
    p.sellerName = sellerProfile?.brand?.name || STORE_SELLER_NAME;
    p.sellerId = storeUser._id;
    if (storeUser.phone) p.sellerNumber = Number(String(storeUser.phone).replace(/\D/g, '')) || p.sellerNumber;
    delete p.vendorOffers;
  }
  console.log(`products       ${products.length}  (by original seller: ${[...bySeller].map(([k, v]) => `${k}=${v}`).join(', ')})`);
  await upsertAll('products', products);

  await source.close();
  await target?.close();
  console.log(APPLY ? '\nDone. Next: npm run reindex:all (if Elasticsearch is configured).' : '\nDry run finished. Re-run with --apply to write.');
}

main().catch((err) => {
  console.error('Import failed:', err.message);
  process.exit(1);
});

#!/usr/bin/env ts-node
/**
 * Moves every product out of one sub-category into the right sub-categories, creates any new
 * sub-categories, then deletes the emptied sub-category. Only runs against `optima-connect`.
 *
 *   npx ts-node scripts/move-category-products.ts data/other-power-tools-moves.json           # dry run
 *   npx ts-node scripts/move-category-products.ts data/other-power-tools-moves.json --apply   # writes
 *
 * Data file: { from, newSubs: [{ name, main }], moves: [[productId, subCategoryName], ...] }
 */
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';
import slugify from 'slugify';

const APPLY = process.argv.includes('--apply');
const file = process.argv.find((a) => a.endsWith('.json'));
if (!file) throw new Error('Pass the data file, e.g. data/other-power-tools-moves.json');
const spec = JSON.parse(fs.readFileSync(path.resolve(__dirname, file), 'utf8')) as {
  from: string | null;
  newSubs: { name: string; main: string }[];
  moves: [string, string][];
};
const toSlug = (name: string) => slugify(name, { lower: true, remove: /[^\w\s-]/g }).slice(0, 60);

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') throw new Error(`Refusing: connected to "${db.databaseName}"`);
  const categories = db.collection('categories');
  const products = db.collection('products');
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');

  for (const s of spec.newSubs) {
    if (await categories.findOne({ name: s.name })) continue;
    const main = await categories.findOne({ name: s.main, isMainCategory: true });
    if (!main) throw new Error(`Main category not found: ${s.main}`);
    console.log(`create sub-category "${s.name}" under "${s.main}"`);
    if (APPLY) {
      await categories.insertOne({
        name: s.name, slug: toSlug(s.name), isMainCategory: false, parentCategory: main._id,
        status: 'active', isFeatured: false, createdAt: new Date(), updatedAt: new Date(),
      });
    }
  }

  const counts = new Map<string, number>();
  for (const [id, subName] of spec.moves) {
    const sub = await categories.findOne({ name: subName });
    if (!sub && !spec.newSubs.some((s) => s.name === subName)) throw new Error(`Sub-category not found: ${subName}`);
    const main = sub?.parentCategory ? await categories.findOne({ _id: sub.parentCategory }) : await categories.findOne({ name: spec.newSubs.find((s) => s.name === subName)?.main });
    counts.set(subName, (counts.get(subName) || 0) + 1);
    if (APPLY) {
      await products.updateOne(
        { _id: new mongoose.Types.ObjectId(id) },
        { $set: { category: subName, subcategory: subName, mainCategory: main?.name || '' } },
      );
    }
  }
  for (const [k, v] of counts) console.log(`move ${v} -> ${k}`);

  if (!spec.from) {
    await conn.close();
    console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
    return;
  }
  const left = APPLY ? await products.countDocuments({ category: spec.from }) : (await products.countDocuments({ category: spec.from })) - spec.moves.length;
  if (left > 0) console.log(`\n${left} products still in "${spec.from}"; not deleting it.`);
  else {
    console.log(`\ndelete sub-category "${spec.from}"`);
    if (APPLY) await categories.deleteOne({ name: spec.from });
  }
  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

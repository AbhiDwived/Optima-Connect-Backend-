#!/usr/bin/env ts-node
/**
 * Converts the flat category list into 11 main categories with sub-categories,
 * using scripts/data/category-tree.json. Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/apply-category-tree.ts           # dry run: shows what would change
 *   npx ts-node scripts/apply-category-tree.ts --apply   # writes
 *
 * Steps: create/update the main categories, point each sub-category at its main,
 * move products of merged categories into their target and remove the merged
 * category, and remove the empty categories listed under "delete".
 * Safe to run more than once.
 */
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';

type Tree = {
  mains: { name: string; slug: string; subs: string[] }[];
  merge: Record<string, string>;
  delete: string[];
};

const APPLY = process.argv.includes('--apply');
const tree: Tree = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'data/category-tree.json'), 'utf8'));

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') {
    throw new Error(`Refusing: connected to "${db.databaseName}", expected "optima-connect"`);
  }
  const categories = db.collection('categories');
  const products = db.collection('products');
  const live = { isDeleted: { $ne: true } };
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');

  // 1. Main categories
  for (const m of tree.mains) {
    const existing = await categories.findOne({ slug: m.slug });
    console.log(`${existing ? 'update' : 'create'} main: ${m.name}`);
    if (APPLY) {
      await categories.updateOne(
        { slug: m.slug },
        {
          $set: { name: m.name, slug: m.slug, isMainCategory: true, parentCategory: null, status: 'active', updatedAt: new Date() },
          $setOnInsert: { isFeatured: false, createdAt: new Date() },
        },
        { upsert: true },
      );
    }
  }

  // 2. Sub-categories -> parent
  let linked = 0;
  for (const m of tree.mains) {
    const mainDoc = APPLY ? await categories.findOne({ slug: m.slug }) : { _id: null };
    for (const sub of m.subs) {
      const doc = await categories.findOne({ name: sub });
      if (!doc) {
        console.log(`  ! sub-category not found: ${sub}`);
        continue;
      }
      linked++;
      if (APPLY) {
        await categories.updateOne({ _id: doc._id }, { $set: { parentCategory: mainDoc!._id, isMainCategory: false, updatedAt: new Date() } });
      }
    }
  }
  console.log(`\nlink ${linked} sub-categories to their main category`);

  // 3. Merges
  console.log('');
  for (const [from, to] of Object.entries(tree.merge)) {
    const n = await products.countDocuments({ ...live, category: from });
    console.log(`merge "${from}" -> "${to}" (${n} products)`);
    if (APPLY) {
      await products.updateMany({ category: from }, { $set: { category: to } });
      await categories.deleteOne({ name: from });
    }
  }

  // 4. Empty categories
  console.log('');
  for (const name of tree.delete) {
    const n = await products.countDocuments({ ...live, category: name });
    if (n > 0) {
      console.log(`skip delete "${name}": still has ${n} products`);
      continue;
    }
    console.log(`delete empty category "${name}"`);
    if (APPLY) await categories.deleteOne({ name });
  }

  const general = await products.countDocuments({ ...live, category: 'General' });
  console.log(`\nNote: ${general} products are in "General" and still need a proper category.`);
  await conn.close();
  console.log(APPLY ? '\nDone. Restart the backend so menus pick up the new tree.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

#!/usr/bin/env ts-node
/**
 * Maps every product to its main category + sub-category (run after apply-category-tree.ts).
 * Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/map-products-to-categories.ts           # dry run
 *   npx ts-node scripts/map-products-to-categories.ts --apply   # writes
 *
 * 1. Products in "General" get a real sub-category, using name rules in data/general-products-map.json
 *    (first matching rule wins; products with no match are listed and left alone).
 * 2. Every product gets `subcategory` = its category and `mainCategory` = that category's main.
 */
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';

const APPLY = process.argv.includes('--apply');
const { rules } = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'data/general-products-map.json'), 'utf8')) as { rules: [string, string][] };

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') throw new Error(`Refusing: connected to "${db.databaseName}"`);
  const categories = db.collection('categories');
  const products = db.collection('products');
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');

  const cats = await categories.find({}, { projection: { name: 1, isMainCategory: 1, parentCategory: 1 } }).toArray();
  if (!cats.some((c) => c.isMainCategory)) throw new Error('No main categories yet. Run apply-category-tree.ts --apply first.');
  const byId = new Map(cats.map((c) => [String(c._id), c]));
  const byName = new Map(cats.map((c) => [c.name, c]));

  // 1. "General" products
  const general = await products.find({ category: 'General' }, { projection: { name: 1 } }).toArray();
  const unmatched: string[] = [];
  for (const p of general) {
    const rule = rules.find(([kw]) => String(p.name || '').toLowerCase().includes(kw.toLowerCase()));
    if (!rule || !byName.has(rule[1])) {
      unmatched.push(p.name);
      continue;
    }
    console.log(`General -> ${rule[1].padEnd(28)} | ${p.name}`);
    if (APPLY) await products.updateOne({ _id: p._id }, { $set: { category: rule[1] } });
  }
  if (unmatched.length) console.log(`\nNo rule for ${unmatched.length} "General" products (left as is):\n - ${unmatched.join('\n - ')}`);

  // 2. mainCategory + subcategory on every product
  const all = await products.find({}, { projection: { category: 1, name: 1 } }).toArray();
  const ops: any[] = [];
  const noCategory = new Map<string, number>();
  const perMain = new Map<string, number>();
  for (const p of all) {
    let catName = p.category as string;
    if (APPLY === false && catName === 'General') {
      const rule = rules.find(([kw]) => String((p as any).name || '').toLowerCase().includes(kw.toLowerCase()));
      if (rule) catName = rule[1];
    }
    const cat = byName.get(catName);
    if (!cat) {
      noCategory.set(catName, (noCategory.get(catName) || 0) + 1);
      continue;
    }
    const main = cat.isMainCategory ? cat : cat.parentCategory ? byId.get(String(cat.parentCategory)) : undefined;
    const mainName = main?.name || '';
    const sub = cat.isMainCategory ? '' : cat.name;
    perMain.set(mainName || '(no main)', (perMain.get(mainName || '(no main)') || 0) + 1);
    ops.push({ updateOne: { filter: { _id: p._id }, update: { $set: { mainCategory: mainName, subcategory: sub } } } });
  }
  console.log(`\nSet main + sub category on ${ops.length} products:`);
  for (const [k, v] of [...perMain].sort((a, b) => b[1] - a[1])) console.log(`  ${k}: ${v}`);
  if (noCategory.size) console.log(`Products whose category is not in the list: ${[...noCategory].map(([k, v]) => `${k} (${v})`).join(', ')}`);
  if (APPLY) for (let i = 0; i < ops.length; i += 500) await products.bulkWrite(ops.slice(i, i + 500), { ordered: false });

  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal to restart it.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

#!/usr/bin/env ts-node
/**
 * Category tree v2: simpler names, 14 main categories (scripts/data/category-tree-v2.json).
 * Run after apply-category-tree.ts. Only runs against the `optima-connect` database.
 *
 *   npx ts-node scripts/apply-category-tree-v2.ts           # dry run
 *   npx ts-node scripts/apply-category-tree-v2.ts --apply   # writes
 *
 * Order: merges -> rename sub-categories (and their products) -> rename/create main categories
 * -> link parents -> refresh mainCategory/subcategory on every product.
 * Writes scripts/data/category-redirects-v2.json (old slug -> new slug) for the website.
 */
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
dotenv.config({ path: path.resolve(__dirname, '../.env') });
import mongoose from 'mongoose';
import slugify from 'slugify';

type Tree = { mains: { name: string; from: string | null; subs: [string, string][] }[]; merge: Record<string, string> };
const APPLY = process.argv.includes('--apply');
const tree: Tree = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'data/category-tree-v2.json'), 'utf8'));
const toSlug = (name: string) => slugify(name, { lower: true, remove: /[^\w\s-]/g }).slice(0, 60);

async function main() {
  const conn = await mongoose.createConnection(process.env.DATABASE_URL as string).asPromise();
  const db = conn.db!;
  if (db.databaseName !== 'optima-connect') throw new Error(`Refusing: connected to "${db.databaseName}"`);
  const categories = db.collection('categories');
  const products = db.collection('products');
  const redirects: Record<string, string> = {};
  console.log(APPLY ? 'Mode: APPLY\n' : 'Mode: DRY RUN (add --apply to write)\n');

  // 1. Merges
  for (const [from, to] of Object.entries(tree.merge)) {
    const doc = await categories.findOne({ name: from });
    const n = await products.countDocuments({ category: from });
    console.log(`merge "${from}" -> "${to}" (${n} products)`);
    if (doc) redirects[doc.slug] = to; // resolved to the final slug below
    if (APPLY) {
      await products.updateMany({ category: from }, { $set: { category: to } });
      await categories.deleteOne({ name: from });
    }
  }

  // 2. Rename sub-categories
  const finalName = new Map<string, string>(); // old name -> new name
  for (const m of tree.mains) for (const [newName, oldName] of m.subs) finalName.set(oldName, newName);
  console.log('');
  for (const [oldName, newName] of finalName) {
    const doc = await categories.findOne({ name: oldName });
    if (!doc) {
      if (!(await categories.findOne({ name: newName }))) console.log(`  ! not found: ${oldName}`);
      continue;
    }
    if (oldName === newName) continue;
    const newSlug = toSlug(newName);
    console.log(`rename "${oldName}" -> "${newName}"  (/category/${doc.slug} -> /category/${newSlug})`);
    if (doc.slug !== newSlug) redirects[doc.slug] = newSlug;
    if (APPLY) {
      await categories.updateOne({ _id: doc._id }, { $set: { name: newName, slug: newSlug, updatedAt: new Date() } });
      await products.updateMany({ category: oldName }, { $set: { category: newName } });
    }
  }
  // merged slugs point at the merge target's final slug
  for (const [slug, target] of Object.entries(redirects)) {
    if (!slug) continue;
    if (finalName.has(target)) redirects[slug] = toSlug(finalName.get(target)!);
  }

  // 3. Main categories
  console.log('');
  const mainIds = new Map<string, any>();
  for (const m of tree.mains) {
    const newSlug = toSlug(m.name);
    const existing = m.from ? await categories.findOne({ name: m.from, isMainCategory: true }) : null;
    if (existing) {
      if (existing.name !== m.name) {
        console.log(`rename main "${m.from}" -> "${m.name}"`);
        if (existing.slug !== newSlug) redirects[existing.slug] = newSlug;
      }
      if (APPLY) await categories.updateOne({ _id: existing._id }, { $set: { name: m.name, slug: newSlug, updatedAt: new Date() } });
      mainIds.set(m.name, existing._id);
    } else {
      console.log(`create main "${m.name}"`);
      if (APPLY) {
        await categories.updateOne(
          { slug: newSlug },
          { $set: { name: m.name, slug: newSlug, isMainCategory: true, parentCategory: null, status: 'active', updatedAt: new Date() }, $setOnInsert: { isFeatured: false, createdAt: new Date() } },
          { upsert: true },
        );
        mainIds.set(m.name, (await categories.findOne({ slug: newSlug }))!._id);
      }
    }
  }

  // 4. Parents
  let linked = 0;
  for (const m of tree.mains) {
    for (const [newName] of m.subs) {
      linked++;
      if (APPLY) await categories.updateOne({ name: newName }, { $set: { parentCategory: mainIds.get(m.name), isMainCategory: false } });
    }
  }
  console.log(`\nlink ${linked} sub-categories under ${tree.mains.length} main categories`);

  // 5. mainCategory / subcategory on products
  if (APPLY) {
    const cats = await categories.find({}, { projection: { name: 1, isMainCategory: 1, parentCategory: 1 } }).toArray();
    const byId = new Map(cats.map((c) => [String(c._id), c]));
    const byName = new Map(cats.map((c) => [c.name, c]));
    const all = await products.find({}, { projection: { category: 1 } }).toArray();
    const ops: any[] = [];
    for (const p of all) {
      const c = byName.get(p.category);
      if (!c) continue;
      const main = c.isMainCategory ? c : byId.get(String(c.parentCategory));
      ops.push({ updateOne: { filter: { _id: p._id }, update: { $set: { mainCategory: main?.name || '', subcategory: c.isMainCategory ? '' : c.name } } } });
    }
    for (let i = 0; i < ops.length; i += 500) await products.bulkWrite(ops.slice(i, i + 500), { ordered: false });
    console.log(`updated main/sub category on ${ops.length} products`);
  }

  // Never redirect a slug that a category uses after the change (e.g. power-tools is now a main category)
  const finalSlugs = new Set<string>(tree.mains.flatMap((m) => [toSlug(m.name), ...m.subs.map(([n]) => toSlug(n))]));
  for (const k of Object.keys(redirects)) if (finalSlugs.has(k) || redirects[k] === k) delete redirects[k];

  fs.writeFileSync(path.resolve(__dirname, 'data/category-redirects-v2.json'), JSON.stringify(redirects, null, 2));
  console.log(`\n${Object.keys(redirects).length} old category links will redirect (saved to scripts/data/category-redirects-v2.json)`);
  await conn.close();
  console.log(APPLY ? '\nDone. Type rs in the backend terminal.' : '\nDry run finished.');
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});

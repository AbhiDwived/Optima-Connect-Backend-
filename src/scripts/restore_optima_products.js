const fs = require('fs');
const mongoose = require('mongoose');

const MONGO_URI = 'mongodb+srv://abhidwivedi687:abhidwivedi8433208146@cluster0.o4pjfdm.mongodb.net/optima-connect';

async function restoreProducts() {
  console.log('--- Step 2(a): Restoring mistakenly deactivated Optima Connect products ---');

  const backup = JSON.parse(fs.readFileSync('/Users/apple/Desktop/Optima Connect/optima-connect.products.json', 'utf8'));
  const bMap = new Map();
  for (const b of backup) {
    bMap.set((b._id.$oid || b._id).toString(), b);
  }

  await mongoose.connect(MONGO_URI);
  const db = mongoose.connection.db;
  const col = db.collection('products');
  const redirectCol = db.collection('marketingredirectrules');

  const targetDate = new Date('2026-10-15T12:57:02.188Z');
  const candidates = await col.find({
    sellerName: 'OPTIMA CONNECT PVT. LTD',
    status: 'inactive',
    updatedAt: targetDate
  }).toArray();

  console.log(`Found ${candidates.length} inactive Optima products to process.`);

  const redirects = [
    {
      from: '/product/yihua-878d-hot-air-rework-station-with-soldering-iron-yihua',
      to: '/product/yihua-878d-hot-air-rework-station-with-soldering-iron'
    },
    {
      from: '/product/fnirsi-dso152-mini-oscilloscope-kit',
      to: '/product/fnirsi-dso152-mini-oscilloscope'
    }
  ];

  const redirectSlugs = new Set(redirects.map(r => r.from.replace('/product/', '')));

  // Add redirect rules into MarketingRedirectRule collection
  for (const r of redirects) {
    await redirectCol.updateOne(
      { fromPath: r.from },
      {
        $set: {
          fromPath: r.from,
          toPath: r.to,
          statusCode: 301,
          isActive: true,
          notes: 'Auto 301 redirect for slug change',
          updatedAt: new Date()
        },
        $setOnInsert: {
          createdAt: new Date()
        }
      },
      { upsert: true }
    );
    console.log(`Saved redirect rule in DB: ${r.from} -> ${r.to} (301)`);
  }

  const bulkOps = [];
  let restoredWithStock = 0;
  let restoredZeroStock = 0;

  for (const p of candidates) {
    if (redirectSlugs.has(p.urlSlug)) {
      console.log(`Skipping status restore for redirected slug: ${p.urlSlug}`);
      continue;
    }

    const b = bMap.get(p._id.toString());
    const stockToRestore = (b && typeof b.stockQuantity === 'number' && b.stockQuantity > 0)
      ? b.stockQuantity
      : 0;

    if (stockToRestore > 0) {
      restoredWithStock++;
    } else {
      restoredZeroStock++;
    }

    bulkOps.push({
      updateOne: {
        filter: { _id: p._id },
        update: {
          $set: {
            status: 'active',
            stockQuantity: stockToRestore,
            updatedAt: new Date()
          }
        }
      }
    });
  }

  console.log(`Executing bulkWrite for ${bulkOps.length} products...`);
  const res = await col.bulkWrite(bulkOps);
  console.log(`Successfully updated ${res.modifiedCount} products!`);
  console.log(`  - Restored to active with stock > 0: ${restoredWithStock}`);
  console.log(`  - Restored to active with stock = 0 (out of stock): ${restoredZeroStock}`);

  // Also check ke-esol-enamel-remover-1kg specifically
  const ke = await col.findOne({ urlSlug: 'ke-esol-enamel-remover-1kg' });
  if (ke && ke.status !== 'active') {
    await col.updateOne({ _id: ke._id }, { $set: { status: 'active', updatedAt: new Date() } });
    console.log('Restored ke-esol-enamel-remover-1kg to active.');
  }

  // Verify counts
  const activeOptima = await col.countDocuments({ sellerName: 'OPTIMA CONNECT PVT. LTD', status: 'active' });
  console.log(`\nVerified active Optima Connect products in DB: ${activeOptima}`);

  await mongoose.disconnect();
}

restoreProducts().catch(console.error);

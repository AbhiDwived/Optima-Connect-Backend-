const mongoose = require('mongoose');

const uri = process.env.DATABASE_URL || 'mongodb+srv://abhidwivedi687:abhidwivedi8433208146@cluster0.o4pjfdm.mongodb.net/optima-connect';

async function ensureIndexes() {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const products = db.collection('products');
  const brands = db.collection('brands');
  const categories = db.collection('categories');
  const pagecontents = db.collection('pagecontents');

  console.log('\n--- Creating indexes on products ---');
  await products.createIndex({ brand: 1, status: 1 }, { background: true });
  console.log('Created index: { brand: 1, status: 1 }');

  await products.createIndex({ category: 1, status: 1 }, { background: true });
  console.log('Created index: { category: 1, status: 1 }');

  await products.createIndex({ brand: 1, status: 1, createdAt: -1 }, { background: true });
  console.log('Created index: { brand: 1, status: 1, createdAt: -1 }');

  await products.createIndex({ category: 1, status: 1, discountPercentage: -1, createdAt: -1, _id: 1 }, { background: true });
  console.log('Created index: { category: 1, status: 1, discountPercentage: -1, createdAt: -1, _id: 1 }');

  await products.createIndex({ price: 1 }, { background: true });
  console.log('Created index: { price: 1 }');

  await products.createIndex({ createdAt: -1 }, { background: true });
  console.log('Created index: { createdAt: -1 }');

  try {
    await products.createIndex({ slug: 1 }, { unique: true, sparse: true, background: true });
    console.log('Created index: { slug: 1 } (unique, sparse)');
  } catch (err) {
    console.warn('Note on { slug: 1 } unique:', err.message);
  }

  console.log('\n--- Creating indexes on brands ---');
  await brands.createIndex({ slug: 1 }, { unique: true, background: true });
  console.log('Verified index: brands { slug: 1 } unique');

  console.log('\n--- Creating indexes on categories ---');
  await categories.createIndex({ slug: 1 }, { unique: true, background: true });
  console.log('Verified index: categories { slug: 1 } unique');

  console.log('\n--- Creating indexes on pagecontents ---');
  await pagecontents.createIndex({ type: 1, slug: 1 }, { background: true, sparse: true });
  console.log('Created index: pagecontents { type: 1, slug: 1 }');
  await pagecontents.createIndex({ route: 1 }, { unique: true, background: true });
  console.log('Verified index: pagecontents { route: 1 }');

  console.log('\n--- Testing explain() on Polymak brand query ---');
  const brandExplain = await products.find({
    brand: 'Polymak',
    status: 'active',
    isDeleted: { $ne: true }
  })
  .sort({ createdAt: -1 })
  .limit(60)
  .explain('executionStats');

  console.log('Brand explain summary:', {
    stage: brandExplain.executionStats?.executionStages?.stage,
    indexName: brandExplain.executionStats?.executionStages?.inputStage?.indexName || brandExplain.executionStats?.executionStages?.indexName,
    totalDocsExamined: brandExplain.executionStats?.totalDocsExamined,
    totalKeysExamined: brandExplain.executionStats?.totalKeysExamined,
    executionTimeMillis: brandExplain.executionStats?.executionTimeMillis,
  });

  console.log('\n--- Testing explain() on Multimeter category query ---');
  const catExplain = await products.find({
    category: 'Multimeter',
    status: 'active',
    isDeleted: { $ne: true }
  })
  .sort({ discountPercentage: -1, createdAt: -1, _id: 1 })
  .limit(28)
  .explain('executionStats');

  console.log('Category explain summary:', {
    stage: catExplain.executionStats?.executionStages?.stage,
    indexName: catExplain.executionStats?.executionStages?.inputStage?.indexName || catExplain.executionStats?.executionStages?.indexName,
    totalDocsExamined: catExplain.executionStats?.totalDocsExamined,
    totalKeysExamined: catExplain.executionStats?.totalKeysExamined,
    executionTimeMillis: catExplain.executionStats?.executionTimeMillis,
  });

  await mongoose.disconnect();
  console.log('\nAll performance indexes verified successfully.');
}

ensureIndexes().catch(err => {
  console.error('Error:', err);
  process.exit(1);
});

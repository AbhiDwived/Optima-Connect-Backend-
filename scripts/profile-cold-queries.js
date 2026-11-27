const mongoose = require('mongoose');

const uri = process.env.DATABASE_URL || 'mongodb+srv://abhidwivedi687:abhidwivedi8433208146@cluster0.o4pjfdm.mongodb.net/optima-connect';

async function profile() {
  await mongoose.connect(uri);
  const db = mongoose.connection.db;
  const products = db.collection('products');
  const brands = db.collection('brands');
  const categories = db.collection('categories');
  const pagecontents = db.collection('pagecontents');

  console.log('=== PROFILING BRAND: polymak ===');
  let t0 = Date.now();
  const brandDoc = await brands.findOne({
    $or: [{ slug: 'polymak' }, { name: 'Polymak' }]
  });
  console.log('1. Brand lookup:', Date.now() - t0, 'ms', 'found:', brandDoc?.name);

  let brandName = brandDoc?.name;
  if (!brandName) {
    t0 = Date.now();
    const distinct = await products.distinct('brand', { status: 'active', isDeleted: { $ne: true } });
    console.log('1b. Fallback distinct brands:', Date.now() - t0, 'ms', 'count:', distinct.length);
    brandName = 'Polymak';
  }

  const filterBrand = {
    brand: new RegExp('^' + brandName + '$', 'i'),
    status: 'active',
    isDeleted: { $ne: true }
  };

  t0 = Date.now();
  const brandProducts = await products.find(filterBrand)
    .sort({ createdAt: -1 })
    .skip(0)
    .limit(60)
    .toArray();
  const tBrandFind = Date.now() - t0;
  console.log('2. Product find (brand):', tBrandFind, 'ms', 'returned:', brandProducts.length);

  t0 = Date.now();
  const brandCount = await products.countDocuments(filterBrand);
  const tBrandCount = Date.now() - t0;
  console.log('3. Product count (brand):', tBrandCount, 'ms', 'total:', brandCount);

  const brandExplain = await products.find(filterBrand).sort({ createdAt: -1 }).limit(60).explain('executionStats');
  console.log('Brand explain stats:', {
    stage: brandExplain.executionStats?.executionStages?.stage,
    inputStage: brandExplain.executionStats?.executionStages?.inputStage?.stage,
    totalDocsExamined: brandExplain.executionStats?.totalDocsExamined,
    totalKeysExamined: brandExplain.executionStats?.totalKeysExamined,
    executionTimeMillis: brandExplain.executionStats?.executionTimeMillis,
  });

  console.log('\n=== PROFILING CATEGORY: multimeter ===');
  t0 = Date.now();
  const catDoc = await categories.findOne({ slug: 'multimeter' });
  console.log('1. Category lookup:', Date.now() - t0, 'ms', 'found:', catDoc?.name);

  const catName = catDoc?.name || 'Multimeter';
  const filterCat = {
    category: new RegExp('^' + catName + '$', 'i'),
    status: 'active',
    isDeleted: { $ne: true }
  };

  t0 = Date.now();
  const catProducts = await products.find(filterCat)
    .sort({ discountPercentage: -1, createdAt: -1, _id: 1 })
    .skip(0)
    .limit(28)
    .toArray();
  const tCatFind = Date.now() - t0;
  console.log('2. Product find (category):', tCatFind, 'ms', 'returned:', catProducts.length);

  t0 = Date.now();
  const catCount = await products.countDocuments(filterCat);
  const tCatCount = Date.now() - t0;
  console.log('3. Product count (category):', tCatCount, 'ms', 'total:', catCount);

  const catExplain = await products.find(filterCat).sort({ discountPercentage: -1, createdAt: -1, _id: 1 }).limit(28).explain('executionStats');
  console.log('Category explain stats:', {
    stage: catExplain.executionStats?.executionStages?.stage,
    inputStage: catExplain.executionStats?.executionStages?.inputStage?.stage,
    totalDocsExamined: catExplain.executionStats?.totalDocsExamined,
    totalKeysExamined: catExplain.executionStats?.totalKeysExamined,
    executionTimeMillis: catExplain.executionStats?.executionTimeMillis,
  });

  console.log('\n=== PROFILING PAGECONTENT ===');
  t0 = Date.now();
  const pcBrand = await pagecontents.findOne({ route: '/brand/polymak' });
  console.log('PageContent /brand/polymak:', Date.now() - t0, 'ms');
  t0 = Date.now();
  const pcCat = await pagecontents.findOne({ route: '/category/multimeter' });
  console.log('PageContent /category/multimeter:', Date.now() - t0, 'ms');

  await mongoose.disconnect();
}

profile().catch(err => {
  console.error('Profile error:', err);
  process.exit(1);
});

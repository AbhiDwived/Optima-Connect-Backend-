import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

// Load environment variables
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
if (!process.env.DATABASE_URL) {
  dotenv.config({ path: path.resolve(process.cwd(), '.env') });
}

export interface ReduceSellingPriceOptions {
  percentageReduction?: number; // e.g. 8 for 8%
  dryRun?: boolean;
  targetSellers?: string[];
}

export const TARGET_SELLERS = [
  {
    name: 'OPTIMA CONNECT PVT. LTD',
    query: {
      $or: [
        { sellerName: 'OPTIMA CONNECT PVT. LTD' },
        { sellerEmail: 'info@optimaconnect.in' }
      ]
    }
  },
  {
    name: 'SR Industries',
    query: {
      $or: [
        { sellerName: 'SR Industries' },
        { sellerEmail: 'srindustriesraj121@gmail.com' }
      ]
    }
  }
];

export async function reduceSellerSellingPrice(options: ReduceSellingPriceOptions = {}) {
  const {
    percentageReduction = 8,
    dryRun = true,
  } = options;

  const dbUri = process.env.DATABASE_URL;
  if (!dbUri) {
    throw new Error('DATABASE_URL is not defined in environment variables');
  }

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(dbUri);
  }

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error('Database connection is not ready');
  }
  const col = db.collection('products');

  console.log(`\n======================================================`);
  console.log(`Bulk Selling Price Reduction Script`);
  console.log(`======================================================`);
  console.log(`Selling Price Cut:   -${percentageReduction}% off current customer selling price`);
  console.log(`Target Sellers:      1) OPTIMA CONNECT PVT. LTD`);
  console.log(`                     2) SR Industries`);
  console.log(`Execution Mode:      ${dryRun ? 'DRY RUN (Preview only, no changes saved)' : 'LIVE DATABASE UPDATE'}`);
  console.log(`======================================================\n`);

  const reductionMultiplier = (100 - percentageReduction) / 100; // e.g. 0.92 for 8%
  const allResults: Record<string, any> = {};

  const globalSamples: Array<{
    seller: string;
    name: string;
    mrp: number;
    oldSellingPrice: number;
    newSellingPrice: number;
    oldDiscountPct: number;
    newDiscountPct: number;
  }> = [];

  const allBulkOps: any[] = [];
  const backupDocs: any[] = [];

  for (const seller of TARGET_SELLERS) {
    console.log(`------------------------------------------------------`);
    console.log(`Processing Seller: ${seller.name}`);
    console.log(`------------------------------------------------------`);

    const filter = {
      ...seller.query,
      price: { $gt: 0 },
      isDeleted: { $ne: true }
    };

    const products = await col.find(filter).toArray();
    console.log(`Found ${products.length} eligible products (price > 0, active/non-deleted).`);

    let sellerUpdatedCount = 0;
    let sellerVariantsUpdatedCount = 0;
    let sellerSkippedCount = 0;

    for (const p of products) {
      const price = typeof p.price === 'number' && p.price > 0 ? p.price : 0;
      if (price <= 0) {
        sellerSkippedCount++;
        continue;
      }

      // Current selling price is finalPrice, or discountPrice, or price
      const currentSellingPrice = typeof p.finalPrice === 'number' && p.finalPrice > 0
        ? p.finalPrice
        : (typeof p.discountPrice === 'number' && p.discountPrice > 0 ? p.discountPrice : price);

      // Reduce selling price by 8%
      const newSellingPrice = Math.round(currentSellingPrice * reductionMultiplier * 100) / 100;

      // Recalculate discount percentage based on base MRP (price)
      const newDiscountPercentage = Math.round(((price - newSellingPrice) / price) * 100 * 100) / 100;

      const updateSet: Record<string, any> = {
        finalPrice: newSellingPrice,
        discountPrice: newSellingPrice,
        discountPercentage: newDiscountPercentage,
        updatedAt: new Date()
      };

      if (p.discount !== undefined) {
        updateSet.discount = newDiscountPercentage;
      }

      let productChanged = (newSellingPrice !== currentSellingPrice);

      // Handle variants if present
      if (Array.isArray(p.variants) && p.variants.length > 0) {
        let variantModified = false;
        const updatedVariants = p.variants.map((v: any) => {
          const variantBasePrice = typeof v.baseprice === 'number' && v.baseprice > 0
            ? v.baseprice
            : (typeof v.price === 'number' && v.price > 0 ? v.price : 0);

          if (variantBasePrice <= 0) return v;

          const currentVariantSelling = typeof v.finalprice === 'number' && v.finalprice > 0
            ? v.finalprice
            : variantBasePrice;

          const newVariantSelling = Math.round(currentVariantSelling * reductionMultiplier);
          const newVariantDiscount = Math.round(((variantBasePrice - newVariantSelling) / variantBasePrice) * 100 * 100) / 100;

          if (newVariantSelling !== currentVariantSelling) {
            variantModified = true;
            sellerVariantsUpdatedCount++;
            return {
              ...v,
              finalprice: newVariantSelling,
              discount: newVariantDiscount
            };
          }
          return v;
        });

        if (variantModified) {
          updateSet.variants = updatedVariants;
          productChanged = true;
        }
      }

      if (productChanged) {
        sellerUpdatedCount++;
        backupDocs.push({
          _id: p._id,
          name: p.name,
          sellerName: p.sellerName,
          sellerEmail: p.sellerEmail,
          price: p.price,
          discount: p.discount,
          discountPrice: p.discountPrice,
          discountPercentage: p.discountPercentage,
          finalPrice: p.finalPrice,
          variants: p.variants
        });

        allBulkOps.push({
          updateOne: {
            filter: { _id: p._id },
            update: { $set: updateSet }
          }
        });

        if (globalSamples.filter(s => s.seller === seller.name).length < 5) {
          globalSamples.push({
            seller: seller.name,
            name: p.name || 'Unnamed',
            mrp: price,
            oldSellingPrice: currentSellingPrice,
            newSellingPrice,
            oldDiscountPct: p.discountPercentage || 0,
            newDiscountPct: newDiscountPercentage
          });
        }
      } else {
        sellerSkippedCount++;
      }
    }

    allResults[seller.name] = {
      totalFound: products.length,
      productsToUpdate: sellerUpdatedCount,
      variantsUpdated: sellerVariantsUpdatedCount,
      skipped: sellerSkippedCount
    };

    console.log(`Seller Summary for ${seller.name}:`);
    console.log(`  Products to Update: ${sellerUpdatedCount}`);
    console.log(`  Variants to Update: ${sellerVariantsUpdatedCount}`);
    console.log(`  Skipped:            ${sellerSkippedCount}\n`);
  }

  // Print Comparison Table
  console.log(`\n======================================================`);
  console.log(`Sample Price Adjustments (-${percentageReduction}% Selling Price)`);
  console.log(`======================================================`);
  console.log(
    `Seller`.padEnd(24) +
    `Product Name`.padEnd(35) +
    `MRP`.padStart(10) +
    `Old Price`.padStart(12) +
    `New Price`.padStart(12) +
    `Old Disc%`.padStart(12) +
    `New Disc%`.padStart(12)
  );
  console.log(`-`.repeat(117));

  for (const s of globalSamples) {
    console.log(
      s.seller.slice(0, 22).padEnd(24) +
      s.name.slice(0, 33).padEnd(35) +
      `₹${s.mrp.toFixed(2)}`.padStart(10) +
      `₹${s.oldSellingPrice.toFixed(2)}`.padStart(12) +
      `₹${s.newSellingPrice.toFixed(2)}`.padStart(12) +
      `${s.oldDiscountPct}%`.padStart(12) +
      `${s.newDiscountPct}%`.padStart(12)
    );
  }
  console.log(`-`.repeat(117));

  console.log(`\nTotal Products Prepared for Update across both sellers: ${allBulkOps.length}`);

  if (dryRun) {
    console.log(`\n>>> [DRY RUN COMPLETE] <<<`);
    console.log(`No changes were committed to MongoDB.`);
    console.log(`To commit live changes, run with: --live\n`);
    await mongoose.disconnect();
    return {
      success: true,
      dryRun: true,
      totalPrepared: allBulkOps.length,
      details: allResults,
      samples: globalSamples
    };
  }

  // Live Mode: Save backup first
  const backupDir = path.resolve(__dirname, '../../../qa/results/evidence');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupPath = path.join(backupDir, `backup_prices_before_${percentageReduction}pct_reduction_${timestamp}.json`);
  fs.writeFileSync(backupPath, JSON.stringify(backupDocs, null, 2), 'utf8');
  console.log(`\nSafety Backup created at: ${backupPath} (${backupDocs.length} records saved).`);

  // Execute bulk updates in batches of 500
  console.log(`\nExecuting live bulk updates to MongoDB in batches of 500...`);
  const batchSize = 500;
  let totalCommitted = 0;

  for (let i = 0; i < allBulkOps.length; i += batchSize) {
    const chunk = allBulkOps.slice(i, i + batchSize);
    const result = await col.bulkWrite(chunk, { ordered: false });
    totalCommitted += (result.modifiedCount || 0);
    process.stdout.write(`  Committed batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(allBulkOps.length / batchSize)} (${totalCommitted}/${allBulkOps.length} documents modified)...\r`);
  }

  console.log(`\n\nSUCCESS! All ${totalCommitted} products updated successfully in MongoDB.`);
  await mongoose.disconnect();

  return {
    success: true,
    dryRun: false,
    totalCommitted,
    backupFile: backupPath,
    details: allResults,
    samples: globalSamples
  };
}

// Allow direct CLI execution:
if (require.main === module) {
  const args = process.argv.slice(2);
  const isLive = args.includes('--live');
  const reductionArgIndex = args.indexOf('--reduction');
  const reductionVal = reductionArgIndex !== -1 && args[reductionArgIndex + 1]
    ? parseFloat(args[reductionArgIndex + 1])
    : 8;

  reduceSellerSellingPrice({
    percentageReduction: reductionVal,
    dryRun: !isLive,
  })
    .then(() => {
      console.log(`\nDone.`);
      process.exit(0);
    })
    .catch((err) => {
      console.error(`\nFailed:`, err);
      process.exit(1);
    });
}

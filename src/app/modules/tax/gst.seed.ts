import { TaxRegion } from "./tax.model";
import logger from '../../utils/logger';

/**
 * Statutory Indian Goods and Services Tax (GST) rate configurations.
 * Configures default 18% standard GST rates across all 28 states and 8 union territories:
 * - States: Split into 9% CGST (Central) + 9% SGST (State) for intra-state supply.
 * - Union Territories without legislatures (e.g., Ladakh, Chandigarh, Lakshadweep): 18% Integrated/UTGST.
 * - National Fallback ('IN'): Default tax rate applied when state identification is ambiguous.
 */
const INDIAN_GST_RATES = [
  // 28 Indian States
  { regionName: "Andhra Pradesh", regionCode: "AP", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Arunachal Pradesh", regionCode: "AR", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Assam", regionCode: "AS", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Bihar", regionCode: "BR", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Chhattisgarh", regionCode: "CT", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Delhi", regionCode: "DL", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Goa", regionCode: "GA", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Gujarat", regionCode: "GJ", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Haryana", regionCode: "HR", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Himachal Pradesh", regionCode: "HP", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Jammu and Kashmir", regionCode: "JK", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Jharkhand", regionCode: "JH", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Karnataka", regionCode: "KA", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Kerala", regionCode: "KL", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Ladakh", regionCode: "LA", taxRate: 18, taxType: "GST", integratedTax: 18 },
  { regionName: "Madhya Pradesh", regionCode: "MP", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Maharashtra", regionCode: "MH", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Manipur", regionCode: "MN", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Meghalaya", regionCode: "ML", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Mizoram", regionCode: "MZ", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Nagaland", regionCode: "NL", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Odisha", regionCode: "OR", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Punjab", regionCode: "PB", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Rajasthan", regionCode: "RJ", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Sikkim", regionCode: "SK", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Tamil Nadu", regionCode: "TN", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Telangana", regionCode: "TG", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Tripura", regionCode: "TR", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Uttar Pradesh", regionCode: "UP", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "Uttarakhand", regionCode: "UT", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },
  { regionName: "West Bengal", regionCode: "WB", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 },

  // Union Territories
  { regionName: "Andaman and Nicobar Islands", regionCode: "AN", taxRate: 18, taxType: "GST", integratedTax: 18 },
  { regionName: "Chandigarh", regionCode: "CH", taxRate: 18, taxType: "GST", integratedTax: 18 },
  { regionName: "Dadra and Nagar Haveli and Daman and Diu", regionCode: "DN", taxRate: 18, taxType: "GST", integratedTax: 18 },
  { regionName: "Lakshadweep", regionCode: "LD", taxRate: 18, taxType: "GST", integratedTax: 18 },
  { regionName: "Puducherry", regionCode: "PY", taxRate: 18, taxType: "GST", integratedTax: 18 },

  // National Fallback Default
  { regionName: "India", regionCode: "IN", taxRate: 18, taxType: "GST", centralTax: 9, stateTax: 9 }
];

/**
 * Seed or update statutory GST rates in the MongoDB TaxRegion collection.
 * Uses `bulkWrite` with `upsert: true` to ensure idempotent migrations without duplicating records.
 */
export const seedGSTRates = async () => {
  try {
    const operations = INDIAN_GST_RATES.map((item) => ({
      updateOne: {
        filter: { regionCode: item.regionCode },
        update: { $set: { ...item, taxType: "GST" as const, isActive: true } },
        upsert: true,
      },
    }));

    await TaxRegion.bulkWrite(operations);

    logger.info("✅ GST rates seeded/updated successfully");
    return { success: true, message: "GST rates seeded/updated successfully" };
  } catch (error) {
    logger.error("❌ Error seeding GST rates:", error);
    return { success: false, error };
  }
};

// Allow direct execution via CLI (e.g. `ts-node src/app/modules/tax/gst.seed.ts`)
if (require.main === module) {
  seedGSTRates().then(() => process.exit(0));
}
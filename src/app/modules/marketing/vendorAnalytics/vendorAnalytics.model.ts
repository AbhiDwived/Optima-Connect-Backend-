import { Schema, model } from 'mongoose';
import { IVendorScoreWeights } from './vendorAnalytics.interface';

/**
 * Mongoose schema for vendor growth score weights.
 * 
 * Default weight distribution:
 * - sales: 40% (0.4)
 * - productViews: 20% (0.2)
 * - inquiries: 20% (0.2)
 * - conversionRate: 20% (0.2)
 * 
 * Maintained as a single configuration document in the collection.
 */
const vendorScoreWeightsSchema = new Schema<IVendorScoreWeights>(
  {
    sales: { type: Number, required: true, default: 0.4 },
    productViews: { type: Number, required: true, default: 0.2 },
    inquiries: { type: Number, required: true, default: 0.2 },
    conversionRate: { type: Number, required: true, default: 0.2 },
  },
  { timestamps: { createdAt: false, updatedAt: true } }
);

export const VendorScoreWeights = model<IVendorScoreWeights>('MarketingVendorScoreWeights', vendorScoreWeightsSchema);


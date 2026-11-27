import { Schema, model } from 'mongoose';
import { IMarketplaceSurface } from './marketplaceSeo.interface';

/**
 * Mongoose schema for marketplace SEO surface tracking.
 * Monitors indexing directives, Schema.org implementation, and technical ownership across marketplace layout templates.
 */
const marketplaceSurfaceSchema = new Schema<IMarketplaceSurface>(
  {
    surfaceType: { type: String, enum: ['category', 'productTemplate', 'sellerProfile'], required: true },
    label: { type: String, required: true, trim: true },
    url: { type: String, trim: true },
    indexingStatus: { type: String, enum: ['indexed', 'noindex', 'pending'], default: 'pending' },
    schemaStatus: { type: String, enum: ['implemented', 'partial', 'missing'], default: 'missing' },
    owner: { type: String },
    priority: { type: String, enum: ['Critical', 'High', 'Medium', 'Low'], default: 'Medium' },
    taskRef: { type: String },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * MarketplaceSurface Model
 * Mapped to collection 'MarketingMarketplaceSurface'
 */
export const MarketplaceSurface = model<IMarketplaceSurface>(
  'MarketingMarketplaceSurface',
  marketplaceSurfaceSchema
);


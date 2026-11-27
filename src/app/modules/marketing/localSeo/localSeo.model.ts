import { Schema, model } from 'mongoose';
import { ILocalListing } from './localSeo.interface';

/**
 * Mongoose schema for local SEO directory listings and citations.
 * Tracks platform names, business name, address, phone (NAP) audits, and review ratings.
 */
const localListingSchema = new Schema<ILocalListing>(
  {
    platform: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    address: { type: String, trim: true },
    phone: { type: String, trim: true },
    napStatus: { type: String, enum: ['consistent', 'inconsistent', 'pending'], default: 'pending' },
    napIssueDetail: { type: String },
    reviewCount: { type: Number },
    avgRating: { type: Number },
    postingCadence: { type: String },
    isGbpVerified: { type: Boolean, default: false },
    lastCheckedAt: { type: Date },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * Marketing Local Listing Model
 * Mapped to collection 'MarketingLocalListing'
 */
export const LocalListing = model<ILocalListing>('MarketingLocalListing', localListingSchema);


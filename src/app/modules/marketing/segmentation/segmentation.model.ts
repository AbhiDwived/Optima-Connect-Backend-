import { Schema, model } from 'mongoose';
import { ICustomerSegmentTag } from './segmentation.interface';

/**
 * Enumeration of all valid customer segment tags supported by the platform.
 */
const SEGMENT_ENUM = [
  'retail',
  'dealer',
  'distributor',
  'wholesaler',
  'manufacturer',
  'exporter',
  'governmentBuyer',
  'repeatCustomer',
  'inactiveCustomer',
  'vipCustomer',
];

/**
 * Mongoose schema for customer segment tags.
 * Records the association between a customer and their assigned segment.
 */
const segmentTagSchema = new Schema<ICustomerSegmentTag>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    segment: { type: String, enum: SEGMENT_ENUM, required: true },
    isComputed: { type: Boolean, default: false },
    computedAt: { type: Date },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Compound unique index on userId and segment.
 * Ensures an idempotent 1:1 mapping so a user is never tagged with the same segment twice.
 */
segmentTagSchema.index({ userId: 1, segment: 1 }, { unique: true });

export const CustomerSegmentTag = model<ICustomerSegmentTag>('MarketingCustomerSegmentTag', segmentTagSchema);


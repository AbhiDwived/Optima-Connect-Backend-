import { Schema, model } from 'mongoose';

/**
 * Interface representing a Harmonized System of Nomenclature (HSN) code.
 * Used for classifying commercial goods under Indian GST law and binding statutory tax slabs.
 */
export interface THSN {
  /** 4-to-8 digit statutory HSN code */
  hsnCode: string;

  /** Official commodity description */
  description: string;

  /** Applicable GST tax rate percentage (e.g. 5, 12, 18, 28) */
  gstRate: number;

  /** High-level product category name */
  category?: string;

  /** Whether this HSN classification is active for catalog selection */
  isActive: boolean;

  /** Timestamp when record was created */
  createdAt?: Date;

  /** Timestamp when record was last updated */
  updatedAt?: Date;
}

/**
 * Mongoose schema for HSN codes.
 * Ensures HSN codes are unique and trimmed, with statutory rate limits.
 */
const hsnSchema = new Schema<THSN>({
  /** Unique HSN code string */
  hsnCode: { type: String, required: true, unique: true, trim: true },

  /** Detailed commercial commodity description */
  description: { type: String, required: true, trim: true },

  /** Statutory GST tax percentage rate */
  gstRate: { type: Number, required: true, min: 0, max: 100 },

  /** Optional industry category classification */
  category: { type: String, trim: true },

  /** Active flag for enabling or disabling obsolete codes */
  isActive: { type: Boolean, default: true }
}, { timestamps: true });

/** Index on category for filtering HSN codes during seller catalog onboarding */
hsnSchema.index({ category: 1 });

export const HSN = model<THSN>('HSN', hsnSchema);
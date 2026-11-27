import { Schema, model } from 'mongoose';
import { TSubSlug } from './subslug.interface';

/**
 * Mongoose Schema definition for Second-Tier Taxonomy SubSlugs.
 *
 * Each SubSlug belongs to a parent `Slug` via `parentSlug`.
 * A compound unique index `{ slug: 1, parentSlug: 1 }` allows the same sub-slug string
 * to exist across different parents (e.g. 'accessories' under both 'electronics' and 'apparel'),
 * while strictly preventing duplicates under the exact same parent node.
 */
const SubSlugSchema = new Schema<TSubSlug>({
  name: {
    type: String,
    required: [true, "Name is Required"]
  },
  slug: {
    type: String,
    required: [true, "Slug is Required"]
  },
  description: {
    type: String
  },
  parentSlug: {
    type: Schema.Types.ObjectId,
    ref: 'Slug',
    required: [true, "Parent Slug is Required"]
  },
  innerSubSlugs: [{
    type: String
  }],
  createdBy: {
    type: Schema.Types.ObjectId,
    ref: 'User'
  },
  status: {
    type: Boolean,
    default: true
  }
}, { timestamps: true });

// Scoped uniqueness: duplicate slug strings are permitted under different parents, but unique per parent
SubSlugSchema.index({ slug: 1, parentSlug: 1 }, { unique: true });

export default model<TSubSlug>('SubSlug', SubSlugSchema);
import { Schema, model } from 'mongoose';
import { TSlug } from './slug.interface';

/**
 * Mongoose Schema definition for Catalog Taxonomy Slugs.
 *
 * Enforces strict uniqueness on both display name and URL slug string to guarantee
 * that storefront URL routing remains deterministic and conflicts are avoided.
 * Automatically tracks createdAt and updatedAt timestamps for change auditing.
 */
const SlugSchema = new Schema<TSlug>({
    name: {
        type: String,
        required: [true, "Name is Required"],
        unique: true
    },
    slug: {
        type: String,
        required: [true, "Slug is Required"],
        unique: true
    },
    description: {
        type: String
    },
    innerSlugs: [{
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

export default model<TSlug>('Slug', SlugSchema);
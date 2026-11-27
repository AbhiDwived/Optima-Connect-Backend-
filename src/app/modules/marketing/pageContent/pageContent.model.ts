import { Schema, model } from 'mongoose';
import { IPageContent, IPageFaqItem } from './pageContent.interface';

/**
 * Embedded sub-schema for on-page FAQ items.
 * Disables automatic _id generation since clients identify items via the explicit 'id' property.
 */
const PageFaqSchema = new Schema<IPageFaqItem>(
  {
    id: { type: String, required: true },
    question: { type: String, required: true },
    answer: { type: String, required: true },
  },
  { _id: false }
);

/**
 * Mongoose schema for dynamic on-page SEO content and layout configuration.
 * Stores meta tags, top promotional copy, bottom educational content, FAQs, and featured categories/brands.
 */
const PageContentSchema = new Schema<IPageContent>(
  {
    /**
     * Unique route identifier (e.g. '/category/welding-machines').
     * Marked unique and indexed to guarantee lightning-fast lookup during server-side rendering.
     */
    route: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      trim: true,
    },
    contentType: {
      type: String,
      enum: ['category', 'stores', 'product', 'brand'],
      default: 'category',
      required: true,
    },
    status: {
      type: String,
      enum: ['Draft', 'Published', 'Review', 'Archived'],
      default: 'Draft',
      required: true,
    },
    h1: {
      type: String,
      default: '',
    },
    metaTitle: {
      type: String,
      default: '',
    },
    metaDescription: {
      type: String,
      default: '',
    },
    metaKeywords: {
      type: String,
      default: '',
    },
    topContent: {
      type: String,
      default: '',
    },
    bottomTitle: {
      type: String,
      default: '',
    },
    bottomContent: {
      type: String,
      default: '',
    },
    faqs: {
      type: [PageFaqSchema],
      default: [],
    },
    relatedTitle: {
      type: String,
      default: '',
    },
    topCategories: {
      type: [String],
      default: [],
    },
    topBrands: {
      type: [String],
      default: [],
    },
    popularProducts: {
      type: Schema.Types.Mixed,
      default: [],
    },
    noindex: {
      type: Boolean,
      default: false,
      index: true,
    },
    metaRobots: {
      type: String,
      default: 'index, follow',
    },
  },
  {
    timestamps: true,
  }
);

PageContentSchema.index({ contentType: 1, slug: 1 }, { background: true });
PageContentSchema.index({ type: 1, slug: 1 }, { background: true, sparse: true });

/**
 * PageContent Model
 * Mapped to collection 'PageContent'
 */
export const PageContent = model<IPageContent>('PageContent', PageContentSchema);



import { Schema, model } from 'mongoose';
import { IContentItem, IContentRevision } from './contentItem.interface';

/**
 * Mongoose schema for marketing content planning and tracking items.
 * Stores content type, target keywords, editorial workflow status, and links to Blog articles.
 */
const contentItemSchema = new Schema<IContentItem>(
  {
    title: { type: String, required: true, trim: true },
    type: { type: String, enum: ['blog', 'buyingGuide', 'faq', 'comparison'], required: true },
    targetKeyword: { type: String },
    editorialStatus: {
      type: String,
      enum: ['draft', 'review', 'approved', 'published', 'archived'],
      default: 'draft',
    },
    blogPostId: { type: Schema.Types.ObjectId, ref: 'Blog', default: null },
    ownerLabel: { type: String },
    reviewerLabel: { type: String },
    wordCount: { type: Number },
    reviewDueDate: { type: Date },
    isNicheAligned: { type: Boolean, default: true },
    grammarChecked: { type: Boolean, default: false },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * Mongoose schema for field-level content revision history.
 * Maintains an immutable append-only audit trail whenever critical workflow fields are changed.
 */
const contentRevisionSchema = new Schema<IContentRevision>(
  {
    contentItemId: { type: Schema.Types.ObjectId, ref: 'MarketingContentItem', required: true },
    changedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    changedByName: { type: String },
    changedAt: { type: Date, default: Date.now },
    fieldChanged: { type: String, required: true },
    previousValue: { type: Schema.Types.Mixed },
    newValue: { type: Schema.Types.Mixed },
  },
  { timestamps: false }
);

/** Content Item Model (collection: 'MarketingContentItem') */
export const ContentItem = model<IContentItem>('MarketingContentItem', contentItemSchema);

/** Content Revision Model (collection: 'MarketingContentRevision') */
export const ContentRevision = model<IContentRevision>('MarketingContentRevision', contentRevisionSchema);


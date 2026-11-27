import { Schema, model } from 'mongoose';
import { IKeyword } from './keyword.interface';

/**
 * Mongoose schema definition for tracked SEO keywords.
 * Stores keyword metrics, SERP features, and internal landing page mappings.
 */
const keywordSchema = new Schema<IKeyword>(
  {
    // Search query string, trimmed to prevent accidental whitespace duplication
    term: { type: String, required: true, trim: true },
    searchVolume: { type: Number },
    estimatedDifficulty: { type: Number },
    currentRank: { type: Number },
    previousRank: { type: Number },
    clicks: { type: Number },
    impressions: { type: Number },
    ctr: { type: Number },
    country: { type: String, trim: true },
    device: { type: String, enum: ['desktop', 'mobile', 'both'], default: 'both' },
    targetUrl: { type: String, trim: true },
    searchIntent: {
      type: String,
      enum: ['informational', 'transactional', 'navigational', 'commercial'],
    },
    phaseTag: { type: String, trim: true },
    source: { type: String, enum: ['manual', 'gsc'], default: 'manual' },
    isWatchlisted: { type: Boolean, default: false },
    notes: { type: String, trim: true },
    featuredSnippet: { type: Boolean },
    featuredSnippetOwner: { type: String },
    peopleAlsoAsk: { type: Boolean },
    aiOverviewPresence: { type: Boolean },
    localPackPresence: { type: Boolean },
    competitorDomain: { type: String },
    competitorRank: { type: Number },
    isSeasonal: { type: Boolean },
    seasonalNote: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * Compound index on term and targetUrl:
 * Accelerates duplicate detection during bulk CSV imports and keyword cannibalization analysis
 * where we inspect if multiple distinct URLs compete for the exact same search term.
 */
keywordSchema.index({ term: 1, targetUrl: 1 });

/**
 * Marketing Keyword Model
 * Mapped to collection 'MarketingKeyword'
 */
export const Keyword = model<IKeyword>('MarketingKeyword', keywordSchema);


import { Schema, model } from 'mongoose';
import { ICompetitor } from './competitor.interface';

/**
 * Sub-schema for keyword gaps between Optima Connect and a competitor.
 * Disables automatic _id to maintain a lightweight embedded structure.
 */
const keywordGapSchema = new Schema(
  {
    keyword: { type: String, required: true },
    competitorRank: { type: Number },
    ourRank: { type: Number },
  },
  { _id: false }
);

/**
 * Sub-schema for periodic competitor monthly traffic observations.
 */
const trafficSnapshotSchema = new Schema(
  {
    date: { type: Date, required: true, default: Date.now },
    estMonthlyTraffic: { type: Number, required: true },
  },
  { _id: false }
);

/**
 * Sub-schema for manual spot-checks on competitor landing pages and catalog adjustments.
 */
const pageSpotCheckSchema = new Schema(
  {
    url: { type: String, required: true },
    type: { type: String, enum: ['new', 'reindexed', 'removed'], required: true },
    note: { type: String },
    checkedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

/**
 * Mongoose schema for competitor benchmarking.
 * Contains domain details, traffic history, catalog estimates, and keyword gaps.
 */
const competitorSchema = new Schema<ICompetitor>(
  {
    // Domain is unique to prevent duplicate tracking profiles for the same competitor
    domain: { type: String, required: true, trim: true, unique: true },
    domainRating: { type: Number },
    estMonthlyTraffic: { type: Number },
    trafficHistory: { type: [trafficSnapshotSchema], default: [] },
    categories: { type: [String], default: [] },
    brands: { type: [String], default: [] },
    productCount: { type: Number },
    blogCount: { type: Number },
    strengths: { type: String },
    weaknesses: { type: String },
    notes: { type: String },
    screenshotUrls: { type: [String], default: [] },
    keywordGaps: { type: [keywordGapSchema], default: [] },
    pageSpotChecks: { type: [pageSpotCheckSchema], default: [] },
    pricingNotes: { type: String },
    schemaMarkupPresence: { type: String },
    technologyStack: { type: [String], default: [] },
    lastReviewedAt: { type: Date },
    lastCheckedBy: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/** Competitor Model (collection: 'MarketingCompetitor') */
export const Competitor = model<ICompetitor>('MarketingCompetitor', competitorSchema);


import { Schema, model } from 'mongoose';
import { IAiVisibilityCheck, IAiPromptLibraryItem, IAiRecommendationLogEntry } from './geoAi.interface';

const engineEnum = ['chatgpt', 'gemini', 'perplexity', 'aiOverview'];

/**
 * Mongoose Schema for Generative AI Visibility Checks (`AiVisibilityCheck`).
 *
 * Why this schema exists:
 * Records verification audits of brand presence, URL citations, and snippet positioning
 * within leading AI engines (ChatGPT, Google Gemini, Perplexity, AI Overviews).
 */
const aiVisibilityCheckSchema = new Schema<IAiVisibilityCheck>(
  {
    queryText: { type: String, required: true, trim: true },
    engine: { type: String, enum: engineEnum, required: true },
    brandMentioned: { type: Boolean, required: true },
    citedUrl: { type: String },
    screenshotUrl: { type: String },
    verificationNotes: { type: String },
    checkedAt: { type: Date, required: true, default: Date.now },
    checkedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    checkedByName: { type: String, required: true },
  },
  { timestamps: false }
);

/**
 * Mongoose Schema for GEO Prompt Library Items (`AiPromptLibraryItem`).
 *
 * Why this schema exists:
 * Maintains a library of representative procurement and product inquiries that B2B buyers
 * commonly submit to AI engines, enabling repeatable testing across new product releases.
 */
const aiPromptLibraryItemSchema = new Schema<IAiPromptLibraryItem>(
  {
    promptText: { type: String, required: true, trim: true },
    engine: { type: String, enum: engineEnum, required: true },
    category: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Mongoose Schema for GEO Recommendation Action Items (`AiRecommendationLogEntry`).
 *
 * Why this schema exists:
 * Links specific optimization initiatives (e.g. implementing FAQ schema or publishing comparison guides)
 * directly to a visibility check audit where Optima Connect failed to be cited.
 */
const aiRecommendationLogEntrySchema = new Schema<IAiRecommendationLogEntry>(
  {
    aiVisibilityCheckId: { type: Schema.Types.ObjectId, ref: 'MarketingAiVisibilityCheck', required: true },
    recommendation: { type: String, required: true },
    status: { type: String, enum: ['open', 'actioned'], default: 'open' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AiVisibilityCheck = model<IAiVisibilityCheck>(
  'MarketingAiVisibilityCheck',
  aiVisibilityCheckSchema
);
export const AiPromptLibraryItem = model<IAiPromptLibraryItem>(
  'MarketingAiPromptLibraryItem',
  aiPromptLibraryItemSchema
);
export const AiRecommendationLogEntry = model<IAiRecommendationLogEntry>(
  'MarketingAiRecommendationLogEntry',
  aiRecommendationLogEntrySchema
);


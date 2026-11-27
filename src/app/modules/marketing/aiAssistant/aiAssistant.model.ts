import { Schema, model } from 'mongoose';
import { IAiRecommendation } from './aiAssistant.interface';

/**
 * Mongoose Schema definition for AI Marketing Recommendations (`AiRecommendation`).
 *
 * Why this schema exists:
 * Persists actionable insights produced by the automated diagnostic engine.
 * Recommendations are indexed by status and date so operators always see unaddressed 'open'
 * alerts first while retaining an immutable log of previously 'actioned' remediations.
 */
const aiRecommendationSchema = new Schema<IAiRecommendation>(
  {
    triggerMetric: { type: String, required: true },
    triggerValue: { type: String, required: true },
    title: { type: String, required: true },
    suggestedActions: { type: [String], default: [] },
    relatedModule: { type: String, required: true },
    relatedEntityId: { type: String },
    status: { type: String, enum: ['open', 'actioned'], default: 'open' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/** Compound index ensuring high-performance triage queries for unresolved recommendations */
aiRecommendationSchema.index({ status: 1, createdAt: -1 });

export const AiRecommendation = model<IAiRecommendation>('MarketingAiRecommendation', aiRecommendationSchema);


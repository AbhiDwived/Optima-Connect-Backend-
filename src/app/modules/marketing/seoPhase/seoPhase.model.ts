import { Schema, model } from 'mongoose';
import { ISeoPhase } from './seoPhase.interface';

/**
 * Mongoose Schema definition for SEO Roadmap Phases (`SeoPhase`).
 *
 * Why this schema exists:
 * The SEO operational system breaks down organic growth initiatives into structured phases
 * (e.g., Phase 1: Technical Foundation, Phase 2: On-Page Optimization, Phase 3: Authority Building).
 * This collection acts as the master taxonomy for ordering, labeling, and grouping SEO tasks,
 * ensuring tasks are tracked against predictable execution milestones.
 */
const seoPhaseSchema = new Schema<ISeoPhase>(
  {
    // Unique sequential phase number (e.g., 1, 2, 3...) ensuring consistent sorting and execution order
    number: { type: Number, required: true, unique: true },
    // Human-readable title describing the overarching focus of this phase
    name: { type: String, required: true, trim: true },
    // Expected timeframe or delivery window label (e.g., 'Month 1-2', 'Quarter 1')
    timingLabel: { type: String, required: true, trim: true },
    // High-level operational objectives and deliverables expected within this milestone
    description: { type: String, trim: true },
  },
  {
    timestamps: true, // Automatically track record creation and update history for auditing
  }
);

export const SeoPhase = model<ISeoPhase>('SeoPhase', seoPhaseSchema);


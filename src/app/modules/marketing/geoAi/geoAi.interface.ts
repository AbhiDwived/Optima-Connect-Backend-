import { Types } from 'mongoose';

/**
 * Generative AI search and answer engines monitored for brand citations.
 * - 'chatgpt': OpenAI ChatGPT Search / GPT-4o web browsing
 * - 'gemini': Google Gemini Search and conversational AI
 * - 'perplexity': Perplexity AI answer engine with source citations
 * - 'aiOverview': Google Search Generative Experience (SGE) / AI Overviews at top of SERP
 */
export type TAiEngine = 'chatgpt' | 'gemini' | 'perplexity' | 'aiOverview';

/** Workflow status for GEO optimization recommendations */
export type TRecommendationStatus = 'open' | 'actioned';

/**
 * Interface representing a Generative Engine Optimization (GEO) audit check (`IAiVisibilityCheck`).
 *
 * Why this structure exists:
 * Evaluates whether Optima Connect is cited as a trusted source or recommended marketplace
 * when users ask generative AI engines B2B industrial procurement questions
 * (e.g. "Where can I buy bulk safety helmets in India?").
 */
export interface IAiVisibilityCheck {
  _id?: string;
  // Natural language query asked to the AI engine
  queryText: string;
  // Target AI platform evaluated
  engine: TAiEngine;
  // Whether Optima Connect or its merchant brands were mentioned in the AI response
  brandMentioned: boolean;
  // Specific URL on Optima Connect cited as a source link in the AI answer
  citedUrl?: string;
  // Proof screenshot or evidence URL
  screenshotUrl?: string;
  // Qualitative observations regarding answer tone, position, or competitor dominance
  verificationNotes?: string;
  // Timestamp when the audit was conducted
  checkedAt: Date;
  // User account responsible for conducting the check
  checkedBy?: Types.ObjectId;
  // Cached operator name
  checkedByName: string;
}

/**
 * Interface for curated GEO prompt testing library (`IAiPromptLibraryItem`).
 * Stores standardized buyer prompts used for recurring benchmarking across AI engines.
 */
export interface IAiPromptLibraryItem {
  _id?: string;
  promptText: string;
  engine: TAiEngine;
  category?: string;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}

/**
 * Actionable optimization recommendations derived from failed or weak AI visibility audits (`IAiRecommendationLogEntry`).
 */
export interface IAiRecommendationLogEntry {
  _id?: string;
  aiVisibilityCheckId: Types.ObjectId;
  recommendation: string;
  status: TRecommendationStatus;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}


/** Lifecycle status for intelligent automated marketing recommendations */
export type TAiRecommendationStatus = 'open' | 'actioned';

/**
 * Interface representing an intelligent diagnostic recommendation (`IAiRecommendation`).
 *
 * Why this structure exists:
 * The AI Marketing Assistant continuously scans performance telemetry (keyword rank shifts,
 * week-over-week traffic declines, low conversion product pages, and decaying content freshness).
 * It translates statistical anomalies into actionable, human-readable suggestions that operators
 * can triage and mark 'actioned' once resolved.
 */
export interface IAiRecommendation {
  _id?: string;
  // Specific telemetry metric that triggered the diagnostic (e.g. 'keywordRank', 'organicSessions')
  triggerMetric: string;
  // Descriptive summary of the detected anomaly (e.g., "-22% WoW traffic drop")
  triggerValue: string;
  // Clear, high-level headline identifying the issue
  title: string;
  // Ordered array of concrete remediation action items suggested by the AI engine
  suggestedActions: string[];
  // Source module context ('keywords', 'traffic', 'product-performance', 'content')
  relatedModule: string;
  // Target entity identifier for direct deep-linking
  relatedEntityId?: string;
  // Resolution state ('open' or 'actioned')
  status: TAiRecommendationStatus;
  createdAt?: Date;
}


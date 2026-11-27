import { Types } from 'mongoose';

/**
 * Supported search device categories for keyword ranking tracking.
 * Search engines display different results and layouts based on user device.
 */
export type TKeywordDevice = 'desktop' | 'mobile' | 'both';

/**
 * Core search intent classification.
 * Categorizing intent helps the marketing team determine which stage of the customer
 * funnel this keyword targets (awareness, evaluation, or high-intent purchasing).
 */
export type TKeywordIntent = 'informational' | 'transactional' | 'navigational' | 'commercial';

/**
 * Data ingestion source for the keyword record.
 * Distinguishes whether the keyword was added by marketing staff or ingested via Google Search Console.
 */
export type TKeywordSource = 'manual' | 'gsc';

/**
 * Interface representing a tracked SEO keyword in the marketing dashboard.
 * Encapsulates performance metrics, SERP feature visibility, competitor benchmarks,
 * and internal canonical landing page mappings.
 */
export interface IKeyword {
  _id?: string;
  /** Primary search phrase or query being targeted and tracked */
  term: string;
  /** Estimated monthly organic search queries according to SEO tools/Google */
  searchVolume?: number;
  /** Keyword competition difficulty score on a 0-100 scale */
  estimatedDifficulty?: number;
  /** Current ranking position on Google SERP (1 being top position) */
  currentRank?: number;
  /** Previous ranking position captured before the latest rank check */
  previousRank?: number;
  /** Organic clicks captured within the monitored tracking window */
  clicks?: number;
  /** Total impressions recorded on search result pages */
  impressions?: number;
  /** Calculated click-through rate percentage (clicks / impressions * 100) */
  ctr?: number;
  /** Target geographic country code or name (e.g., 'IN', 'US') */
  country?: string;
  /** Device targeting filter applied when evaluating SERP ranks */
  device: TKeywordDevice;
  /** Canonical destination page URL that is supposed to rank for this query */
  targetUrl?: string;
  /** Categorized intent driving the query */
  searchIntent?: TKeywordIntent;
  /** Marketing campaign or roadmap phase tag (e.g., 'Phase 1 - Tooling') */
  phaseTag?: string;
  /** Ingestion origin of this keyword record */
  source: TKeywordSource;
  /** Quick flag indicating priority monitoring on the marketer's dashboard */
  isWatchlisted: boolean;
  /** Internal tactical notes or strategic guidelines for this keyword */
  notes?: string;
  /** True if this keyword triggers a Featured Snippet (Position 0) on Google */
  featuredSnippet?: boolean;
  /** Domain name currently owning the featured snippet for this query */
  featuredSnippetOwner?: string;
  /** True if Google SERP displays People Also Ask accordion dropdowns */
  peopleAlsoAsk?: boolean;
  /** True if Google SERP generates an AI Overview block for this query */
  aiOverviewPresence?: boolean;
  /** True if Google Local Pack (Map 3-pack) is present for this search */
  localPackPresence?: boolean;
  /** Primary competitor domain monitored for this keyword */
  competitorDomain?: string;
  /** Current ranking position held by the designated competitor */
  competitorRank?: number;
  /** Indicates demand peaks during specific festive or business quarters */
  isSeasonal?: boolean;
  /** Guidance describing seasonal trends (e.g., 'Q4 Diwali surge') */
  seasonalNote?: string;
  /** Reference to marketing user who created the tracking record */
  createdBy?: Types.ObjectId;
  /** Reference to user who last updated this record */
  updatedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}


import { Types } from 'mongoose';

/**
 * Interface representing a keyword gap between Optima Connect and a competitor.
 * Highlights high-opportunity queries where the competitor outranks Optima Connect.
 */
export interface IKeywordGap {
  /** Target search keyword or query term */
  keyword: string;
  /** SERP ranking position achieved by the competitor */
  competitorRank?: number;
  /** Current ranking position of Optima Connect for the same query */
  ourRank?: number;
}

/**
 * Interface representing a monthly organic traffic snapshot.
 * Preserves historical traffic progression for competitor trend analysis.
 */
export interface ITrafficSnapshot {
  /** Date when the snapshot was recorded */
  date: Date;
  /** Estimated monthly organic search sessions from SEO tools */
  estMonthlyTraffic: number;
}

/**
 * Interface representing an on-demand spot-check of competitor landing pages.
 * Monitors catalog expansions, page de-indexations, or structural overhauls.
 */
export interface IPageSpotCheck {
  /** Inspected URL on the competitor's website */
  url: string;
  /** Detected crawl status transition */
  type: 'new' | 'reindexed' | 'removed';
  /** Field notes detailing discovered changes */
  note?: string;
  /** Timestamp when check was performed */
  checkedAt: Date;
}

/**
 * Interface representing a tracked B2B industrial competitor entity.
 * Aggregates domain authority, organic traffic, catalog breadth, strengths, weaknesses,
 * technology stack, and keyword gaps for competitive intelligence.
 */
export interface ICompetitor {
  _id?: string;
  /** Unique primary domain (e.g., 'moglix.com', 'industrybuying.com') */
  domain: string;
  /** Domain authority / rating score (0-100 scale) */
  domainRating?: number;
  /** Current estimated monthly organic search visitors */
  estMonthlyTraffic?: number;
  /** Historical traffic data points */
  trafficHistory?: ITrafficSnapshot[];
  /** Primary product category niches contested by this competitor */
  categories?: string[];
  /** Key manufacturing brands carried by the competitor */
  brands?: string[];
  /** Estimated active SKU or product catalog size */
  productCount?: number;
  /** Total published educational or editorial articles */
  blogCount?: number;
  /** Strategic advantages (e.g., faster regional delivery, deeper vendor financing) */
  strengths?: string;
  /** Strategic weaknesses (e.g., weak technical documentation, high return friction) */
  weaknesses?: string;
  /** General research notes */
  notes?: string;
  /** Cloud storage URLs for website screenshots or marketing campaigns */
  screenshotUrls?: string[];
  /** Discovered keyword gap opportunities */
  keywordGaps?: IKeywordGap[];
  /** Periodic page spot-checks */
  pageSpotChecks?: IPageSpotCheck[];
  /** Pricing structure observations (e.g., tiered wholesale discounts) */
  pricingNotes?: string;
  /** Assessment of structured data / schema.org implementation */
  schemaMarkupPresence?: string;
  /** Discovered eCommerce software, CDN, or frontend tech stack */
  technologyStack?: string[];
  /** Timestamp of most recent comprehensive marketing review */
  lastReviewedAt?: Date;
  /** Name of analyst who conducted the last review */
  lastCheckedBy?: string;
  /** User who added this competitor record */
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}


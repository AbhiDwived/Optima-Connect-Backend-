import { Types } from 'mongoose';

/**
 * Editorial content format classifications:
 * - 'blog': Standard informational or thought leadership article
 * - 'buyingGuide': In-depth B2B procurement and purchasing advisory guide
 * - 'faq': Structured question-and-answer resource for product or technical clarification
 * - 'comparison': Competitive evaluation or alternative analysis article
 */
export type TContentType = 'blog' | 'buyingGuide' | 'faq' | 'comparison';

/**
 * Editorial workflow lifecycle stages:
 * - 'draft': Initial drafting in progress by copywriters
 * - 'review': Submitted to editorial lead for review and SEO audit
 * - 'approved': Cleared for scheduling and publishing
 * - 'published': Live on the storefront blog engine
 * - 'archived': Deprecated or consolidated into newer content
 */
export type TEditorialStatus = 'draft' | 'review' | 'approved' | 'published' | 'archived';

/**
 * Core interface representing a planned or linked marketing content item.
 */
export interface IContentItem {
  _id?: string;
  /** Working headline or content title */
  title: string;
  /** Content format type */
  type: TContentType;
  /** Primary focus keyword assigned for organic search ranking */
  targetKeyword?: string;
  /** Current editorial review pipeline status */
  editorialStatus: TEditorialStatus;
  /** Reference to the live Blog post document once instantiated or published */
  blogPostId?: Types.ObjectId;
  /** Staff name or department owner of this content asset */
  ownerLabel?: string;
  /** Designated peer editor or quality reviewer */
  reviewerLabel?: string;
  /** Word count recorded from the latest draft or linked post */
  wordCount?: number;
  /** Editorial deadline for review completion */
  reviewDueDate?: Date;
  /** True if content aligns with Optima Connect core B2B industrial niches */
  isNicheAligned?: boolean;
  /** Flag indicating spelling, grammar, and tone check completion */
  grammarChecked?: boolean;
  /** User who scheduled or created the content plan */
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

/**
 * Interface representing automated heuristic content audit and SEO scores.
 */
export interface IContentScores {
  /** Total calculated words in the article */
  wordCount: number;
  /** Total count of HTML headings (H1-H6) used for content structure */
  headingCount: number;
  /** Ratio of target keyword occurrences to total word count */
  keywordDensityPercent: number | null;
  /** Count of relative/internal links pointing to products, categories, or blogs */
  internalLinkCount: number;
  /** Count of external outbound citations */
  externalLinkCount: number;
  /** Flesch-Kincaid style readability score (0-100 scale; higher is more accessible) */
  readabilityScore: number;
  /** Composite on-page SEO compliance percentage (0-100 scale) */
  seoScore: number;
  /** Content recency and freshness score decaying over 180 days (0-100 scale) */
  freshnessScore: number;
  /** Actionable human-readable recommendation regarding content freshness */
  freshnessNote: string;
}

/**
 * Interface representing field-level audit revisions made to a content item.
 * Preserves an immutable log of workflow transitions and assignees.
 */
export interface IContentRevision {
  _id?: string;
  /** Parent content item reference */
  contentItemId: Types.ObjectId;
  /** User ID of the editor who changed the field */
  changedBy?: Types.ObjectId;
  /** Name of the editor for human-readable audit trails */
  changedByName?: string;
  /** Timestamp when the revision occurred */
  changedAt?: Date;
  /** Name of the modified attribute (e.g., 'editorialStatus', 'reviewerLabel') */
  fieldChanged: string;
  /** Value prior to modification */
  previousValue?: unknown;
  /** Value after modification */
  newValue?: unknown;
}


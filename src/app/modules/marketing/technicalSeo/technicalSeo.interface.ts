import { Types } from 'mongoose';

/** Evaluation status for Google Core Web Vitals assessment */
export type TCwvStatus = 'pass' | 'fail' | 'unknown';

/** Categorization taxonomy of technical and on-page crawl defects */
export type TOnPageIssueType =
  | 'brokenLink'
  | 'brokenImage'
  | 'orphanPage'
  | 'redirectChain'
  | 'duplicateTitle'
  | 'duplicateMetaDescription'
  | 'missingAltText'
  | 'thinContent'
  | 'badSlug'
  | 'missingCanonical'
  | 'conflictingCanonical';

/** Lifecycle status for reported technical defects */
export type TIssueStatus = 'open' | 'fixed';

/** Schema.org structured data types supported across the eCommerce marketplace catalog */
export type TSchemaType =
  | 'Product'
  | 'Organization'
  | 'Breadcrumb'
  | 'FAQ'
  | 'LocalBusiness'
  | 'Speakable'
  | 'QAPage'
  | 'Dataset'
  | 'Article'
  | 'Review'
  | 'Website'
  | 'ItemList'
  | 'HowTo'
  | 'Person'
  | 'DefinedTerm';

/** Implementation maturity tier for each structured data schema */
export type TSchemaStatus = 'implemented' | 'partial' | 'missing';

/** JavaScript client-side error recorded during crawler rendering checks */
export interface IJsErrorEntry {
  message: string;
  pageUrl?: string;
  detectedAt: Date;
}

/**
 * Interface representing a periodic point-in-time Technical SEO audit snapshot.
 *
 * Why this structure exists:
 * Tracks critical health metrics including mobile and desktop Core Web Vitals
 * (Cumulative Layout Shift, Largest Contentful Paint, Interaction to Next Paint),
 * Google Search Console index saturation (indexed vs excluded pages), sitemap / robots health,
 * and SSL certificate expiration.
 */
export interface ITechnicalSnapshot {
  _id?: string;
  // Overall CWV evaluation for mobile viewports
  cwvMobileStatus: TCwvStatus;
  // Overall CWV evaluation for desktop viewports
  cwvDesktopStatus: TCwvStatus;
  // Cumulative Layout Shift score for mobile
  clsMobile?: number;
  // Largest Contentful Paint (in seconds) for mobile
  lcpMobile?: number;
  // Interaction to Next Paint (in milliseconds) for mobile
  inpMobile?: number;
  // Desktop CWV metrics
  clsDesktop?: number;
  lcpDesktop?: number;
  inpDesktop?: number;
  // Total valid indexed URLs according to Google Search Console
  indexedPages?: number;
  // URLs discovered but excluded from indexing (e.g. 404, soft 404, noindex)
  excludedPages?: number;
  // Current XML sitemap processing status (e.g., 'Success', 'Errors discovered')
  sitemapStatus?: string;
  sitemapLastSubmitted?: Date;
  // Robots.txt crawl status
  robotsStatus?: string;
  // Expiration date of server TLS/SSL certificate
  sslExpiryDate?: Date;
  // Array of frontend JavaScript runtime exceptions logged during crawls
  jsErrors?: IJsErrorEntry[];
  notes?: string;
  // User who triggered or recorded the snapshot audit
  checkedBy?: Types.ObjectId;
  checkedByName?: string;
  checkedAt?: Date;
}

/**
 * Audit log of an individual Schema.org validation test executed against a target URL.
 */
export interface IStructuredDataTest {
  _id?: string;
  pageUrl: string;
  schemaType: TSchemaType;
  passed: boolean;
  notes?: string;
  testedAt: Date;
}

/**
 * Live validation result returned by automated URL inspection scanners.
 */
export interface IValidatorResult {
  url: string;
  passed: boolean;
  issues: string[];
  checkedAt: Date;
}

/**
 * Defect log entry for on-page SEO issues (e.g., broken links, 404 images, duplicate titles).
 */
export interface IOnPageIssue {
  _id?: string;
  type: TOnPageIssueType;
  pageUrl: string;
  targetUrl?: string;
  detail?: string;
  taskRef?: string;
  detectedAt?: Date;
  status: TIssueStatus;
}

/**
 * Server-side URL redirection rule (301 Permanent or 302 Temporary).
 * Prevents 404 errors during site restructures or catalog migrations.
 */
export interface IRedirectRule {
  _id?: string;
  fromPath: string;
  toPath: string;
  statusCode: 301 | 302;
  isActive: boolean;
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}

/**
 * Catalog item tracking the implementation status of Schema.org types across the platform.
 */
export interface ISchemaCoverageItem {
  _id?: string;
  schemaType: TSchemaType;
  status: TSchemaStatus;
  notes?: string;
  lastCheckedAt?: Date;
}


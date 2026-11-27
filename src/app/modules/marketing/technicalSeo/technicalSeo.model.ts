import { Schema, model } from 'mongoose';
import {
  ITechnicalSnapshot,
  IOnPageIssue,
  IRedirectRule,
  ISchemaCoverageItem,
  IStructuredDataTest,
} from './technicalSeo.interface';

const cwvEnum = ['pass', 'fail', 'unknown'];

const SCHEMA_TYPE_ENUM = [
  'Product',
  'Organization',
  'Breadcrumb',
  'FAQ',
  'LocalBusiness',
  'Speakable',
  'QAPage',
  'Dataset',
  'Article',
  'Review',
  'Website',
  'ItemList',
  'HowTo',
  'Person',
  'DefinedTerm',
];

/**
 * Embedded sub-schema for client-side JavaScript execution errors discovered by crawl bots.
 */
const jsErrorEntrySchema = new Schema(
  {
    message: { type: String, required: true },
    pageUrl: { type: String },
    detectedAt: { type: Date, required: true, default: Date.now },
  },
  { _id: false }
);

/**
 * Mongoose Schema for Technical SEO Health Snapshots (`TechnicalSnapshot`).
 *
 * Why this schema exists:
 * Stores point-in-time health metrics including Core Web Vitals (CLS, LCP, INP),
 * Google Search Console indexing tallies (indexed vs excluded pages), sitemap health,
 * robots.txt availability, and TLS/SSL certificate expirations for trend analysis.
 */
const technicalSnapshotSchema = new Schema<ITechnicalSnapshot>(
  {
    cwvMobileStatus: { type: String, enum: cwvEnum, default: 'unknown' },
    cwvDesktopStatus: { type: String, enum: cwvEnum, default: 'unknown' },
    clsMobile: { type: Number },
    lcpMobile: { type: Number },
    inpMobile: { type: Number },
    clsDesktop: { type: Number },
    lcpDesktop: { type: Number },
    inpDesktop: { type: Number },
    indexedPages: { type: Number },
    excludedPages: { type: Number },
    sitemapStatus: { type: String },
    sitemapLastSubmitted: { type: Date },
    robotsStatus: { type: String },
    sslExpiryDate: { type: Date },
    jsErrors: { type: [jsErrorEntrySchema], default: [] },
    notes: { type: String },
    checkedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    checkedByName: { type: String },
    checkedAt: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

/**
 * Mongoose Schema for Structured Data Test Logs (`StructuredDataTest`).
 *
 * Why this schema exists:
 * Records verification outcomes from validating JSON-LD Schema.org rich snippets
 * against specific target URLs, guaranteeing rich search features stay bug-free.
 */
const structuredDataTestSchema = new Schema<IStructuredDataTest>(
  {
    pageUrl: { type: String, required: true, trim: true },
    schemaType: {
      type: String,
      enum: SCHEMA_TYPE_ENUM,
      required: true,
    },
    passed: { type: Boolean, required: true },
    notes: { type: String },
    testedAt: { type: Date, required: true, default: Date.now },
  },
  { timestamps: false }
);

/**
 * Mongoose Schema for Technical & On-Page Defect Tracking (`OnPageIssue`).
 *
 * Why this schema exists:
 * Tracks crawl defects (broken links, 404 images, canonical mismatch, duplicate titles)
 * so dev and content teams can remediate issues and mark them fixed.
 */
const onPageIssueSchema = new Schema<IOnPageIssue>(
  {
    type: {
      type: String,
      enum: [
        'brokenLink',
        'brokenImage',
        'orphanPage',
        'redirectChain',
        'duplicateTitle',
        'duplicateMetaDescription',
        'missingAltText',
        'thinContent',
        'badSlug',
        'missingCanonical',
        'conflictingCanonical',
      ],
      required: true,
    },
    pageUrl: { type: String, required: true, trim: true },
    targetUrl: { type: String, trim: true },
    detail: { type: String },
    taskRef: { type: String },
    detectedAt: { type: Date, default: Date.now },
    status: { type: String, enum: ['open', 'fixed'], default: 'open' },
  },
  { timestamps: false }
);

/**
 * Mongoose Schema for Dynamic URL Redirections (`RedirectRule`).
 *
 * Why this schema exists:
 * Enables marketing managers to configure 301 Permanent or 302 Temporary redirects
 * for renamed product slugs, merged categories, or seasonal marketing campaigns
 * directly from the admin dashboard without altering Nginx / server configurations.
 */
const redirectRuleSchema = new Schema<IRedirectRule>(
  {
    fromPath: { type: String, required: true, trim: true },
    toPath: { type: String, required: true, trim: true },
    statusCode: { type: Number, enum: [301, 302], default: 301 },
    isActive: { type: Boolean, default: true },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Mongoose Schema for Schema.org Coverage Taxonomy (`SchemaCoverageItem`).
 *
 * Why this schema exists:
 * Provides an inventory checklist of all major Schema.org types required for rich snippets
 * and GEO visibility (Product, Review, Organization, FAQ), tracking implementation completeness.
 */
const schemaCoverageItemSchema = new Schema<ISchemaCoverageItem>(
  {
    schemaType: {
      type: String,
      enum: SCHEMA_TYPE_ENUM,
      required: true,
      unique: true,
    },
    status: { type: String, enum: ['implemented', 'partial', 'missing'], default: 'missing' },
    notes: { type: String },
    lastCheckedAt: { type: Date },
  },
  { timestamps: false }
);

export const TechnicalSnapshot = model<ITechnicalSnapshot>(
  'MarketingTechnicalSnapshot',
  technicalSnapshotSchema
);
export const OnPageIssue = model<IOnPageIssue>('MarketingOnPageIssue', onPageIssueSchema);
export const RedirectRule = model<IRedirectRule>('MarketingRedirectRule', redirectRuleSchema);
export const SchemaCoverageItem = model<ISchemaCoverageItem>(
  'MarketingSchemaCoverageItem',
  schemaCoverageItemSchema
);
export const StructuredDataTest = model<IStructuredDataTest>(
  'MarketingStructuredDataTest',
  structuredDataTestSchema
);


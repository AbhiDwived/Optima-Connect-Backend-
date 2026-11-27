import { Schema, model } from 'mongoose';
import { IKpiMetric, ILandingPageMetric, IPageSpeedSnapshot, IClarityLink } from './traffic.interface';

/**
 * Mongoose Schema for Marketing Key Performance Indicator Metrics (`KpiMetric`).
 *
 * Why this schema exists:
 * Serves as the central repository for high-level site traffic and funnel health metrics
 * (sessions, organic visits, direct traffic, AI referrals, cart events, conversions).
 * Enables marketing managers to track growth trajectories regardless of whether data
 * is synchronized automatically from Google APIs or logged manually from analytics audits.
 */
const kpiMetricSchema = new Schema<IKpiMetric>(
  {
    metricKey: {
      type: String,
      enum: [
        'sessions',
        'organicSessions',
        'directSessions',
        'referralSessions',
        'paidSessions',
        'aiReferralSessions',
        'users',
        'conversionRate',
        'productViews',
        'addToCart',
        'checkout',
        'purchases',
        'impressions',
        'clicks',
      ],
      required: true,
    },
    date: { type: Date, required: true },
    value: { type: Number, required: true },
    unit: { type: String },
    source: { type: String, enum: ['manual', 'ga4', 'gsc'], default: 'manual' },
    manualToolUsed: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/**
 * Compound Index:
 * Optimizes time-series range queries by specific metric key (e.g. organicSessions over last 30 days).
 */
kpiMetricSchema.index({ metricKey: 1, date: -1 });

/**
 * Mongoose Schema for Landing Page Performance Metrics (`LandingPageMetric`).
 *
 * Why this schema exists:
 * Tracks page-level user acquisition and engagement data (sessions, bounce rate, average duration, conversions)
 * to highlight high-performing catalog landing pages and identify pages suffering high exit rates.
 */
const landingPageMetricSchema = new Schema<ILandingPageMetric>(
  {
    url: { type: String, required: true, trim: true },
    sessions: { type: Number, required: true },
    users: { type: Number },
    bounceRate: { type: Number },
    avgEngagementTime: { type: Number },
    conversions: { type: Number },
    device: { type: String, enum: ['desktop', 'mobile', 'tablet'] },
    pageRole: { type: String, enum: ['entry', 'exit', 'both'] },
    exits: { type: Number },
    date: { type: Date, required: true },
    source: { type: String, enum: ['manual', 'ga4', 'gsc'], default: 'manual' },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

/** Index on date descending for rapid recent landing page reporting */
landingPageMetricSchema.index({ date: -1 });

/**
 * Mongoose Schema for Google PageSpeed Performance Snapshots (`PageSpeedSnapshot`).
 *
 * Why this schema exists:
 * Stores Lighthouse audit scores (0-100) for mobile and desktop views of key platform URLs.
 */
const pageSpeedSnapshotSchema = new Schema<IPageSpeedSnapshot>(
  {
    pageUrl: { type: String, required: true, trim: true },
    mobileScore: { type: Number, min: 0, max: 100 },
    desktopScore: { type: Number, min: 0, max: 100 },
    checkedAt: { type: Date, required: true, default: Date.now },
    source: { type: String, enum: ['manual', 'pageSpeedInsightsApi'], default: 'manual' },
  },
  { timestamps: false }
);

/**
 * Mongoose Schema for Microsoft Clarity Heatmap & Session Recording Links (`ClarityLink`).
 *
 * Why this schema exists:
 * Associates target platform URLs with direct Microsoft Clarity dashboard deep links,
 * enabling conversion rate optimization (CRO) teams to inspect click heatmaps and recordings.
 */
const clarityLinkSchema = new Schema<IClarityLink>(
  {
    pageUrl: { type: String, required: true, trim: true, unique: true },
    clarityProjectId: { type: String },
    clarityViewUrl: { type: String, required: true },
    lastCheckedAt: { type: Date },
  },
  { timestamps: false }
);

export const KpiMetric = model<IKpiMetric>('MarketingKpiMetric', kpiMetricSchema);
export const LandingPageMetric = model<ILandingPageMetric>(
  'MarketingLandingPageMetric',
  landingPageMetricSchema
);
export const PageSpeedSnapshot = model<IPageSpeedSnapshot>('MarketingPageSpeedSnapshot', pageSpeedSnapshotSchema);
export const ClarityLink = model<IClarityLink>('MarketingClarityLink', clarityLinkSchema);


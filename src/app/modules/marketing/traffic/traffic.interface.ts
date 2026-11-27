import { Types } from 'mongoose';

/**
 * Key Performance Indicator metric keys tracked across organic, paid, and AI search channels.
 */
export type TKpiMetricKey =
  | 'sessions'
  | 'organicSessions'
  | 'directSessions'
  | 'referralSessions'
  | 'paidSessions'
  | 'aiReferralSessions' // Traffic referred specifically by AI chatbots (ChatGPT, Perplexity, Claude)
  | 'users'
  | 'conversionRate'
  | 'productViews'
  | 'addToCart'
  | 'checkout'
  | 'purchases'
  | 'impressions'
  | 'clicks';

/** Data ingestion origin for KPI metrics */
export type TKpiSource = 'manual' | 'ga4' | 'gsc';

/**
 * Interface representing an aggregated KPI data point (`IKpiMetric`).
 *
 * Why this structure exists:
 * Tracks daily or weekly eCommerce performance markers (sessions, conversion rates, GSC clicks),
 * allowing unified performance reporting regardless of whether data was manually keyed in or
 * synced automatically via Google Analytics 4 / Google Search Console APIs.
 */
export interface IKpiMetric {
  _id?: string;
  metricKey: TKpiMetricKey;
  date: Date;
  value: number;
  unit?: string;
  source: TKpiSource;
  manualToolUsed?: string;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}

/** User navigation classification for top traffic URLs */
export type TPageRole = 'entry' | 'exit' | 'both';

/**
 * Interface representing traffic and behavioral metrics for an individual landing page (`ILandingPageMetric`).
 * Tracks session volumes, bounce rates, engagement duration, device segmentation, and conversion rates.
 */
export interface ILandingPageMetric {
  _id?: string;
  url: string;
  sessions: number;
  users?: number;
  bounceRate?: number;
  avgEngagementTime?: number;
  conversions?: number;
  device?: 'desktop' | 'mobile' | 'tablet';
  pageRole?: TPageRole;
  exits?: number;
  date: Date;
  source: TKpiSource;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
}

/**
 * Interface representing a Google PageSpeed Insights performance audit snapshot (`IPageSpeedSnapshot`).
 * Tracks lighthouse scores (0-100) across mobile and desktop devices.
 */
export interface IPageSpeedSnapshot {
  _id?: string;
  pageUrl: string;
  mobileScore?: number;
  desktopScore?: number;
  checkedAt: Date;
  source: 'manual' | 'pageSpeedInsightsApi';
}

/**
 * Interface representing deep links to Microsoft Clarity heatmap and session recordings (`IClarityLink`).
 * Allows marketing and UX designers to jump directly into behavioral session replays for key URLs.
 */
export interface IClarityLink {
  _id?: string;
  pageUrl: string;
  clarityProjectId?: string;
  clarityViewUrl: string;
  lastCheckedAt?: Date;
}


/**
 * External marketing service providers supported for analytics, advertising, and search tracking.
 */
export type TIntegrationProvider =
  | 'ga4'
  | 'gsc'
  | 'bingWebmaster'
  | 'gbp'
  | 'merchantCenter'
  | 'googleAds'
  | 'metaMarketing'
  | 'linkedinMarketing'
  | 'gtm';

/** Connection lifecycle state */
export type TIntegrationStatus = 'notConnected' | 'connected' | 'error';

/**
 * Metadata representing a third-party integration endpoint,
 * including authentication mechanism and automated sync cadence.
 */
export interface IIntegrationConnection {
  _id?: string;
  provider: TIntegrationProvider;
  label: string;
  status: TIntegrationStatus;
  authType: string;
  cadence: string;
  lastSyncedAt?: Date;
  notes?: string;
}

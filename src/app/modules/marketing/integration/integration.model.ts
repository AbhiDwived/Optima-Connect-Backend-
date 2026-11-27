import { Schema, model } from 'mongoose';
import { IIntegrationConnection } from './integration.interface';

/**
 * Integration Connection Schema
 * Stores sync configuration, authentication credentials reference, and operational health
 * for third-party marketing services (e.g. GA4, Google Search Console, Bing Webmaster).
 * Enforces a unique index on `provider` so each integration has at most one active configuration.
 */
const integrationConnectionSchema = new Schema<IIntegrationConnection>(
  {
    provider: {
      type: String,
      enum: [
        'ga4',
        'gsc',
        'bingWebmaster',
        'gbp',
        'merchantCenter',
        'googleAds',
        'metaMarketing',
        'linkedinMarketing',
        'gtm',
      ],
      required: true,
      unique: true,
    },
    label: { type: String, required: true },
    status: { type: String, enum: ['notConnected', 'connected', 'error'], default: 'notConnected' },
    authType: { type: String, required: true },
    cadence: { type: String, required: true },
    lastSyncedAt: { type: Date },
    notes: { type: String },
  },
  { timestamps: false }
);

export const IntegrationConnection = model<IIntegrationConnection>(
  'MarketingIntegrationConnection',
  integrationConnectionSchema
);

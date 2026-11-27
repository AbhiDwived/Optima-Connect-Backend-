import { Schema, model } from 'mongoose';
import { ICampaign } from './campaign.interface';

/**
 * Mongoose schema for marketing ad campaigns.
 * Captures paid and organic promotional investments across channels.
 */
const campaignSchema = new Schema<ICampaign>(
  {
    channel: {
      type: String,
      enum: ['google', 'meta', 'linkedin', 'whatsapp', 'email', 'sms', 'marketplacePromotion'],
      required: true,
    },
    name: { type: String, required: true, trim: true },
    budget: { type: Number },
    spend: { type: Number, required: true, default: 0 },
    clicks: { type: Number },
    impressions: { type: Number },
    cpc: { type: Number },
    cpm: { type: Number },
    leads: { type: Number },
    sales: { type: Number, required: true, default: 0 },
    roi: { type: Number },
    roas: { type: Number },
    dateStart: { type: Date, required: true },
    dateEnd: { type: Date, required: true },
    linkedKeywordId: { type: Schema.Types.ObjectId, ref: 'MarketingKeyword' },
    linkedLandingPage: { type: String },
    source: { type: String, enum: ['manual'], default: 'manual' },
    notes: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

/**
 * Computes derived marketing efficiency metrics before document persistence.
 * - CPC: Cost Per Click (spend / clicks)
 * - CPM: Cost Per Thousand Impressions (spend / (impressions / 1000))
 * - ROI: Return on Investment ((sales - spend) / spend)
 * - ROAS: Return on Ad Spend (sales / spend)
 */
const computeDerivedFields = (campaign: ICampaign) => {
  campaign.cpc = campaign.clicks ? Math.round((campaign.spend / campaign.clicks) * 100) / 100 : undefined;
  campaign.cpm = campaign.impressions
    ? Math.round((campaign.spend / (campaign.impressions / 1000)) * 100) / 100
    : undefined;
  campaign.roi = campaign.spend ? Math.round(((campaign.sales - campaign.spend) / campaign.spend) * 100) / 100 : undefined;
  campaign.roas = campaign.spend ? Math.round((campaign.sales / campaign.spend) * 100) / 100 : undefined;
};

/**
 * Pre-save lifecycle hook to automatically calculate derived ROI and cost metrics.
 */
campaignSchema.pre('save', function (next) {
  computeDerivedFields(this);
  next();
});

/**
 * Compound index on channel and dateStart (descending).
 * Enables fast filtering of campaign timelines by marketing medium.
 */
campaignSchema.index({ channel: 1, dateStart: -1 });

export const Campaign = model<ICampaign>('MarketingCampaign', campaignSchema);


import { Types } from 'mongoose';

/**
 * Supported acquisition and promotional marketing channels.
 */
export type TCampaignChannel =
  | 'google'
  | 'meta'
  | 'linkedin'
  | 'whatsapp'
  | 'email'
  | 'sms'
  | 'marketplacePromotion';

/**
 * Marketing campaign entity tracking ad performance and ROI.
 * 
 * Fields:
 * - 'channel': Delivery platform (Google Ads, Meta/FB, LinkedIn, WhatsApp, etc.).
 * - 'budget' vs 'spend': Allocated vs actual financial investment.
 * - 'impressions' & 'clicks': Reach and engagement volumes.
 * - 'cpc' & 'cpm': Computed cost-per-click and cost-per-mille impressions.
 * - 'leads' & 'sales': Bottom-of-funnel conversion outcomes.
 * - 'roi' & 'roas': Financial performance indicators (Return on Investment and Return on Ad Spend).
 * - 'linkedKeywordId' & 'linkedLandingPage': Cross-references to SEO keywords and destination URLs.
 */
export interface ICampaign {
  _id?: string;
  channel: TCampaignChannel;
  name: string;
  budget?: number;
  spend: number;
  clicks?: number;
  impressions?: number;
  cpc?: number;
  cpm?: number;
  leads?: number;
  sales: number;
  roi?: number;
  roas?: number;
  dateStart: Date;
  dateEnd: Date;
  linkedKeywordId?: Types.ObjectId;
  linkedLandingPage?: string;
  source: 'manual';
  notes?: string;
  createdBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}


import { Types } from 'mongoose';

/**
 * Health and operational status of an inbound backlink:
 * - 'live': Backlink is active and verified on the referring page
 * - 'lost': Backlink was removed, the page returned 404, or the rel="nofollow" attribute was added unexpectedly
 * - 'toxic': Inbound link comes from a spammy or manipulative domain that could trigger a Google penalty
 * - 'disavowed': Toxic domain has been added to Google Disavow export file to tell search engines to ignore it
 */
export type TBacklinkStatus = 'live' | 'lost' | 'toxic' | 'disavowed';

/**
 * HTML link attribute classification determining PageRank flow:
 * - 'dofollow': Passes link equity and PageRank to target destination
 * - 'nofollow': Has rel="nofollow", "sponsored", or "ugc" preventing direct PageRank transfer
 */
export type TBacklinkType = 'dofollow' | 'nofollow';

/**
 * Interface representing an inbound backlink tracked by the marketing SEO engine.
 */
export interface IBacklink {
  _id?: string;
  /** Root or subdomain pointing to Optima Connect (e.g., 'techcrunch.com') */
  referringDomain: string;
  /** Internal page on Optima Connect receiving the link */
  targetUrl: string;
  /** Clickable hypertext used in the hyperlink tag */
  anchorText?: string;
  /** Domain authority score (typically 0-100) from Ahrefs/Moz/SEMrush */
  domainRating?: number;
  /** Name of verification integration or tool (e.g., 'ahrefs', 'manual') */
  checkedVia?: string;
  /** Timestamp when link presence was last verified by crawler */
  checkedAt?: Date;
  /** Date when this backlink was first discovered */
  firstSeen?: Date;
  /** Date when backlink was last confirmed active before going lost */
  lastSeen?: Date;
  /** Health status of this link */
  status: TBacklinkStatus;
  /** Follow equity classification */
  linkType: TBacklinkType;
  /** Internal outreach notes or outreach team remarks */
  notes?: string;
  /** User who added this backlink record */
  createdBy?: Types.ObjectId;
  /** User who last modified this backlink record */
  updatedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}


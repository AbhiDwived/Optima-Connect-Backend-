import { Types } from 'mongoose';

/**
 * NAP (Name, Address, Phone) consistency status across local directories:
 * - 'consistent': NAP details exactly match official corporate business registry
 * - 'inconsistent': Discrepancy discovered in business name, address string, or telephone number
 * - 'pending': Initial crawl or manual review pending
 */
export type TNapStatus = 'consistent' | 'inconsistent' | 'pending';

/**
 * Interface representing a local business directory or map citation listing
 * (e.g., Google Business Profile, Bing Places, JustDial, IndiaMART, YellowPages).
 */
export interface ILocalListing {
  _id?: string;
  /** Directory or citation platform name (e.g., 'Google Business Profile', 'Bing Places') */
  platform: string;
  /** Business entity title displayed on the directory */
  name: string;
  /** Physical street address displayed on the directory */
  address?: string;
  /** Contact phone number displayed on the directory */
  phone?: string;
  /** NAP audit status */
  napStatus: TNapStatus;
  /** Description of the detected discrepancy if napStatus is 'inconsistent' */
  napIssueDetail?: string;
  /** Total user reviews accumulated on this listing */
  reviewCount?: number;
  /** Average star rating (e.g., 4.8 out of 5) */
  avgRating?: number;
  /** Frequency of local posting updates (e.g., 'Weekly', 'Bi-weekly') */
  postingCadence?: string;
  /** Verification badge confirmed on Google Business Profile */
  isGbpVerified?: boolean;
  /** Timestamp when listing was last audited */
  lastCheckedAt?: Date;
  /** Tactical optimization remarks */
  notes?: string;
  /** User who added this listing record */
  createdBy?: Types.ObjectId;
  /** User who last updated this listing */
  updatedBy?: Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}


import { Types } from 'mongoose';

/**
 * B2B commercial classification tags assigned to platform buyers.
 */
export type TBusinessTypeSegment =
  | 'retail'
  | 'dealer'
  | 'distributor'
  | 'wholesaler'
  | 'manufacturer'
  | 'exporter'
  | 'governmentBuyer';

/**
 * Behavioral RFM (Recency, Frequency, Monetary) segments computed from order history.
 */
export type TBehavioralSegment = 'repeatCustomer' | 'inactiveCustomer' | 'vipCustomer';

/**
 * Combined segment categorization encompassing business classification and behavioral traits.
 */
export type TSegment = TBusinessTypeSegment | TBehavioralSegment;

/**
 * Customer segment tagging record in the database.
 * 
 * Fields:
 * - 'userId': Target customer document ID.
 * - 'segment': The assigned segment category.
 * - 'isComputed': True if tagged automatically via transaction analysis; false if manually set.
 * - 'computedAt': Timestamp of the last algorithmic recalculation.
 * - 'assignedBy': Admin user who manually assigned the business-type tag.
 */
export interface ICustomerSegmentTag {
  _id?: string;
  userId: Types.ObjectId;
  segment: TSegment;
  isComputed: boolean;
  computedAt?: Date;
  assignedBy?: Types.ObjectId;
  createdAt?: Date;
}


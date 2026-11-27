import { Types } from 'mongoose';

/**
 * Categorization types for external logistics partner anomalies.
 * Flags operational exceptions requiring admin investigation or manual reconciliation.
 */
export type TIntegrationAlertType =
  | 'CREATE_UNKNOWN'          // Carrier API timed out or returned 5xx; parcel state unknown
  | 'CANCEL_FAILED'           // Remote shipment cancellation request failed on carrier platform
  | 'PERSIST_FAILED'          // Carrier booking succeeded but local database write failed
  | 'CANCELED_MID_CREATE'     // Customer cancelled order while carrier booking was in-flight
  | 'REVERSE_NOT_SERVICEABLE' // No courier available for a return pickup route
  | 'QC_FAILED'               // Returned item failed quality control inspection at warehouse
  | 'OTHER';                  // Generic unclassified logistics integration anomaly

/**
 * Interface representing a recorded integration alert.
 * Stored in the database and monitored via admin dashboard control tower.
 */
export interface TIntegrationAlert {
  _id?: string;

  /** Anomaly category */
  type: TIntegrationAlertType;

  /** Associated order ID */
  orderId?: Types.ObjectId | string;

  /** Associated vendor fulfillment unit ID */
  fulfillmentId?: Types.ObjectId | string;

  /** Seller merchant email address */
  sellerEmail?: string;

  /** Detailed diagnostic message explaining what failed */
  message: string;

  /** Indicates whether the issue has been resolved by an administrator */
  resolved: boolean;

  /** Timestamp when the alert was marked resolved */
  resolvedAt?: Date;

  /** Identifier or email of admin who marked the alert resolved */
  resolvedBy?: string;

  /** Administrative notes on how the exception was remediated */
  resolutionNote?: string;

  /** Timestamp when alert record was generated */
  createdAt?: Date;

  /** Timestamp when alert record was last modified */
  updatedAt?: Date;
}

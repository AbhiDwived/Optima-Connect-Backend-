import { Types } from 'mongoose';

/**
 * State machine status values for an order fulfillment.
 * Tracks the lifecycle of a vendor packaging unit from order split
 * through distributed creation locks, carrier booking, and final parcel delivery.
 */
export type TFulfillmentStatus =
  | 'PENDING_CREATION'   // Initial state after order split, awaiting courier booking
  | 'CREATING'           // Distributed lock acquired during active carrier API dispatch
  | 'CREATE_UNKNOWN'     // Ambiguous network failure; requires verification before retry
  | 'IN_PROGRESS'        // Carrier order confirmed and parcel in active logistics workflow
  | 'PARTIALLY_DELIVERED'// Some shipments in this fulfillment arrived, others in transit
  | 'RTO_IN_PROGRESS'    // Return-To-Origin triggered; parcel heading back to seller
  | 'DELIVERED'          // All items successfully delivered to customer
  | 'PARTIALLY_FULFILLED'// Some items fulfilled, remainder cancelled
  | 'CANCELLED';         // Packaging or shipment was revoked and cancelled

/**
 * Interface representing a vendor fulfillment packaging unit.
 * When a customer places a multi-vendor order, it is split into separate
 * fulfillments—one per vendor—so each seller can pack and ship independently.
 */
export interface TFulfillment {
  _id?: string;

  /** Reference to the parent checkout order */
  orderId: Types.ObjectId | string;

  /** Reference to the seller merchant */
  sellerId: Types.ObjectId | string;

  /** Seller merchant email for tenant scoping and notifications */
  sellerEmail: string;

  /** Warehouse or pickup location identifier */
  warehouseId: string;

  /** Specific product line items assigned to this seller packaging unit */
  items: Array<{
    productId: string;
    quantity: number;
    price: number;
    name?: string;
  }>;

  /** Total parcel gross weight in kilograms */
  weight?: number;

  /** Parcel volumetric dimensions */
  dimensions?: {
    length?: number;
    breadth?: number;
    height?: number;
  };

  /** Current state of this fulfillment */
  status: TFulfillmentStatus;

  /** Timestamp when fulfillment was cancelled */
  cancelledAt?: Date;

  /** Timestamp when fulfillment record was created */
  createdAt?: Date;

  /** Timestamp when fulfillment record was last updated */
  updatedAt?: Date;
}

import { Types } from 'mongoose';

/**
 * Logistics parcel status stages for physical shipments.
 * Reflects real-time milestones reported by carrier tracking feeds.
 */
export type TShipmentStatus =
  | 'CREATED'           // Initial shipment draft created on carrier platform
  | 'AWB_ASSIGNED'      // Air Waybill tracking number generated
  | 'PICKUP_SCHEDULED'  // Carrier courier pickup booked for merchant location
  | 'PICKED_UP'         // Courier scanned parcel and received package from seller
  | 'IN_TRANSIT'        // Parcel moving across logistics transit hubs
  | 'OUT_FOR_DELIVERY'  // Courier rider dispatched for final delivery to customer
  | 'DELIVERED'         // Successfully delivered to customer destination
  | 'UNDELIVERED'       // Delivery attempted but failed (e.g., customer unavailable)
  | 'RTO_IN_TRANSIT'    // Return-To-Origin active; parcel being transported back to merchant
  | 'RTO_DELIVERED'     // Return package received back by merchant
  | 'CANCELLED';        // Shipment cancelled and revoked

/**
 * Interface representing a physical shipping package registered with a carrier partner.
 * Holds carrier identifiers, tracking numbers, shipping document links, and event timestamps.
 */
export interface TShipment {
  _id?: string;

  /** Reference to the parent fulfillment packaging unit */
  fulfillmentId: Types.ObjectId | string;

  /** Carrier platform order ID (e.g., Shiprocket order ID) */
  providerOrderId?: number;

  /** Carrier platform shipment ID (e.g., Shiprocket shipment ID) */
  providerShipmentId?: number;

  /** Air Waybill (AWB) tracking number */
  awb?: string;

  /** Courier partner company ID */
  courierId?: number;

  /** Courier company name (e.g., Delhivery, BlueDart, DTDC) */
  courierName?: string;

  /** Normalized shipment status */
  status: TShipmentStatus;

  /** Raw status text reported directly by the carrier partner */
  rawStatus?: string;

  /** Timestamp when pickup was scheduled */
  pickupScheduledAt?: Date;

  /** Timestamp when parcel was physically collected by the courier */
  pickedUpAt?: Date;

  /** Timestamp when parcel was delivered to the customer */
  deliveredAt?: Date;

  /** Timestamp when parcel shipment was cancelled */
  cancelledAt?: Date;

  /** URL to download or print the shipping label */
  labelUrl?: string;

  /** URL to download or print the courier manifest */
  manifestUrl?: string;

  /** Timestamp of the last tracking poll check */
  lastCheckedAt?: Date;

  /** Timestamp when shipment record was created */
  createdAt?: Date;

  /** Timestamp when shipment record was last updated */
  updatedAt?: Date;
}

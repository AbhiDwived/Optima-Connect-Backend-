import { Document, Types } from "mongoose";

/**
 * Interface representing a logistics courier dispatch request.
 * Encapsulates customer shipping details, seller pickup information,
 * line items being shipped, package weight, and carrier tracking data.
 */
export interface ICourierRequest extends Document {
  /** Reference to the parent checkout order */
  orderId: string;

  /** Reference to the vendor-specific fulfillment record for split shipments */
  fulfillmentId?: Types.ObjectId;

  /** Customer destination shipping address and contact details */
  customer: {
    fullName: string;
    phone: string;
    email: string;
    address: string;
    city: string;
    state: string;
    country: string;
    pincode: string;
    deliveryNote?: string;
  };

  /** Seller pickup location and vendor contact details */
  seller: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    state: string;
    country: string;
    pincode: string;
    whatsapp?: string;
    socialLinks?: {
      facebook?: string;
      instagram?: string;
    };
  };

  /** Specific product line items included in this physical parcel */
  orderItems: {
    productName: string;
    quantity: number;
    price: number;
    color?: string;  
    size?: string;   
    productImage: string[];  
  }[];

  /** Amount to collect on delivery for COD orders (0 for prepaid orders) */
  codAmount: number;

  /** Air Waybill (AWB) or tracking number provided by the logistics partner */
  trackingId?: string;

  /** Full carrier API response snapshot stored for audit and dispute resolution */
  responsePayload?: unknown;

  /** Parcel weight in kilograms used for freight rate calculation */
  weight?: number;

  /** Selected courier company ID from serviceability recommendations */
  courierId?: number;

  /** Estimated courier delivery charge / rate returned from serviceability */
  courierRate?: number;

  /** Chosen courier partner name */
  courierName?: string;
}

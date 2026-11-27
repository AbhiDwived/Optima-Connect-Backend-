import { Schema, model } from "mongoose";
import { ICourierRequest } from "./courier.interface";

/**
 * Mongoose schema for courier shipment bookings.
 * Persists shipping parcel details, customer delivery addresses, seller pickup locations,
 * line items, COD collection amounts, and tracking IDs from external carrier partners (e.g., Shiprocket).
 */
const courierSchema = new Schema<ICourierRequest>(
  {
    /** Order identifier string linking to checkout order document */
    orderId: { type: String, required: true },

    /** Optional reference linking to the vendor's fulfillment record */
    fulfillmentId: { type: Schema.Types.ObjectId, ref: 'Fulfillment', required: false },

    /** Customer destination contact and delivery information */
    customer: {
      fullName: { type: String, required: true },
      phone: { type: String, required: true },
      email: { type: String, required: true },
      address: { type: String, required: true },
      city: { type: String, required: true },
      district: { type: String, required: true },
      deliveryNote: { type: String },  // optional special instructions from customer
      country: { type: String, required: true },
    },

    /** Seller merchant pickup location and contact details */
    seller: {
      name: { type: String, required: true },
      email: { type: String, required: true },
      phone: { type: String, required: true },
      location: { type: String, required: true },
      whatsapp: { type: String }, // optional WhatsApp channel for shipping notifications
      socialLinks: {
        facebook: { type: String },
        instagram: { type: String },
      },
    },

    /** Product items packed inside this parcel */
    orderItems: [
      {
        productName: { type: String, required: true },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        color: { type: String },  // optional variant attribute
        size: { type: String },   // optional variant attribute
        productImage: { type: [String], required: true }, // product photo URLs
      },
    ],

    /** Cash-on-Delivery amount to collect from the customer */
    codAmount: { type: Number, required: true },

    /** Air Waybill (AWB) or tracking number assigned by logistics partner */
    trackingId: { type: String },

    /** Raw response payload returned from carrier partner API for audit and debugging */
    responsePayload: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

/**
 * Compound unique index preventing duplicate courier bookings for the same order and seller.
 * In multi-vendor orders, each seller dispatches their items independently,
 * but no seller should ever generate multiple active courier bookings for the same order.
 */
courierSchema.index({ orderId: 1, "seller.email": 1 }, { unique: true });

export const Courier = model<ICourierRequest>("Courier", courierSchema);

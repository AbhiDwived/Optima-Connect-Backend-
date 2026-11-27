import { Schema, model } from 'mongoose';
import { TShipment } from './shipment.interface';
import { JsonTransformRet } from '../../utils/jsonTransform';

/**
 * Mongoose schema for physical logistics shipments.
 * Persists carrier identifiers, AWB tracking numbers, milestone dates, and document links.
 */
const shipmentSchema = new Schema<TShipment>(
  {
    /** Reference to the parent fulfillment */
    fulfillmentId: { type: Schema.Types.ObjectId, ref: 'Fulfillment', required: true },

    /** External provider order identifier (Shiprocket order ID) */
    providerOrderId: { type: Number },

    /** External provider shipment identifier (Shiprocket shipment ID) */
    providerShipmentId: { type: Number },

    /** Air Waybill (AWB) tracking number */
    awb: { type: String },

    /** Carrier courier company identifier */
    courierId: { type: Number },

    /** Carrier courier partner name */
    courierName: { type: String },

    /** Current milestone status of the physical parcel */
    status: {
      type: String,
      required: true,
      default: 'CREATED',
      enum: [
        'CREATED',
        'AWB_ASSIGNED',
        'PICKUP_SCHEDULED',
        'PICKED_UP',
        'IN_TRANSIT',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'UNDELIVERED',
        'RTO_IN_TRANSIT',
        'RTO_DELIVERED',
        'CANCELLED',
      ],
    },

    /** Raw textual status string reported by the carrier */
    rawStatus: { type: String },

    /** Date pickup was scheduled */
    pickupScheduledAt: { type: Date },

    /** Date parcel was collected by courier */
    pickedUpAt: { type: Date },

    /** Date parcel was delivered */
    deliveredAt: { type: Date },

    /** Date shipment was cancelled */
    cancelledAt: { type: Date },

    /** Direct URL to shipping label PDF */
    labelUrl: { type: String },

    /** Direct URL to shipping manifest PDF */
    manifestUrl: { type: String },

    /** Last timestamp when carrier tracking status was queried */
    lastCheckedAt: { type: Date },
  },
  { timestamps: true }
);

/** Single-field index for fetching shipments by fulfillment ID */
shipmentSchema.index({ fulfillmentId: 1 });

/** Single-field index for resolving shipments by Shiprocket provider order ID */
shipmentSchema.index({ providerOrderId: 1 });

/** Single-field index for looking up shipments by Air Waybill (AWB) number */
shipmentSchema.index({ awb: 1 });

/** Compound index for background cron jobs polling active, un-delivered shipments */
shipmentSchema.index({ status: 1, lastCheckedAt: 1 });

/** JSON serializer cleaning internal Mongoose metadata */
shipmentSchema.set('toJSON', {
  transform: (doc, ret: JsonTransformRet) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Shipment = model<TShipment>('Shipment', shipmentSchema);

export default Shipment;

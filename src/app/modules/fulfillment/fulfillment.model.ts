import { Schema, model } from 'mongoose';
import { TFulfillment } from './fulfillment.interface';
import { JsonTransformRet } from '../../utils/jsonTransform';

/**
 * Mongoose schema for the Fulfillment model.
 * Represents a discrete merchant packaging and shipping unit for an order.
 * Tracks line items, parcel weight, volumetric dimensions, and state transitions.
 */
const fulfillmentSchema = new Schema<TFulfillment>(
  {
    /** Reference to parent Checkout order */
    orderId: { type: Schema.Types.ObjectId, ref: 'Checkout', required: true },

    /** Reference to the merchant Seller document */
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true },

    /** Seller merchant email address */
    sellerEmail: { type: String, required: true },

    /** Unique warehouse / pickup location tag */
    warehouseId: { type: String, required: true },

    /** Line items included in this fulfillment parcel */
    items: [
      {
        productId: { type: String, required: true },
        quantity: { type: Number, required: true },
        price: { type: Number, required: true },
        name: { type: String },
      },
    ],

    /** Estimated gross weight in kg */
    weight: { type: Number },

    /** Physical parcel dimensions (cm) */
    dimensions: {
      length: { type: Number },
      breadth: { type: Number },
      height: { type: Number },
    },

    /** Lifecycle state machine status */
    status: {
      type: String,
      required: true,
      default: 'PENDING_CREATION',
      enum: [
        'PENDING_CREATION',
        'CREATING',
        'CREATE_UNKNOWN',
        'IN_PROGRESS',
        'PARTIALLY_DELIVERED',
        'RTO_IN_PROGRESS',
        'DELIVERED',
        'PARTIALLY_FULFILLED',
        'CANCELLED',
      ],
    },

    /** Timestamp when fulfillment cancellation occurred */
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);

/** Single-field index for querying all fulfillments on a specific order */
fulfillmentSchema.index({ orderId: 1 });

/** Compound index for vendor dashboard queries filtering by seller and status */
fulfillmentSchema.index({ sellerId: 1, status: 1 });

/**
 * Compound unique index ensuring idempotency.
 * Exactly one fulfillment can exist per seller and warehouse for any order,
 * preventing race conditions and double-packing of goods.
 */
fulfillmentSchema.index({ orderId: 1, sellerId: 1, warehouseId: 1 }, { unique: true });

/** JSON transformer normalizing _id to id and removing internal Mongoose version keys */
fulfillmentSchema.set('toJSON', {
  transform: (doc, ret: JsonTransformRet) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const Fulfillment = model<TFulfillment>('Fulfillment', fulfillmentSchema);

export default Fulfillment;

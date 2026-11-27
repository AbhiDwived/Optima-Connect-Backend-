import { Schema, model } from 'mongoose';
import { TIntegrationAlert } from './integrationAlert.interface';
import { JsonTransformRet } from '../../utils/jsonTransform';

/**
 * Mongoose schema for integration alerts.
 * Captures external logistics failures, network timeouts, and reconciliation needs.
 */
const integrationAlertSchema = new Schema<TIntegrationAlert>(
  {
    /** Alert category indicating type of carrier error */
    type: {
      type: String,
      required: true,
      enum: ['CREATE_UNKNOWN', 'CANCEL_FAILED', 'PERSIST_FAILED', 'CANCELED_MID_CREATE', 'REVERSE_NOT_SERVICEABLE', 'QC_FAILED', 'OTHER'],
    },

    /** Linked order ID */
    orderId: { type: Schema.Types.ObjectId, ref: 'Checkout' },

    /** Linked fulfillment packaging unit ID */
    fulfillmentId: { type: Schema.Types.ObjectId, ref: 'Fulfillment' },

    /** Associated merchant email address */
    sellerEmail: { type: String },

    /** Detailed error description and diagnostic parameters */
    message: { type: String, required: true },

    /** Whether the issue has been manually reconciled */
    resolved: { type: Boolean, required: true, default: false },

    /** Timestamp when marked resolved */
    resolvedAt: { type: Date },

    /** Admin user who resolved the issue */
    resolvedBy: { type: String },

    /** Detailed explanation of the resolution steps taken */
    resolutionNote: { type: String },
  },
  { timestamps: true }
);

/** Compound index for fetching unresolved alerts sorted newest first on the admin control tower */
integrationAlertSchema.index({ resolved: 1, createdAt: -1 });

/** Single-field index for querying alerts by fulfillment ID */
integrationAlertSchema.index({ fulfillmentId: 1 });

/** Standard JSON serialization removing internal Mongoose fields */
integrationAlertSchema.set('toJSON', {
  transform: (doc, ret: JsonTransformRet) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const IntegrationAlert = model<TIntegrationAlert>('IntegrationAlert', integrationAlertSchema);

export default IntegrationAlert;

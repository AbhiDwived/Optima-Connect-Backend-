import { Schema, model } from 'mongoose';
import { TTrackingEvent } from './trackingEvent.interface';
import { JsonTransformRet } from '../../utils/jsonTransform';

/**
 * Mongoose schema for TrackingEvent.
 * Appends immutable milestone updates for packages throughout their transit journey.
 */
const trackingEventSchema = new Schema<TTrackingEvent>(
  {
    /** Reference to the Shipment */
    shipmentId: { type: Schema.Types.ObjectId, ref: 'Shipment', required: true },

    /** Normalized system status of the event */
    status: { type: String, required: true },

    /** Raw status string from carrier partner */
    rawStatus: { type: String },

    /** Transit hub location or city */
    location: { type: String },

    /** Carrier commentary or scan remarks */
    remark: { type: String },

    /** Date and time when the milestone occurred at the carrier facility */
    occurredAt: { type: Date },

    /** Date and time when our server processed the event */
    receivedAt: { type: Date, required: true, default: Date.now },

    /** Event source ingestion type */
    source: { type: String, required: true, enum: ['webhook', 'cron', 'manual'] },

    /** Full raw JSON payload received from carrier partner */
    raw: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

/** Compound index for fetching a shipment's tracking timeline in reverse chronological order */
trackingEventSchema.index({ shipmentId: 1, receivedAt: -1 });

/** Standard JSON serializer removing internal Mongoose metadata */
trackingEventSchema.set('toJSON', {
  transform: (doc, ret: JsonTransformRet) => {
    ret.id = ret._id?.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

const TrackingEvent = model<TTrackingEvent>('TrackingEvent', trackingEventSchema);

export default TrackingEvent;

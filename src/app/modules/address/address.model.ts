import { Schema, model } from 'mongoose';
import { TAddress } from './address.interface';

const addressSchema = new Schema<TAddress>(
  {
    userId: { type: String, required: true, ref: 'User' },
    name: { type: String, required: true },
    phone: { type: String, required: true },
    pincode: { type: String, required: true },
    locality: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    state: { type: String, required: true },
    landmark: { type: String },
    alternatePhone: { type: String },
    addressType: { type: String, enum: ['Home', 'Work'], required: true },
    isDefault: { type: Boolean, default: false },
    gstin: { type: String },
    pan: { type: String },
  },
  {
    timestamps: true,
  }
);

// Index on userId for fast search when loading user addresses during checkout
addressSchema.index({ userId: 1 });

export const Address = model<TAddress>('Address', addressSchema);
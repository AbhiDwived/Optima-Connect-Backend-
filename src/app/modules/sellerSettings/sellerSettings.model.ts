import { Schema, model } from 'mongoose';

/**
 * TSellerSettings: Interface defining global, platform-wide seller monetization configurations.
 * Controls which merchant pricing and business models (recurring membership subscriptions
 * vs transaction commissions) are actively offered across the marketplace.
 */
interface TSellerSettings {
  /** Enables or disables the fixed subscription plan model for sellers */
  subscriptionEnabled: boolean;
  /** Enables or disables the per-order percentage commission model for sellers */
  commissionEnabled: boolean;
  /** Audit timestamp of the most recent configuration change */
  updatedAt: Date;
}

/**
 * sellerSettingsSchema: Mongoose schema implementing a platform singleton configuration document.
 * Both monetization switches default to true, enabling multi-vendor operational flexibility.
 */
const sellerSettingsSchema = new Schema<TSellerSettings>(
  {
    // Global toggle allowing sellers to enroll in monthly/annual subscription tiers
    subscriptionEnabled: { type: Boolean, default: true },
    // Global toggle allowing sellers to operate under commission deductions per completed sale
    commissionEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const SellerSettings = model<TSellerSettings>('SellerSettings', sellerSettingsSchema);
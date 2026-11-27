import { Schema, model } from 'mongoose';
import { TCoupon } from './coupon.interface';

/**
 * Mongoose schema for the Coupon collection.
 * Tracks voucher codes, discount formulas, eligibility scoping, and usage counters.
 */
const couponSchema = new Schema<TCoupon>(
  {
    code: { type: String, required: true, trim: true, uppercase: true },
    discountType: { type: String, enum: ['percentage', 'fixed'], required: true },
    discountValue: { type: Number, required: true, min: 0 },
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: false },
    sellerId: { type: Schema.Types.ObjectId, ref: 'User', required: false },
    isActive: { type: Boolean, default: true },
    minOrderAmount: { type: Number, min: 0 },
    perUserLimit: { type: Number, min: 1 },
    isNewUserOnly: { type: Boolean, default: false },
    usedByUsers: [
      {
        userId: { type: Schema.Types.ObjectId, ref: 'User' },
        orderId: { type: Schema.Types.ObjectId, ref: 'Checkout' },
        usedAt: { type: Date, default: Date.now },
      },
    ],
    usageLimit: { type: Number, min: 1 },
    usedCount: { type: Number, default: 0, min: 0 },
    startsAt: { type: Date },
    expiresAt: { type: Date }
  },
  { timestamps: true }
);

// Unique index on coupon code: prevents duplicates and speeds up checkout redemption lookups.
couponSchema.index({ code: 1 }, { unique: true });

// Index on productId: enables quick discovery of coupons applicable to a specific product.
couponSchema.index({ productId: 1 });

// Index on sellerId: allows sellers to query all campaigns created for their catalog.
couponSchema.index({ sellerId: 1 });

// Index on isActive: speeds up storefront queries showing active promotions.
couponSchema.index({ isActive: 1 });

const Coupon = model<TCoupon>('Coupon', couponSchema);
export default Coupon;
import { Document, Types } from 'mongoose';

/**
 * Data contract representing promotional discount coupons.
 * 
 * Business fields:
 * - `code`: Unique uppercase voucher code entered by customer at checkout.
 * - `discountType`: Either 'percentage' (e.g. 10% off) or 'fixed' (e.g. ₹50 off).
 * - `discountValue`: Numerical value of the discount.
 * - `productId` / `sellerId`: Optional scoping to restrict the coupon to a specific product or seller.
 * - `usageLimit` / `usedCount`: Caps maximum redemption volume to control campaign budget.
 * - `startsAt` / `expiresAt`: Campaign start and expiry dates.
 */
export type TCoupon = {
  code: string;
  discountType: 'percentage' | 'fixed';
  discountValue: number;
  productId?: Types.ObjectId;
  sellerId?: Types.ObjectId;
  isActive: boolean;
  minOrderAmount?: number;
  perUserLimit?: number;
  isNewUserOnly?: boolean;
  usedByUsers?: Array<{
    userId: Types.ObjectId;
    orderId?: Types.ObjectId;
    usedAt: Date;
  }>;
  usageLimit?: number;
  usedCount: number;
  startsAt?: Date;
  expiresAt?: Date;
  createdAt?: Date;
  updatedAt?: Date;
} & Document;
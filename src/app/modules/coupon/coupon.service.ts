import { HydratedDocument, Types } from 'mongoose';
import { TProduct } from '../product/product.interface';
import { TCoupon } from './coupon.interface';
import Coupon from './coupon.model';
import Product from '../product/product.model';
import { Seller } from '../seller/seller.model';
import { User } from '../user/user.model';
import { emailShell, kvTable } from '../../utils/emailLayout';
import { NotificationDispatcher } from '../../notifications/notificationService';
import AppError from '../../errors/AppError';
import httpStatus from 'http-status';
import logger from '../../utils/logger';

/**
 * Enforces multi-tenant product ownership for coupons.
 * Admins have global access, while sellers are strictly restricted
 * to creating and managing coupons only for products registered under their seller email.
 */
const assertOwnsCouponProduct = async (productId: unknown, callerRole?: string, callerEmail?: string) => {
  if (callerRole === 'admin') {
    return;
  }

  if (!productId) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Product ID is required for seller coupons');
  }

  const product = await Product.findById(productId);
  if (!product || !callerEmail || product.sellerEmail !== callerEmail) {
    throw new AppError(httpStatus.FORBIDDEN, 'You can only manage coupons for your own products');
  }
};

/**
 * Escapes regex special characters in a user-provided coupon string.
 * Prevents regex injection and irregular pattern crashes during case-insensitive code lookups.
 */
const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Creates a new discount coupon in the system.
 * Normalizes code to uppercase, verifies uniqueness, checks seller product ownership,
 * auto-links seller ID if omitted, and sends a notification email to the seller.
 */
const createCoupon = async (payload: Partial<TCoupon>, callerRole?: string, callerEmail?: string) => {
  if (payload.code) {
    payload.code = payload.code.trim().toUpperCase();
  }

  if (!payload.code) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Coupon code is required');
  }

  const existingCoupon = await Coupon.findOne({ code: payload.code });
  if (existingCoupon) {
    throw new AppError(httpStatus.BAD_REQUEST, `Coupon code '${payload.code}' already exists`);
  }

  let product: HydratedDocument<TProduct> | null = null;
  if (payload.productId) {
    product = await Product.findById(payload.productId);
    if (!product) {
      throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
    }

    if (callerRole !== 'admin' && (!callerEmail || product.sellerEmail !== callerEmail)) {
      throw new AppError(httpStatus.FORBIDDEN, 'You can only create coupons for your own products');
    }

    if (!payload.sellerId) {
      if (product.sellerId) {
        payload.sellerId = product.sellerId;
      } else if (product.sellerEmail) {
        const sellerUser = await User.findOne({ email: product.sellerEmail });
        if (sellerUser) {
          payload.sellerId = sellerUser._id as Types.ObjectId;
        }
      }
    }
  } else if (callerRole !== 'admin') {
    throw new AppError(httpStatus.BAD_REQUEST, 'Product ID is required for seller coupons');
  }

  const result = await Coupon.create(payload);

  if (payload.sellerId && product) {
    const seller = await Seller.findById(payload.sellerId);
    if (seller?.userEmail) {
      NotificationDispatcher.notifyEmail({
        event: 'coupon.created',
        to: seller.userEmail,
        subject: 'Coupon Created',
        html: emailShell(
          `
            ${kvTable([
              ['Product', product.name],
              ['Code', result.code],
              ['Discount', result.discountType === 'percentage' ? `${result.discountValue}%` : `₹${result.discountValue}`],
              ...(result.expiresAt ? ([['Expires', result.expiresAt.toLocaleDateString()]] as [string, string][]) : []),
            ])}
          `,
          { eyebrow: 'Coupons', title: 'Your coupon is live' }
        ),
      }).catch((err) => logger.error('Coupon created email failed:', err?.message));
    }
  }

  return await Coupon.findById(result._id)
    .populate('productId', 'name price productImages sellerName sellerEmail sku')
    .populate('sellerId', 'name email role');
};

/**
 * Retrieves all coupons across the entire store sorted newest first.
 * Populates linked product and seller information for admin management.
 */
const getAllCoupons = async () => {
  const result = await Coupon.find()
    .populate('productId', 'name price productImages sellerName sellerEmail sku category')
    .populate('sellerId', 'name email role')
    .sort({ createdAt: -1 });
  return result;
};

/**
 * Retrieves active, non-expired coupons applicable to a given product.
 * Filters by current date against startsAt and expiresAt so shoppers see only valid offers.
 */
const getCouponsByProduct = async (productId: string) => {
  const now = new Date();
  const result = await Coupon.find({ 
    productId, 
    isActive: true,
    $and: [
      {
        $or: [
          { startsAt: { $exists: false } },
          { startsAt: { $lte: now } }
        ]
      },
      {
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gte: now } }
        ]
      }
    ]
  }).populate('productId', 'name price productImages');
  return result;
};

/**
 * Retrieves all coupons associated with a specific seller ID.
 * Allows sellers to review their active and historical discount campaigns.
 */
const getCouponsBySeller = async (sellerId: string) => {
  const result = await Coupon.find({ sellerId })
    .populate('productId', 'name price productImages sellerName sellerEmail sku')
    .populate('sellerId', 'name email role')
    .sort({ createdAt: -1 });
  return result;
};

/**
 * Validates a coupon code during checkout and checks eligibility.
 * Ensures the coupon exists, is active, matches product restrictions,
 * is within the valid date window, and has not exceeded total usage limits.
 */
const applyCoupon = async (
  code: string,
  productId?: string,
  totalAmount?: number,
  userId?: string
) => {
  if (!code || !code.trim()) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Coupon code is required');
  }

  const trimmed = code.trim();
  const escaped = escapeRegex(trimmed);

  const coupon = await Coupon.findOne({ 
    $or: [
      { code: trimmed.toUpperCase() },
      { code: { $regex: new RegExp(`^${escaped}$`, 'i') } }
    ],
    isActive: true 
  }).populate('productId');

  if (!coupon) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid coupon code');
  }

  if (coupon.productId && productId) {
    const couponProdId = (coupon.productId as unknown as { _id?: { toString(): string } } | undefined)?._id?.toString() || coupon.productId.toString();
    if (couponProdId !== productId.toString()) {
      throw new AppError(httpStatus.BAD_REQUEST, 'This coupon is not valid for the selected product');
    }
  }

  if (coupon.startsAt && new Date() < coupon.startsAt) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Coupon is not yet active');
  }

  if (coupon.expiresAt && new Date() > coupon.expiresAt) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Coupon has expired');
  }

  if (coupon.usageLimit && coupon.usedCount >= coupon.usageLimit) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Coupon usage limit exceeded');
  }

  // Check minimum order amount on gross total
  if (coupon.minOrderAmount && totalAmount !== undefined) {
    if (totalAmount <= coupon.minOrderAmount) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        `Total order amount must be more than ₹${coupon.minOrderAmount} to apply '${coupon.code}'. Current total is ₹${Math.round(totalAmount)}.`
      );
    }
  }

  // Check per-user limit (e.g. 3 uses per user)
  if (coupon.perUserLimit && userId) {
    const userUsedCount = (coupon.usedByUsers || []).filter(
      (entry) => entry.userId && entry.userId.toString() === userId.toString()
    ).length;

    if (userUsedCount >= coupon.perUserLimit) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        `You have already used coupon '${coupon.code}' all ${coupon.perUserLimit} times.`
      );
    }
  }

  return coupon;
};

/**
 * Updates an existing coupon while enforcing tenant boundaries.
 * Prevents non-admins from altering internal counters (usedCount) or reassigning products/sellers.
 * Admin can re-link or detach products, and any modified code is checked for uniqueness.
 */
const updateCoupon = async (id: string, payload: Partial<TCoupon>, callerRole?: string, callerEmail?: string) => {
  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw new AppError(httpStatus.NOT_FOUND, 'Coupon not found');
  }

  await assertOwnsCouponProduct(coupon.productId, callerRole, callerEmail);

  const sanitizedPayload = { ...payload };
  if (callerRole !== 'admin') {

    delete sanitizedPayload.usedCount;
    delete sanitizedPayload.sellerId;
    delete sanitizedPayload.productId;
  } else {

    if ('productId' in payload && !payload.productId) {
      sanitizedPayload.productId = undefined;
      sanitizedPayload.sellerId = undefined;

      await Coupon.findByIdAndUpdate(id, { $unset: { productId: 1, sellerId: 1 } });
    } else if (sanitizedPayload.productId && String(sanitizedPayload.productId) !== String(coupon.productId)) {
      const product = await Product.findById(sanitizedPayload.productId);
      if (product) {
        if (product.sellerId) {
          sanitizedPayload.sellerId = product.sellerId;
        } else if (product.sellerEmail) {
          const sellerUser = await User.findOne({ email: product.sellerEmail });
          if (sellerUser) {
            sanitizedPayload.sellerId = sellerUser._id as Types.ObjectId;
          }
        }
      }
    }
  }

  if (sanitizedPayload.code) {
    sanitizedPayload.code = sanitizedPayload.code.trim().toUpperCase();
    const duplicate = await Coupon.findOne({ code: sanitizedPayload.code, _id: { $ne: id } });
    if (duplicate) {
      throw new AppError(httpStatus.BAD_REQUEST, `Coupon code '${sanitizedPayload.code}' already exists`);
    }
  }

  const result = await Coupon.findByIdAndUpdate(id, sanitizedPayload, { new: true })
    .populate('productId', 'name price productImages sellerName sellerEmail sku category')
    .populate('sellerId', 'name email role');
  return result;
};

/**
 * Deletes a coupon by ID.
 * Non-admin callers must own the product associated with the coupon to perform deletion.
 */
const deleteCoupon = async (id: string, callerRole?: string, callerEmail?: string) => {
  const coupon = await Coupon.findById(id);
  if (!coupon) {
    throw new AppError(httpStatus.NOT_FOUND, 'Coupon not found');
  }

  await assertOwnsCouponProduct(coupon.productId, callerRole, callerEmail);

  const result = await Coupon.findByIdAndDelete(id);
  return result;
};

/**
 * Retrieves all currently active and unexpired coupons storewide.
 * Evaluates startsAt and expiresAt timestamps against current server time
 * to return coupons eligible for public banner promotions.
 */
const getAllActiveCoupons = async () => {
  const now = new Date();
  const result = await Coupon.find({ 
    isActive: true,
    $and: [
      {
        $or: [
          { startsAt: { $exists: false } },
          { startsAt: { $lte: now } }
        ]
      },
      {
        $or: [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gte: now } }
        ]
      }
    ]
  }).populate('productId', 'name price productImages sellerName sellerEmail sku');
  return result;
};

export const CouponService = {
  createCoupon,
  getAllCoupons,
  getCouponsByProduct,
  getCouponsBySeller,
  applyCoupon,
  updateCoupon,
  deleteCoupon,
  getAllActiveCoupons,
};
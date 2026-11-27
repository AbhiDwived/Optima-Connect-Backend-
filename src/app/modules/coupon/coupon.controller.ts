import { Request, Response } from 'express';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import { CouponService } from './coupon.service';

/**
 * Creates a new discount coupon.
 * Accessible to sellers and admins. Forwards the caller's role and email
 * to verify that sellers can only generate coupons for products they own.
 */
const createCoupon = catchAsync(async (req: Request, res: Response) => {
  const result = await CouponService.createCoupon(req.body, req.user?.role, req.user?.email);
  
  sendResponse(res, {
    statusCode: 201,
    success: true,
    message: 'Coupon created successfully',
    data: result,
  });
});

/**
 * Retrieves all coupons associated with a specific seller ID.
 * Used by sellers and admins to manage vendor-level promotional discounts.
 */
const getCouponsBySeller = catchAsync(async (req: Request, res: Response) => {
  // A seller may only read their own coupons; the URL id is ignored for sellers so they
  // cannot enumerate another seller's promotions. Admins may query any seller id.
  const caller = (req as unknown as { user?: { _id?: unknown; role?: string } }).user;
  const sellerId = caller?.role === 'admin' ? req.params.sellerId : String(caller?._id ?? '');
  const result = await CouponService.getCouponsBySeller(sellerId);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Coupons retrieved successfully',
    data: result,
  });
});

/**
 * Validates and calculates discount for an entered coupon code.
 * Accessible to customers during checkout to test if a coupon code
 * is active, not expired, within usage limits, and eligible for the product.
 */
const applyCoupon = catchAsync(async (req: Request, res: Response) => {
  const { code, productId, totalAmount, userId } = req.body;
  const resolvedUserId = (req as any).user?._id?.toString() || userId;
  const result = await CouponService.applyCoupon(code, productId, totalAmount, resolvedUserId);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Coupon applied successfully',
    data: result,
  });
});

/**
 * Updates an existing coupon by its ID.
 * Accessible to sellers and admins. Passes caller credentials to ensure
 * sellers cannot modify coupons belonging to other merchants.
 */
const updateCoupon = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  const result = await CouponService.updateCoupon(id, req.body, req.user?.role, req.user?.email);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Coupon updated successfully',
    data: result,
  });
});

/**
 * Deletes a coupon by its ID.
 * Accessible to sellers and admins. Verifies product ownership so sellers
 * can only delete their own promotional coupons.
 */
const deleteCoupon = catchAsync(async (req: Request, res: Response) => {
  const { id } = req.params;
  await CouponService.deleteCoupon(id, req.user?.role, req.user?.email);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Coupon deleted successfully',
    data: null,
  });
});

/**
 * Public endpoint to fetch active, valid coupons for a specific product.
 * Returns only coupons currently within their valid date range so customers can claim discounts.
 */
const getCouponsByProduct = catchAsync(async (req: Request, res: Response) => {
  const { productId } = req.params;
  const result = await CouponService.getCouponsByProduct(productId);
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Product coupons retrieved successfully',
    data: result,
  });
});

/**
 * Public endpoint retrieving all currently active, non-expired coupons across the store.
 * Used for displaying site-wide discount badges and promotional banners.
 */
const getAllActiveCoupons = catchAsync(async (req: Request, res: Response) => {
  const result = await CouponService.getAllActiveCoupons();
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'Active coupons retrieved successfully',
    data: result,
  });
});

/**
 * Admin-only endpoint retrieving all coupons in the system.
 * Returns complete coupon history including active, expired, and inactive vouchers.
 */
const getAllCoupons = catchAsync(async (req: Request, res: Response) => {
  const result = await CouponService.getAllCoupons();
  
  sendResponse(res, {
    statusCode: 200,
    success: true,
    message: 'All coupons retrieved successfully',
    data: result,
  });
});

export const CouponController = {
  createCoupon,
  getAllCoupons,
  getCouponsBySeller,
  getCouponsByProduct,
  getAllActiveCoupons,
  applyCoupon,
  updateCoupon,
  deleteCoupon,
};
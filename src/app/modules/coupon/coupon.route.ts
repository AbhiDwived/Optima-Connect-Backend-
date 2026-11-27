import express from 'express';
import { CouponController } from './coupon.controller';
import { auth } from '../../middlewares/auth';
import { seedTestCoupons } from './coupon.seed';
import validateRequest from '../../middlewares/validateRequest';
import { CouponValidation } from './coupon.validation';

const router = express.Router();

/**
 * POST /
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Creates a new promotional coupon. Sellers can only create coupons scoped to their own products.
 */
router.post(
  '/',
  auth('seller', 'admin'),
  validateRequest(CouponValidation.createCouponValidationSchema),
  CouponController.createCoupon,
);

/**
 * GET /
 * Allowed roles: Admin only ('admin').
 * Action: Retrieves all coupons across the entire platform.
 */
router.get('/', auth('admin'), CouponController.getAllCoupons);

/**
 * GET /all
 * Allowed roles: Admin only ('admin').
 * Action: Alias endpoint to fetch all coupons for admin reporting.
 */
router.get('/all', auth('admin'), CouponController.getAllCoupons);

/**
 * GET /seller/:sellerId
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Retrieves all discount coupons created by or assigned to a specific seller ID.
 */
router.get('/seller/:sellerId', auth('seller', 'admin'), CouponController.getCouponsBySeller);

/**
 * GET /product/:productId
 * Allowed roles: Public (anyone).
 * Action: Retrieves currently active and valid discount coupons applicable to a specific product.
 */
router.get('/product/:productId', CouponController.getCouponsByProduct);

/**
 * GET /active
 * Allowed roles: Public (anyone).
 * Action: Retrieves all active, non-expired coupons available for storefront banner promotions.
 */
router.get('/active', CouponController.getAllActiveCoupons);

/**
 * POST /apply
 * Allowed roles: Public / customer during checkout.
 * Action: Validates entered coupon code, checks date validity, usage caps, and returns discount terms.
 */
router.post(
  '/apply',
  validateRequest(CouponValidation.applyCouponValidationSchema),
  CouponController.applyCoupon,
);

/**
 * PUT /:id
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Updates coupon properties. Sellers can only edit coupons for their own products.
 */
router.put(
  '/:id',
  auth('seller', 'admin'),
  validateRequest(CouponValidation.updateCouponValidationSchema),
  CouponController.updateCoupon,
);

/**
 * DELETE /:id
 * Allowed roles: Seller or Admin ('seller', 'admin').
 * Action: Deletes a coupon. Sellers can only delete their own product coupons.
 */
router.delete('/:id', auth('seller', 'admin'), CouponController.deleteCoupon);

/**
 * POST /seed-test
 * Allowed roles: Admin only in non-production environments.
 * Action: Seeds sample promotional coupons for QA and integration testing.
 */
router.post('/seed-test', auth('admin'), async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ success: false, message: 'Not available in production' });
  }
  try {
    await seedTestCoupons();
    res.json({ success: true, message: 'Test coupons seeded successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Error seeding coupons', error });
  }
});

export const CouponRoutes = router;
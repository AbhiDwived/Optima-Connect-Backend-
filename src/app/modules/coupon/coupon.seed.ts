import Coupon from './coupon.model';
import Product from '../product/product.model';

/**
 * Development & QA Seeding Utility:
 * Populates sample test coupons (SAVE10, FLAT50, WELCOME20) mapped to existing products
 * to facilitate manual and automated cart checkout testing.
 */
export const seedTestCoupons = async () => {
  const products = await Product.find().limit(5);

  if (products.length === 0) {
    return;
  }

  const testCoupons = [
    {
      code: 'SAVE10',
      discountType: 'percentage',
      discountValue: 10,
      productId: products[0]._id,
      sellerId: products[0].sellerId || products[0]._id,
      isActive: true,
      usageLimit: 100,
      usedCount: 0,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    },
    {
      code: 'FLAT50',
      discountType: 'fixed',
      discountValue: 50,
      productId: products[1]?._id || products[0]._id,
      sellerId: products[1]?.sellerId || products[0]._id,
      isActive: true,
      usageLimit: 50,
      usedCount: 0,
      expiresAt: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
    },
    {
      code: 'WELCOME20',
      discountType: 'percentage',
      discountValue: 20,
      productId: products[2]?._id || products[0]._id,
      sellerId: products[2]?.sellerId || products[0]._id,
      isActive: true,
      usageLimit: 200,
      usedCount: 0,
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000)
    }
  ];

  for (const couponData of testCoupons) {
    const existingCoupon = await Coupon.findOne({ code: couponData.code });
    if (!existingCoupon) {
      await Coupon.create(couponData);
    }
  }

  await seedDiwaliCoupon();
};

/**
 * Seeds the Diwali Welcome Offer coupon (DIWALI300).
 * ₹300 OFF, min order total ₹4,999, max 3 usages per user.
 */
export const seedDiwaliCoupon = async () => {
  const existing = await Coupon.findOne({ code: 'DIWALI300' });
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000); // 30 days
  if (!existing) {
    await Coupon.create({
      code: 'DIWALI300',
      discountType: 'fixed',
      discountValue: 300,
      minOrderAmount: 4999,
      perUserLimit: 3,
      isNewUserOnly: true,
      isActive: true,
      usageLimit: 10000,
      usedCount: 0,
      startsAt: new Date(),
      expiresAt,
    });
  } else {
    existing.minOrderAmount = 4999;
    existing.perUserLimit = 3;
    existing.discountValue = 300;
    existing.discountType = 'fixed';
    existing.isActive = true;
    if (!existing.expiresAt || new Date(existing.expiresAt) < new Date()) {
      existing.expiresAt = expiresAt;
    }
    await existing.save();
  }
};

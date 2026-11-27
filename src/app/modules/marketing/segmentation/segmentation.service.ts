import httpStatus from 'http-status';
import AppError from '../../../errors/AppError';
import { CustomerSegmentTag } from './segmentation.model';
import { ICustomerSegmentTag, TBusinessTypeSegment } from './segmentation.interface';
import Checkout from '../../checkout/checkout.model';

/**
 * Valid B2B business classification segments.
 */
const BUSINESS_TYPES: TBusinessTypeSegment[] = [
  'retail',
  'dealer',
  'distributor',
  'wholesaler',
  'manufacturer',
  'exporter',
  'governmentBuyer',
];

/**
 * Manually assigns a single primary B2B business classification to a customer.
 * Replaces any existing business classification for that customer to maintain
 * a singular business-type profile per account.
 * 
 * @param userId Target customer ID
 * @param segment Business classification segment
 * @param assignedBy Admin user ID performing the assignment
 * @returns The newly created tag record
 */
const setBusinessTypeTag = async (
  userId: string,
  segment: TBusinessTypeSegment,
  assignedBy?: string
): Promise<ICustomerSegmentTag> => {
  if (!BUSINESS_TYPES.includes(segment)) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Not a valid business-type segment');
  }
  await CustomerSegmentTag.deleteMany({ userId, segment: { $in: BUSINESS_TYPES } });
  return await CustomerSegmentTag.create({ userId, segment, isComputed: false, assignedBy });
};

/**
 * Re-evaluates entire order history to dynamically tag customers with behavioral segments.
 * 
 * Rules:
 * - Repeat Customer: Placed 2 or more completed orders.
 * - Inactive Customer: More than 'inactiveDays' (default 90) have elapsed since their most recent order.
 * - VIP Customer: Cumulative lifetime gross order volume meets or exceeds 'vipThreshold' (default 50,000 INR).
 * 
 * @param vipThreshold Minimum lifetime spend to qualify for VIP status
 * @param inactiveDays Days of inactivity required to be tagged inactive
 * @returns Object with counts of tagged repeat, inactive, and VIP buyers
 */
const recomputeBehavioralSegments = async (
  vipThreshold = 50000,
  inactiveDays = 90
): Promise<{ repeat: number; inactive: number; vip: number }> => {
  const orders = await Checkout.find({ status: { $ne: 'Canceled' } }).select('userId grandTotal orderDate');

  const byUser = new Map<string, { count: number; total: number; lastOrderDate: Date }>();
  orders.forEach((o) => {
    if (!o.userId) return;
    const key = o.userId.toString();
    const existing = byUser.get(key);
    const total = (existing?.total ?? 0) + (o.grandTotal ?? 0);
    const count = (existing?.count ?? 0) + 1;
    const lastOrderDate =
      existing?.lastOrderDate && existing.lastOrderDate > o.orderDate ? existing.lastOrderDate : o.orderDate;
    byUser.set(key, { count, total, lastOrderDate });
  });

  await CustomerSegmentTag.deleteMany({ isComputed: true });

  const now = new Date();
  let repeat = 0;
  let inactive = 0;
  let vip = 0;
  const computedAt = new Date();

  for (const [userId, stats] of byUser.entries()) {
    const daysSinceLastOrder = (now.getTime() - new Date(stats.lastOrderDate).getTime()) / (1000 * 60 * 60 * 24);

    if (stats.count >= 2) {
      await CustomerSegmentTag.create({ userId, segment: 'repeatCustomer', isComputed: true, computedAt });
      repeat += 1;
    }
    if (daysSinceLastOrder > inactiveDays) {
      await CustomerSegmentTag.create({ userId, segment: 'inactiveCustomer', isComputed: true, computedAt });
      inactive += 1;
    }
    if (stats.total >= vipThreshold) {
      await CustomerSegmentTag.create({ userId, segment: 'vipCustomer', isComputed: true, computedAt });
      vip += 1;
    }
  }

  return { repeat, inactive, vip };
};

/**
 * Queries segment tags with optional segment category filtering and user population.
 * 
 * @param filters Optional filtering parameters (segment)
 * @returns Array of segment tags with populated user name and email
 */
const getTags = async (filters: { segment?: string }): Promise<ICustomerSegmentTag[]> => {
  const query: Record<string, unknown> = {};
  if (filters.segment) query.segment = filters.segment;
  return await CustomerSegmentTag.find(query).sort({ createdAt: -1 }).populate('userId', 'name email');
};

/**
 * Computes distribution summary of all assigned customer segments.
 * 
 * @returns Object with count of distinct tagged customers and breakdown per segment tag
 */
const getSummary = async () => {
  const tags = await CustomerSegmentTag.find();
  const bySegment: Record<string, number> = {};
  tags.forEach((t) => {
    bySegment[t.segment] = (bySegment[t.segment] ?? 0) + 1;
  });
  return { totalTagged: new Set(tags.map((t) => t.userId.toString())).size, bySegment };
};

export const SegmentationService = {
  setBusinessTypeTag,
  recomputeBehavioralSegments,
  getTags,
  getSummary,
};


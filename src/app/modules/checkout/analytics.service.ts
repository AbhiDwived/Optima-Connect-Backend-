import Checkout from "./checkout.model";

/** One product row from the seller-analytics aggregation pipeline output. */
interface AnalyticsProductRow {
  productId: unknown;
  name?: string;
  quantity: number;
  revenue: number;
  price?: number;
  image?: string;
  orderDate?: Date;
}

/**
 * Filter parameters for retrieving seller performance analytics.
 * Supports flexible timeframes from single day to annual horizons.
 */
interface AnalyticsQuery {
  sellerEmail: string;
  period: 'today' | 'week' | 'month' | 'quarter' | 'half-year' | 'year';
  quarter?: number;
  year?: number;
}

/**
 * Calculates sales performance analytics for a specific seller across a selected time period.
 * 
 * How this works:
 * 1. Computes the start and end calendar dates for the requested period (today, this week, quarter, year, etc.).
 * 2. Runs a MongoDB aggregation pipeline on the Checkout collection:
 *    - Matches orders within the date range that include items from this seller (`items.sellerEmail`).
 *    - Unwinds line items and isolates only the items sold by this seller.
 *    - Computes total revenue, unique order count, total units sold, and average order value (AOV).
 * 3. Consolidates product sales into a ranked list sorted by highest revenue.
 */
const getSellerAnalytics = async ({ sellerEmail, period, quarter, year }: AnalyticsQuery) => {
  const currentDate = new Date();
  let startDate: Date;
  let endDate = new Date();

  switch (period) {
    case 'today':
      startDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), currentDate.getDate());
      break;
    case 'week': {
      const weekStart = new Date(currentDate);
      weekStart.setDate(currentDate.getDate() - currentDate.getDay());
      startDate = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate());
      break;
    }
    case 'month':
      startDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
      break;
    case 'quarter': {
      const currentYear = year || currentDate.getFullYear();
      const quarterNum = quarter || Math.ceil((currentDate.getMonth() + 1) / 3);
      startDate = new Date(currentYear, (quarterNum - 1) * 3, 1);
      endDate = new Date(currentYear, quarterNum * 3, 0);
      break;
    }
    case 'half-year': {
      const halfYear = currentDate.getMonth() < 6 ? 1 : 2;
      startDate = new Date(currentDate.getFullYear(), (halfYear - 1) * 6, 1);
      endDate = new Date(currentDate.getFullYear(), halfYear * 6, 0);
      break;
    }
    case 'year':
      startDate = new Date(currentDate.getFullYear(), 0, 1);
      endDate = new Date(currentDate.getFullYear(), 11, 31);
      break;
    default:
      startDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
  }

  const pipeline = [
    {
      $match: {
        createdAt: { $gte: startDate, $lte: endDate },
        "items.sellerEmail": sellerEmail
      }
    },
    {
      $unwind: "$items"
    },
    {
      $match: {
        "items.sellerEmail": sellerEmail
      }
    },
    {
      $group: {
        _id: null,
        totalRevenue: { $sum: { $multiply: ["$items.price", "$items.quantity"] } },
        totalOrders: { $addToSet: "$_id" },
        totalProductsSold: { $sum: "$items.quantity" },
        products: {
          $push: {
            productId: "$items.productId",
            name: "$items.name",
            quantity: "$items.quantity",
            revenue: { $multiply: ["$items.price", "$items.quantity"] },
            price: "$items.price",
            image: { $arrayElemAt: ["$items.productImage", 0] },
            orderDate: "$createdAt",
            status: "$status"
          }
        }
      }
    },
    {
      $project: {
        _id: 0,
        totalRevenue: 1,
        totalOrders: { $size: "$totalOrders" },
        totalProductsSold: 1,
        averageOrderValue: {
          $cond: {
            if: { $gt: [{ $size: "$totalOrders" }, 0] },
            then: { $divide: ["$totalRevenue", { $size: "$totalOrders" }] },
            else: 0
          }
        },
        products: 1
      }
    }
  ];

  const result = await Checkout.aggregate(pipeline);

  if (!result.length) {
    return {
      totalRevenue: 0,
      totalOrders: 0,
      totalProductsSold: 0,
      averageOrderValue: 0,
      products: []
    };
  }

  const analytics = result[0];

  const productMap = new Map();
  analytics.products.forEach((product: AnalyticsProductRow) => {
    const key = product.productId;
    if (productMap.has(key)) {
      const existing = productMap.get(key);
      existing.quantity += product.quantity;
      existing.revenue += product.revenue;
      existing.orders += 1;
    } else {
      productMap.set(key, {
        productId: product.productId,
        name: product.name,
        quantity: product.quantity,
        revenue: product.revenue,
        price: product.price,
        image: product.image,
        orders: 1,
        lastSaleDate: product.orderDate
      });
    }
  });

  const productDetails = Array.from(productMap.values())
    .sort((a, b) => b.revenue - a.revenue);

  return {
    ...analytics,
    products: productDetails
  };
};

export const AnalyticsService = {
  getSellerAnalytics
};
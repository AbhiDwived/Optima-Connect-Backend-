import { Types } from 'mongoose';
import Fulfillment from './fulfillment.model';
import { TFulfillment } from './fulfillment.interface';
import Shipment from './shipment.model';
import Checkout, { TCheckout } from '../checkout/checkout.model';
import { Seller } from '../seller/seller.model';
import Product from '../product/product.model';
import { cancelShipment, cancelShipmentByAwbs } from '../shiprocket/shiprocket.service';
import logger from '../../utils/logger';

/** Fallback weight in kilograms assumed for any product line item that lacks explicit weight data */
const ASSUMED_KG_PER_UNIT = 0.5;

/**
 * Resolves a standardized warehouse location identifier for a seller.
 * Tags the dispatch location to the merchant profile.
 */
export const resolveWarehouseId = (sellerId: Types.ObjectId | string): string => {
  return `default:${sellerId.toString()}`;
};

/**
 * Filters and extracts order line items belonging strictly to a specific seller email.
 */
const buildFulfillmentItems = (items: TCheckout['items'], sellerEmail: string) =>
  items
    .filter((item) => item.sellerEmail === sellerEmail)
    .map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      price: item.price,
      name: item.name,
    }));

/**
 * Computes the total gross package weight for a fulfillment.
 * Queries the product catalog for catalog weights, falling back to ASSUMED_KG_PER_UNIT if unconfigured.
 */
const computeWeight = async (items: ReturnType<typeof buildFulfillmentItems>): Promise<number> => {
  const productIds = items.map((item) => item.productId);
  const products = await Product.find({ _id: { $in: productIds } }).select('weight').lean();
  const weightById = new Map(products.map((p) => [p._id.toString(), p.weight]));

  const total = items.reduce((sum, item) => {
    const productWeight = weightById.get(item.productId.toString());
    const unitWeight = productWeight && productWeight > 0 ? productWeight : ASSUMED_KG_PER_UNIT;
    return sum + item.quantity * unitWeight;
  }, 0);

  return total || ASSUMED_KG_PER_UNIT;
};

/**
 * Splits a placed checkout order into separate Fulfillment records.
 * Identifies all unique seller emails involved in the order and initializes
 * a distinct fulfillment packaging unit for each merchant.
 */
export const splitOrderIntoFulfillments = async (order: TCheckout): Promise<void> => {
  const sellerEmails = Array.from(new Set(order.items.map((item) => item.sellerEmail).filter(Boolean)));

  for (const sellerEmail of sellerEmails) {
    try {
      await getOrCreateFulfillment(order, sellerEmail);
    } catch (error) {
      logger.error(`⚠️ Failed to create Fulfillment for order ${order._id}, seller ${sellerEmail}:`, error);
    }
  }
};

/**
 * Core idempotent fulfillment finder or creator.
 * Looks up an existing fulfillment for the order/seller/warehouse combination.
 * If none exists, computes weight and creates the record in PENDING_CREATION state.
 * Gracefully absorbs MongoDB E11000 duplicate key errors if concurrent calls race.
 */
const getOrCreateFulfillment = async (order: TCheckout, sellerEmail: string): Promise<TFulfillment> => {
  const seller = await Seller.findOne({ userEmail: sellerEmail });
  if (!seller) {
    throw new Error(`No Seller found for email ${sellerEmail} (order ${order._id})`);
  }

  const warehouseId = resolveWarehouseId(seller._id as Types.ObjectId);

  const existing = await Fulfillment.findOne({
    orderId: order._id,
    sellerId: seller._id,
    warehouseId,
  });
  if (existing) {
    return existing;
  }

  const items = buildFulfillmentItems(order.items, sellerEmail);
  if (items.length === 0) {
    throw new Error(`Order ${order._id} has no items for seller ${sellerEmail}`);
  }

  try {
    return await Fulfillment.create({
      orderId: order._id,
      sellerId: seller._id,
      sellerEmail,
      warehouseId,
      items,
      weight: await computeWeight(items),
      status: 'PENDING_CREATION',
    });
  } catch (error: unknown) {

    if ((error as { code?: number } | undefined)?.code === 11000) {
      const winner = await Fulfillment.findOne({ orderId: order._id, sellerId: seller._id, warehouseId });
      if (winner) return winner;
    }
    throw error;
  }
};

/**
 * Resolves an order document from various identifier formats:
 * - 24-character hexadecimal MongoDB ObjectId
 * - Trailing 4-to-24 character short ID suffix
 * - Human-readable order number with or without leading hash (#)
 * - Gateway order ID or transaction ID
 */
const findOrderByIdOrShortId = async (orderId: string) => {
  if (!orderId) return null;
  const cleanId = String(orderId).trim().replace(/^#/, '');
  if (!cleanId) return null;
  if (cleanId.match(/^[0-9a-fA-F]{24}$/)) {
    const doc = await Checkout.findById(cleanId);
    if (doc) return doc;
  }
  if (/^[0-9a-fA-F]{4,24}$/.test(cleanId)) {
    const matches = await Checkout.find({
      $expr: {
        $regexMatch: {
          input: { $toString: '$_id' },
          regex: `${cleanId}$`,
          options: 'i',
        },
      },
    }).sort({ createdAt: -1 });
    if (matches.length > 0) return matches[0];
  }
  return await Checkout.findOne({
    $or: [
      { id: cleanId },
      { id: `#${cleanId}` },
      { gatewayOrderId: cleanId },
      { transactionId: cleanId },
    ],
  });
};

/**
 * Finds or creates the fulfillment record for a specific seller on an order.
 * Looks up the order using resilient identifier matching and gets or creates the fulfillment unit.
 */
export const findOrCreateFulfillmentForSeller = async (
  orderId: string,
  sellerEmail: string
): Promise<TFulfillment> => {
  const order = await findOrderByIdOrShortId(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }
  return getOrCreateFulfillment(order, sellerEmail);
};

/** Transient creation states where a courier has not yet been booked or finalized */
const UNRESOLVED_FULFILLMENT_STATUSES = ['PENDING_CREATION', 'CREATING', 'CREATE_UNKNOWN'];

/**
 * Checks whether all seller fulfillments on an order have been successfully resolved.
 * Returns true if every vendor packaging unit has transitioned out of transient creation states.
 */
export const areAllFulfillmentsResolved = async (orderId: string): Promise<boolean> => {
  const order = await findOrderByIdOrShortId(orderId);
  if (!order) return false;

  const sellerEmails = Array.from(new Set(order.items.map((item) => item.sellerEmail).filter(Boolean)));

  for (const sellerEmail of sellerEmails) {
    const fulfillment = await getOrCreateFulfillment(order, sellerEmail);
    if (UNRESOLVED_FULFILLMENT_STATUSES.includes(fulfillment.status)) {
      return false;
    }
  }

  return true;
};

/** Terminal or in-flight delivery statuses that cannot be cancelled */
export const UNCANCELLABLE_FULFILLMENT_STATUSES = ['DELIVERED', 'PARTIALLY_FULFILLED', 'PARTIALLY_DELIVERED', 'RTO_IN_PROGRESS'];

/** Result object returned when cancelling a fulfillment unit */
export interface FulfillmentCancellationResult {
  fulfillmentId: string;
  sellerEmail: string;
  outcome: 'cancelled' | 'already_cancelled' | 'not_cancellable' | 'cancel_failed';
  reason?: string;
}

/**
 * Cancels all vendor fulfillments associated with an order.
 * Coordinates individual fulfillment cancellation and remote carrier voiding across all merchants.
 */
export const cancelFulfillmentsForOrder = async (
  orderId: string
): Promise<{ fullyCancelled: boolean; results: FulfillmentCancellationResult[] }> => {
  const order = await findOrderByIdOrShortId(orderId);
  if (!order) {
    throw new Error(`Order ${orderId} not found`);
  }

  const sellerEmails = Array.from(new Set(order.items.map((item) => item.sellerEmail).filter(Boolean)));
  const results: FulfillmentCancellationResult[] = [];

  for (const sellerEmail of sellerEmails) {
    const fulfillment = await getOrCreateFulfillment(order, sellerEmail);
    results.push(await cancelSingleFulfillment(fulfillment, sellerEmail));
  }

  const fullyCancelled = results.every((r) => r.outcome === 'cancelled' || r.outcome === 'already_cancelled');
  return { fullyCancelled, results };
};

/** Maximum retry attempts for resolving concurrency conflicts during cancellation */
const MAX_CANCEL_RACE_RETRIES = 3;

/**
 * Cancels a single vendor fulfillment record.
 * If a remote carrier shipment exists, requests cancellation from Shiprocket by AWB or shipment ID.
 * Employs optimistic concurrency checks and retry recursion to handle mid-flight state transitions.
 */
const cancelSingleFulfillment = async (
  fulfillment: TFulfillment,
  sellerEmail: string,
  attempt = 0
): Promise<FulfillmentCancellationResult> => {
  const fulfillmentId = String(fulfillment._id);

  if (fulfillment.status === 'CANCELLED') {
    return { fulfillmentId, sellerEmail, outcome: 'already_cancelled' };
  }

  if (UNCANCELLABLE_FULFILLMENT_STATUSES.includes(fulfillment.status)) {
    return {
      fulfillmentId,
      sellerEmail,
      outcome: 'not_cancellable',
      reason: `Fulfillment is already ${fulfillment.status}`,
    };
  }

  const retryAgainstFreshState = async (): Promise<FulfillmentCancellationResult> => {
    if (attempt >= MAX_CANCEL_RACE_RETRIES) {
      return {
        fulfillmentId,
        sellerEmail,
        outcome: 'cancel_failed',
        reason: 'Fulfillment status kept changing concurrently - retry the cancellation',
      };
    }
    const fresh = await Fulfillment.findById(fulfillment._id);
    if (!fresh) {
      return { fulfillmentId, sellerEmail, outcome: 'cancel_failed', reason: 'Fulfillment no longer exists' };
    }
    return cancelSingleFulfillment(fresh, sellerEmail, attempt + 1);
  };

  const shipment = await Shipment.findOne({ fulfillmentId: fulfillment._id });

  if (!shipment) {

    const updated = await Fulfillment.findOneAndUpdate(
      { _id: fulfillment._id, status: fulfillment.status },
      { status: 'CANCELLED', cancelledAt: new Date() },
      { new: true }
    );
    if (!updated) {
      return retryAgainstFreshState();
    }
    return {
      fulfillmentId,
      sellerEmail,
      outcome: 'cancelled',
      ...(fulfillment.status === 'CREATE_UNKNOWN'
        ? { reason: 'Was CREATE_UNKNOWN - verify with Shiprocket directly that no order was actually created' }
        : {}),
    };
  }

  try {
    if (shipment.awb) {
      await cancelShipmentByAwbs([shipment.awb]);
    } else if (shipment.providerShipmentId) {
      await cancelShipment(shipment.providerShipmentId);
    } else {
      throw new Error('No AWB or Shiprocket shipment id on record to cancel');
    }

    const updated = await Fulfillment.findOneAndUpdate(
      { _id: fulfillment._id, status: { $nin: [...UNCANCELLABLE_FULFILLMENT_STATUSES, 'CANCELLED'] } },
      { status: 'CANCELLED', cancelledAt: new Date() },
      { new: true }
    );
    if (!updated) {
      return retryAgainstFreshState();
    }
    shipment.status = 'CANCELLED';
    shipment.cancelledAt = new Date();
    await shipment.save();
    return { fulfillmentId, sellerEmail, outcome: 'cancelled' };
  } catch (error: unknown) {
    const errorMessage = (error as Error | undefined)?.message;
    logger.error(`⚠️ Failed to cancel Shiprocket shipment for fulfillment ${fulfillmentId}:`, errorMessage || error);
    return {
      fulfillmentId,
      sellerEmail,
      outcome: 'cancel_failed',
      reason: errorMessage || 'Shiprocket cancellation call failed',
    };
  }
};

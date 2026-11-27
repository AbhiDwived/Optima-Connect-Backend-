import { TShipmentStatus } from './shipment.interface';
import { TFulfillmentStatus } from './fulfillment.interface';
import Fulfillment from './fulfillment.model';
import Shipment from './shipment.model';
import Checkout from '../checkout/checkout.model';

/**
 * Normalizes carrier partner status strings into standard system TShipmentStatus enums.
 * Evaluates keywords case-insensitively to map various carrier partner status descriptions.
 */
export const mapShiprocketStatusToShipmentStatus = (rawStatus?: string): TShipmentStatus | undefined => {
  if (!rawStatus) return undefined;
  const s = rawStatus.toLowerCase();

  if (s.includes('rto') && s.includes('delivered')) return 'RTO_DELIVERED';
  if (s.includes('rto')) return 'RTO_IN_TRANSIT';
  if (s.includes('cancel')) return 'CANCELLED';
  if (s.includes('undelivered') || s.includes('ndr') || s.includes('failed delivery')) return 'UNDELIVERED';
  if (s.includes('delivered')) return 'DELIVERED';
  if (s.includes('out for delivery')) return 'OUT_FOR_DELIVERY';
  if (s.includes('in transit') || s.includes('in-transit')) return 'IN_TRANSIT';
  if (s.includes('pickup scheduled') || s.includes('pickup generated') || s.includes('pickup booked')) {
    return 'PICKUP_SCHEDULED';
  }
  if (s.includes('picked')) return 'PICKED_UP';
  if (s.includes('awb assigned') || s.includes('awb generated') || s.includes('shipped')) return 'AWB_ASSIGNED';

  return undefined;
};

/** Terminal statuses where no further forward delivery progression is expected */
const TERMINAL_FULFILLMENT_STATUSES: TFulfillmentStatus[] = ['DELIVERED', 'PARTIALLY_FULFILLED', 'CANCELLED'];

/**
 * Aggregates multiple shipment statuses for a fulfillment into a single overall fulfillment status.
 * - All shipments delivered -> DELIVERED
 * - All shipments cancelled -> CANCELLED
 * - Any shipment in RTO -> RTO_IN_PROGRESS
 * - Mix of delivered and cancelled -> PARTIALLY_FULFILLED
 * - Some delivered, others in transit -> PARTIALLY_DELIVERED
 * - Otherwise in active transit -> IN_PROGRESS
 */
export const aggregateFulfillmentStatus = (shipmentStatuses: TShipmentStatus[]): TFulfillmentStatus => {
  if (shipmentStatuses.length === 0) return 'IN_PROGRESS';

  const isDelivered = (s: TShipmentStatus) => s === 'DELIVERED';
  const isCancelled = (s: TShipmentStatus) => s === 'CANCELLED';
  const isRto = (s: TShipmentStatus) => s === 'RTO_IN_TRANSIT' || s === 'RTO_DELIVERED';

  if (shipmentStatuses.every(isDelivered)) return 'DELIVERED';
  if (shipmentStatuses.every(isCancelled)) return 'CANCELLED';
  if (shipmentStatuses.some(isRto)) return 'RTO_IN_PROGRESS';
  if (shipmentStatuses.every((s) => isDelivered(s) || isCancelled(s))) return 'PARTIALLY_FULFILLED';
  if (shipmentStatuses.some(isDelivered)) return 'PARTIALLY_DELIVERED';
  return 'IN_PROGRESS';
};

/**
 * Aggregates vendor fulfillment statuses across the entire order to compute the global customer status:
 * - All fulfillments delivered -> 'Delivered'
 * - All fulfillments cancelled -> 'Canceled'
 * - All finished with at least one delivered/partially fulfilled -> 'Partially Fulfilled'
 * - Some fulfillments delivered or in progress -> 'Partially Delivered'
 */
export const aggregateOrderStatus = (
  fulfillmentStatuses: TFulfillmentStatus[]
): 'Delivered' | 'Canceled' | 'Partially Fulfilled' | 'Partially Delivered' | null => {
  if (fulfillmentStatuses.length === 0) return null;

  const isDelivered = (s: TFulfillmentStatus) => s === 'DELIVERED';
  const isCancelled = (s: TFulfillmentStatus) => s === 'CANCELLED';
  const isPartiallyFulfilled = (s: TFulfillmentStatus) => s === 'PARTIALLY_FULFILLED';
  const isPartiallyDelivered = (s: TFulfillmentStatus) => s === 'PARTIALLY_DELIVERED';
  const isTerminal = (s: TFulfillmentStatus) => TERMINAL_FULFILLMENT_STATUSES.includes(s);

  if (fulfillmentStatuses.every(isDelivered)) return 'Delivered';
  if (fulfillmentStatuses.every(isCancelled)) return 'Canceled';
  if (fulfillmentStatuses.every(isTerminal) && fulfillmentStatuses.some((s) => isDelivered(s) || isPartiallyFulfilled(s))) {
    return 'Partially Fulfilled';
  }
  if (fulfillmentStatuses.some((s) => isDelivered(s) || isPartiallyFulfilled(s) || isPartiallyDelivered(s))) {
    return 'Partially Delivered';
  }
  return null;
};

/** Non-terminal fulfillment statuses eligible for status recalculation */
const NON_TERMINAL_FULFILLMENT_STATUSES: TFulfillmentStatus[] = ['IN_PROGRESS', 'PARTIALLY_DELIVERED', 'RTO_IN_PROGRESS'];

/**
 * Recomputes and cascades status changes across the entire logistics hierarchy:
 * 1. Checks if shipment's parent fulfillment is in a non-terminal state.
 * 2. Aggregates all shipments under this fulfillment to determine new fulfillment status.
 * 3. Aggregates all vendor fulfillments under the order to determine new global order status.
 * 4. Updates order document in database if customer-facing order status changed.
 */
export const recomputeStatusForShipment = async (shipment: { fulfillmentId: unknown }): Promise<void> => {
  const fulfillment = await Fulfillment.findById(shipment.fulfillmentId);
  if (!fulfillment) return;
  if (!NON_TERMINAL_FULFILLMENT_STATUSES.includes(fulfillment.status)) return;

  const shipments = await Shipment.find({ fulfillmentId: fulfillment._id });
  const newFulfillmentStatus = aggregateFulfillmentStatus(shipments.map((s) => s.status));

  if (newFulfillmentStatus !== fulfillment.status) {
    await Fulfillment.findByIdAndUpdate(fulfillment._id, { status: newFulfillmentStatus });
  }

  const orderFulfillments = await Fulfillment.find({ orderId: fulfillment.orderId });
  const fulfillmentStatusesForOrder = orderFulfillments.map((f) =>
    String(f._id) === String(fulfillment._id) ? newFulfillmentStatus : f.status
  );
  const newOrderStatus = aggregateOrderStatus(fulfillmentStatusesForOrder);

  if (!newOrderStatus) return;

  const order = await Checkout.findById(fulfillment.orderId).select('status').lean();
  if (order && order.status !== newOrderStatus) {
    const { CheckoutService } = await import('../checkout/checkout.service');
    await CheckoutService.updateOrderStatusInDb(String(fulfillment.orderId), newOrderStatus);
  }
};

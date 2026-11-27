import { Courier } from "./courier.model";
import { ICourierRequest } from "./courier.interface";
import { createShiprocketOrder, ensureShipmentFulfillment, checkCourierServiceability, cancelShipment, cancelShipmentByAwbs } from '../shiprocket/shiprocket.service';
import { ShiprocketRequestError } from '../shiprocket/shiprocket.auth.service';
import { getOrCreatePickupLocation } from '../shiprocket/pickupLocation.service';
import { findOrCreateFulfillmentForSeller, areAllFulfillmentsResolved } from '../fulfillment/fulfillment.service';
import { recordIntegrationAlert } from '../fulfillment/integrationAlert.service';
import Fulfillment from '../fulfillment/fulfillment.model';
import Shipment from '../fulfillment/shipment.model';
import Checkout from '../checkout/checkout.model';
import { Seller } from '../seller/seller.model';
import logger from '../../utils/logger';

/**
 * 3-minute timeout window for the CREATING distributed lock.
 * If a server process terminates or crashes while communicating with Shiprocket,
 * another attempt can safely reclaim the fulfillment lock after this interval.
 */
const CREATING_LOCK_TIMEOUT_MS = 3 * 60 * 1000;

/**
 * Parses a 6-digit Indian postal code from a freeform delivery address string.
 * Used as a fallback when the structured postal code field is blank.
 */
const extractPincode = (address?: string): string | null => {
  if (!address) return null;
  const match = address.match(/\b\d{6}\b/);
  return match ? match[0] : null;
};

/**
 * High-reliability courier booking orchestrator for Shiprocket.
 * - Prevents duplicate shipping for already-delivered orders.
 * - Cancels prior pending remote shipments before creating a fresh replacement.
 * - Locks fulfillment state to 'CREATING' to avoid concurrent double-booking.
 * - Prorates multi-vendor prices, shipping costs, discounts, and taxes for the parcel.
 * - Contacts Shiprocket to create order, assign AWB, and schedule pickup.
 * - Handles ambiguous API timeouts safely via 'CREATE_UNKNOWN' and team alerts.
 * - Detects mid-flight customer cancellations and voids remote shipments immediately.
 * - Updates global order status to 'Shipped' once all vendor shipments are complete.
 */
export const createCourierRequest = async (data: ICourierRequest, sellerEmail: string) => {
  logger.info('📦 Creating courier request for order:', data.orderId, 'seller:', sellerEmail);

  const fulfillment = await findOrCreateFulfillmentForSeller(data.orderId, sellerEmail);

  const existingShipments = await Shipment.find({
    fulfillmentId: fulfillment._id,
    status: { $ne: 'CANCELLED' },
  });

  const isDelivered = existingShipments.some((s) => s.status === 'DELIVERED');
  if (isDelivered) {
    throw new Error(`Order ${data.orderId} (seller ${sellerEmail}) is already marked as Delivered`);
  }

  for (const oldShipment of existingShipments) {
    try {
      if (oldShipment.awb) {
        await cancelShipmentByAwbs([oldShipment.awb]);
      } else if (oldShipment.providerShipmentId) {
        await cancelShipment(oldShipment.providerShipmentId);
      }
    } catch (cancelErr) {
      logger.warn(
        `⚠️ Could not cancel old remote shipment ${oldShipment.providerShipmentId || oldShipment.awb} before reshipping:`,
        cancelErr
      );
    }
    oldShipment.status = 'CANCELLED';
    oldShipment.cancelledAt = new Date();
    await oldShipment.save();
  }

  if (fulfillment.status === 'CREATE_UNKNOWN') {
    throw new Error(
      `Fulfillment for order ${data.orderId} (seller ${sellerEmail}) is in an unresolved state (CREATE_UNKNOWN) and needs reconciliation before retrying - contact support instead of resubmitting`
    );
  }

  await Courier.deleteMany({ orderId: data.orderId, 'seller.email': sellerEmail });

  const order = await Checkout.findById(data.orderId);
  if (!order) {
    throw new Error(`Order ${data.orderId} not found`);
  }

  const seller = await Seller.findById(fulfillment.sellerId);
  if (!seller) {
    throw new Error(`Seller ${sellerEmail} not found`);
  }

  const pickupLocationName = await getOrCreatePickupLocation(seller);

  const customerPincode =
    order.shippingDetails?.pincode || extractPincode(order.shippingDetails?.address);
  if (!customerPincode) {
    throw new Error(`Order ${data.orderId} has no resolvable customer pincode`);
  }

  const fulfillmentWeight = data.weight && data.weight > 0 ? data.weight : fulfillment.weight || 0.5;
  if (data.weight && data.weight > 0 && data.weight !== fulfillment.weight) {
    await Fulfillment.updateOne({ _id: fulfillment._id }, { weight: data.weight });
  }
  const sellerPincode = seller.brand?.address?.postalCode;
  if (!sellerPincode) {
    throw new Error(`Seller ${sellerEmail} has no pickup pincode configured`);
  }

  const serviceability = await checkCourierServiceability({
    pickup_postcode: sellerPincode,
    delivery_postcode: customerPincode,
    weight: fulfillmentWeight,
    cod: order.paymentMethod === 'cod',
  });
  const availableCouriers =
    serviceability?.data?.available_courier_companies || serviceability?.available_courier_companies || [];
  if (availableCouriers.length === 0) {
    throw new Error(
      `No courier is currently serviceable between pickup pincode ${sellerPincode} and delivery pincode ${customerPincode}`
    );
  }

  const staleCreatingCutoff = new Date(Date.now() - CREATING_LOCK_TIMEOUT_MS);
  const claimed = await Fulfillment.findOneAndUpdate(
    {
      _id: fulfillment._id,
      $or: [
        { status: 'PENDING_CREATION' },
        { status: 'CANCELLED' },
        { status: 'RESOLVED' },
        { status: 'IN_PROGRESS' },
        { status: 'CREATING', updatedAt: { $lt: staleCreatingCutoff } },
      ],
    },
    { status: 'CREATING' },
    { new: true }
  );
  if (!claimed) {
    throw new Error(`Fulfillment for order ${data.orderId} (seller ${sellerEmail}) is currently being processed`);
  }

  const fulfillmentIdStr = String(fulfillment._id);
  const existingShipmentsCount = await Shipment.countDocuments({ fulfillmentId: fulfillment._id });
  const idempotencyReference =
    existingShipmentsCount > 0
      ? `IG-${fulfillmentIdStr}-R${existingShipmentsCount + 1}`
      : `IG-${fulfillmentIdStr}`;

  const isSingleSellerOrder =
    (order.items || []).every((item) => item.sellerEmail === sellerEmail) ||
    new Set((order.items || []).map((i) => i.sellerEmail).filter(Boolean)).size <= 1;

  const totalOrderGrandTotal = Number(order.grandTotal ?? order.totalAmount ?? order.totalPrice ?? 0);
  const orderSubtotalSum =
    (order.items || []).reduce((sum, item) => sum + (item.price || 0) * (item.quantity || 1), 0) || 1;
  const sellerSubtotal = fulfillment.items.reduce(
    (sum, item) => sum + (item.price || 0) * (item.quantity || 1),
    0
  );

  const sellerRatio = isSingleSellerOrder ? 1 : sellerSubtotal / orderSubtotalSum;
  const sellerShipping = isSingleSellerOrder
    ? Number(order.shippingCost || order.deliveryCharges || 0)
    : Math.round(Number(order.shippingCost || order.deliveryCharges || 0) * sellerRatio * 100) / 100;
  const sellerDiscount = isSingleSellerOrder
    ? Number(order.discount || order.discountApplied || 0)
    : Math.round(Number(order.discount || order.discountApplied || 0) * sellerRatio * 100) / 100;
  const sellerTax = isSingleSellerOrder
    ? Number(order.taxAmount || order.igst || ((order.cgst || 0) + (order.sgst || 0)) || 0)
    : Math.round(Number(order.taxAmount || 0) * sellerRatio * 100) / 100;

  const fulfillmentTotalAmount = isSingleSellerOrder
    ? (totalOrderGrandTotal || Math.round((sellerSubtotal + sellerTax + sellerShipping - sellerDiscount) * 100) / 100)
    : Math.round((sellerSubtotal + sellerTax + sellerShipping - sellerDiscount) * 100) / 100;

  const shiprocketSubTotal = Math.max(
    0,
    Math.round((fulfillmentTotalAmount - sellerShipping + sellerDiscount) * 100) / 100
  );

  const shiprocketPayload = {
    order_id: idempotencyReference,
    order_date: new Date().toISOString().split('T')[0],
    pickup_location: pickupLocationName,
    billing_customer_name: order.shippingDetails.fullName,
    billing_last_name: '',
    billing_address: order.shippingDetails.address,
    billing_city: order.shippingDetails.city,
    billing_pincode: customerPincode,
    billing_state: order.shippingDetails.state || order.shippingDetails.district || 'Unknown',
    billing_country: order.shippingDetails.country || 'India',
    billing_email: order.shippingDetails.email,
    billing_phone: order.shippingDetails.phone,
    billing_gstin: order.shippingDetails?.gstin || '',
    shipping_is_billing: true,
    order_items: fulfillment.items.map((item) => {
      const orderItem = (order.items || []).find(
        (oi) => oi.productId?.toString() === item.productId?.toString()
      );
      const itemBasePrice = Number(item.price || orderItem?.price || 0);
      const itemQty = Number(item.quantity || 1);

      let unitTax = 0;
      if (orderItem?.taxAmount && itemQty > 0) {
        unitTax = Number(orderItem.taxAmount) / itemQty;
      } else if (orderItem?.gstRate) {
        unitTax = (itemBasePrice * Number(orderItem.gstRate)) / 100;
      } else if (sellerSubtotal > 0 && sellerTax > 0) {
        const itemShare = (itemBasePrice * itemQty) / sellerSubtotal;
        unitTax = (sellerTax * itemShare) / itemQty;
      }

      const taxInclusiveUnitPrice = Math.round((itemBasePrice + unitTax) * 100) / 100;

      return {
        name: item.name || orderItem?.name || 'Product',
        sku: `SKU-${item.productId}`,
        units: itemQty,
        selling_price: taxInclusiveUnitPrice,
        discount: 0,
        tax: orderItem?.gstRate || 18,
        hsn: orderItem?.hsnCode || 441122,
      };
    }),
    payment_method: order.paymentMethod === 'cod' ? 'COD' : 'Prepaid',
    shipping_charges: sellerShipping,
    giftwrap_charges: 0,
    transaction_charges: 0,
    total_discount: sellerDiscount,
    sub_total: shiprocketSubTotal,
    length: 10,
    breadth: 10,
    height: 10,
    weight: fulfillmentWeight,
  };

  logger.info('🚀 Shiprocket order payload (per-fulfillment):', JSON.stringify(shiprocketPayload, null, 2));

  let shiprocketRes;
  let finalAwb: string | undefined;
  let finalCourierName: string | undefined;
  let shiprocketOrderIdValue: number | undefined;
  let shipmentId: number | undefined;

  try {
    shiprocketRes = await createShiprocketOrder(shiprocketPayload);
    logger.info('✅ Shiprocket order created:', JSON.stringify(shiprocketRes, null, 2));

    finalAwb = shiprocketRes?.awb_code || shiprocketRes?.data?.awb_code;
    finalCourierName = shiprocketRes?.courier_name || shiprocketRes?.data?.courier_name;
    shiprocketOrderIdValue = shiprocketRes?.order_id || shiprocketRes?.data?.order_id;
    shipmentId = shiprocketRes?.shipment_id || shiprocketRes?.data?.shipment_id;

    if (shipmentId) {
      const fulfillmentResult = await ensureShipmentFulfillment(shipmentId, Boolean(finalAwb), data.courierId);
      if (!fulfillmentResult.success) {
        logger.error('⚠️ AWB assignment/pickup request failed for shipment:', shipmentId, fulfillmentResult.error);
      } else {
        const assignedData = fulfillmentResult.awbAssignResponse?.response?.data;
        finalAwb = finalAwb || assignedData?.awb_code;
        finalCourierName = finalCourierName || assignedData?.courier_name;
      }
    }
  } catch (error: unknown) {
    logger.error('❌ Shiprocket API error:', error);

    const isAmbiguous = error instanceof ShiprocketRequestError && error.ambiguous;

    const statusUpdate = await Fulfillment.findOneAndUpdate(
      { _id: fulfillment._id, status: 'CREATING' },
      { status: isAmbiguous ? 'CREATE_UNKNOWN' : 'PENDING_CREATION' },
      { new: true }
    );
    const wasCanceledConcurrently = !statusUpdate;

    await recordIntegrationAlert({
      type: isAmbiguous ? 'CREATE_UNKNOWN' : 'OTHER',
      orderId: data.orderId,
      fulfillmentId: fulfillmentIdStr,
      sellerEmail,
      emailSubject: isAmbiguous ? 'Critical: Courier creation ambiguous (CREATE_UNKNOWN)' : 'Critical: Courier Creation Failed',
      message: `Creating a Shiprocket courier order failed${isAmbiguous ? " - Shiprocket's actual handling of this request is unknown (timeout/5xx). Reconcile against Shiprocket's order list before retrying." : '.'}${wasCanceledConcurrently ? ' This fulfillment was already canceled by the time this failure was handled - left as CANCELLED, but if the create actually succeeded on Shiprocket\'s side despite this error, it needs to be found and canceled there directly.' : ''} Order ID: ${data.orderId} · Seller: ${sellerEmail} · Reference: ${idempotencyReference}. Error: ${(error as Error | undefined)?.message || 'Unknown error'}`,
    });
    throw error;
  }

  const hasTrackingData = Boolean(finalAwb || finalCourierName || shiprocketOrderIdValue || shipmentId);

  try {
    const courierRequest = await Courier.create({
      ...data,
      orderId: data.orderId,
      fulfillmentId: fulfillment._id,
      seller: { ...data.seller, email: sellerEmail },
      orderItems: fulfillment.items.map((item) => ({
        productName: item.name || 'Product',
        quantity: item.quantity,
        price: item.price,
        productImage: [],
      })),
      codAmount: order.paymentMethod === 'cod' ? fulfillmentTotalAmount : 0,
      trackingId: finalAwb,
      responsePayload: shiprocketRes,
    });

    if (hasTrackingData) {

      const claimedResolved = await Fulfillment.findOneAndUpdate(
        { _id: fulfillment._id, status: 'CREATING' },
        { status: 'IN_PROGRESS' },
        { new: true }
      );

      if (!claimedResolved) {
        await Shipment.create({
          fulfillmentId: fulfillment._id,
          providerOrderId: shiprocketOrderIdValue,
          providerShipmentId: shipmentId,
          awb: finalAwb,
          courierName: finalCourierName,
          status: 'CANCELLED',
        });
        try {
          if (finalAwb) await cancelShipmentByAwbs([finalAwb]);
          else if (shipmentId) await cancelShipment(shipmentId);
        } catch (cancelError) {
          logger.error('⚠️ Failed to cancel a just-created shipment for an already-canceled fulfillment:', cancelError);
        }
        await recordIntegrationAlert({
          type: 'CANCELED_MID_CREATE',
          orderId: data.orderId,
          fulfillmentId: fulfillmentIdStr,
          sellerEmail,
          emailSubject: 'Critical: shipment created for a fulfillment that was canceled mid-request',
          message: `A Shiprocket shipment was just created for order ${data.orderId} (seller ${sellerEmail}), but its fulfillment had already been canceled by the time this completed. A cancellation was attempted on the new shipment - verify with Shiprocket directly. Reference: ${idempotencyReference}`,
        });
        return { courier: courierRequest, trackingLinked: hasTrackingData };
      }

      const newShipment = await Shipment.create({
        fulfillmentId: fulfillment._id,
        providerOrderId: shiprocketOrderIdValue,
        providerShipmentId: shipmentId,
        awb: finalAwb,
        courierName: finalCourierName,
        status: finalAwb ? 'AWB_ASSIGNED' : 'CREATED',
      });

      const stillInProgress = await Fulfillment.findOne({ _id: fulfillment._id, status: 'IN_PROGRESS' });
      if (!stillInProgress) {
        newShipment.status = 'CANCELLED';
        newShipment.cancelledAt = new Date();
        await newShipment.save();
        try {
          if (finalAwb) await cancelShipmentByAwbs([finalAwb]);
          else if (shipmentId) await cancelShipment(shipmentId);
        } catch (cancelError) {
          logger.error('⚠️ Failed to cancel a just-created shipment for a fulfillment canceled during Shipment.create:', cancelError);
        }
        await recordIntegrationAlert({
          type: 'CANCELED_MID_CREATE',
          orderId: data.orderId,
          fulfillmentId: fulfillmentIdStr,
          sellerEmail,
          emailSubject: 'Critical: shipment created for a fulfillment canceled mid-request',
          message: `A Shiprocket shipment was just created for order ${data.orderId} (seller ${sellerEmail}), but its fulfillment was canceled in the moment before the local Shipment record was saved. A cancellation was attempted on the new shipment - verify with Shiprocket directly. Reference: ${idempotencyReference}`,
        });
        return { courier: courierRequest, trackingLinked: hasTrackingData };
      }

      const rateToPersist =
        typeof data.courierRate === 'number' && data.courierRate > 0
          ? data.courierRate
          : undefined;

      await Checkout.findByIdAndUpdate(data.orderId, {
        ...(finalAwb ? { awbNumber: finalAwb } : {}),
        ...(finalCourierName ? { courierName: finalCourierName } : {}),
        ...(shiprocketOrderIdValue ? { shiprocketOrderId: Number(shiprocketOrderIdValue) } : {}),
        ...(shipmentId ? { shiprocketShipmentId: Number(shipmentId) } : {}),
        ...(rateToPersist
          ? {
              deliveryCharges: rateToPersist,
              shiprocketCharges: rateToPersist,
              'manualShippingDetails.deliveryCharge': rateToPersist,
            }
          : {}),
      });

      if (await areAllFulfillmentsResolved(data.orderId)) {
        const { CheckoutService } = await import('../checkout/checkout.service');
        await CheckoutService.updateOrderStatusInDb(data.orderId, 'Shipped');
        logger.info('✅ All fulfillments resolved - order status updated to Shipped');
      } else {
        logger.info(`ℹ️ Order ${data.orderId} still has unresolved fulfillment(s) - order status left unchanged`);
      }
    } else {

      await Fulfillment.findOneAndUpdate({ _id: fulfillment._id, status: 'CREATING' }, { status: 'CREATE_UNKNOWN' });
      await Checkout.findByIdAndUpdate(data.orderId, {
        shiprocketResponse: shiprocketRes,
        shiprocketFulfillmentError: {
          message: 'Shiprocket order created but no order_id/shipment_id/awb_code was found in the response',
          timestamp: new Date(),
        },
      });

      await recordIntegrationAlert({
        type: 'CREATE_UNKNOWN',
        orderId: data.orderId,
        fulfillmentId: fulfillmentIdStr,
        sellerEmail,
        emailSubject: 'Action needed: Shiprocket order created but tracking not linked',
        message: `A Shiprocket courier request succeeded but no AWB/order/shipment ID could be extracted from the response. The fulfillment was left as CREATE_UNKNOWN instead of being marked shipped. Order ID: ${data.orderId} · Seller: ${sellerEmail}`,
      });

      logger.warn('⚠️ Shiprocket order created but no tracking identifiers extracted — fulfillment left as CREATE_UNKNOWN for order', data.orderId, 'seller', sellerEmail);
    }

    return { courier: courierRequest, trackingLinked: hasTrackingData };
  } catch (persistError: unknown) {

    logger.error('❌ Failed to persist courier/shipment records after a successful Shiprocket create:', persistError);
    const currentFulfillment = await Fulfillment.findById(fulfillment._id);
    const currentStatus = currentFulfillment?.status;
    if (currentStatus === 'CREATING') {
      await Fulfillment.findOneAndUpdate({ _id: fulfillment._id, status: 'CREATING' }, { status: 'CREATE_UNKNOWN' });
    }
    await recordIntegrationAlert({
      type: 'PERSIST_FAILED',
      orderId: data.orderId,
      fulfillmentId: fulfillmentIdStr,
      sellerEmail,
      emailSubject: 'Critical: Shiprocket order created but local records failed to save',
      message: `Order ${data.orderId} (seller ${sellerEmail}) got a real Shiprocket order/shipment (fulfillment currently: ${currentStatus}), but persisting/finishing the local records failed: ${(persistError as Error | undefined)?.message || persistError}. Reference: ${idempotencyReference}. Shiprocket response: ${JSON.stringify(shiprocketRes)}`,
    });
    throw persistError;
  }
};

/**
 * Looks up and returns the courier shipment record for a given order ID.
 * Provides the tracking number, customer/seller address snapshots, and parcel contents.
 */
export const getCourierByOrder = async (orderId: string) => {
  return await Courier.findOne({ orderId });
};

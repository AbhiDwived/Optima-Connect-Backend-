/**
 * Shiprocket Logistics & Courier Integration Service
 *
 * This module provides the central interface between the Optima Connect platform and
 * the Shiprocket shipping aggregator API. It manages end-to-end ecommerce logistics:
 * 1. Pickup Locations: Registering vendor warehouses/hubs with Shiprocket.
 * 2. Serviceability & Rates: Calculating real-time shipping costs and ETDs by pincode.
 * 3. Order Lifecycle: Creating ad-hoc shipment orders, assigning AWBs, and booking pickups.
 * 4. Documentation: Generating shipping labels, invoices, and dispatch manifests.
 * 5. Tracking & Visibility: Real-time tracking queries via AWB or internal order IDs.
 * 6. Non-Delivery Reports (NDR): Handling delivery exceptions, re-attempts, and RTO flows.
 * 7. Reverse Logistics: Managing customer returns and exchange pick-up journeys.
 * 8. Status Sync & Webhooks: Real-time webhook ingestion and background polling to keep
 *    Fulfillment, Shipment, Return, and Checkout models in sync with courier events.
 */

import { makeShiprocketRequest } from './shiprocket.auth.service';
import { Seller } from '../seller/seller.model';
import Checkout from '../checkout/checkout.model';
import logger from '../../utils/logger';
import type { TCheckout } from '../checkout/checkout.model';

/** Free-form JSON body sent to the Shiprocket REST API; its shape is defined by Shiprocket. */
export type ShiprocketPayload = Record<string, unknown>;

/** Response of an AWB assignment call - only the fields this codebase reads are declared. */
export interface ShiprocketAwbAssignResponse {
  response?: { data?: { awb_code?: string; courier_name?: string } };
}

/** Inbound webhook body pushed by Shiprocket (status update for a forward or reverse shipment). */
export interface ShiprocketWebhookPayload {
  sr_order_id?: number | string;
  order_id?: number | string;
  awb?: string;
  awb_code?: string;
  current_status?: string;
  shipment_status?: string;
  current_location?: string;
  location?: string;
  remark?: string;
  remarks?: string;
}

/** Courier company entry from the serviceability response (fields used for ETD ranking). */
interface ServiceableCourier {
  etd: string;
  courier_name?: string;
  rate?: number;
}

/** Normalized `tracking_data` block from a Shiprocket tracking response. */
interface ShiprocketTrackingData {
  shipment_track?: Array<{ current_status?: unknown }>;
  shipment_status?: unknown;
}

/**
 * Shape of a registered warehouse or pickup location in Shiprocket.
 * Pickup addresses must be pre-registered with Shiprocket so couriers know
 * where to collect parcels for vendor shipments.
 */
export interface ShiprocketPickupAddress {
  id: number;
  name: string;
  email: string;
  phone: string;
  address: string;
  address_2: string;
  city: string;
  state: string;
  country: string;
  pin_code: string;
  type: string;
  company: string;
  gstin: string;
  is_default: boolean;
  pickup_location: string;
}

/**
 * Courier serviceability response indicating available delivery partners,
 * estimated turnaround times (ETD), and base shipping charges for a route.
 */
export interface ShiprocketServiceabilityResponse {
  available_courier_companies: {
    id: number;
    courier_company_id: number;
    courier_name: string;
    rate: number;
    etd: string;
    cod: boolean;
    is_surface: boolean;
    is_international: boolean;
  }[];
  success: boolean;
}

/**
 * Response payload received after creating an ad-hoc order in Shiprocket.
 * Contains the unique Shiprocket order_id and shipment_id used for downstream
 * label generation, AWB assignment, and dispatch tracking.
 */
export interface ShiprocketOrderResponse {
  order_id: number;
  shipment_id: number;
  status: number;
  status_message: string;
  awb_code: string;
  courier_company_id: number;
  courier_name: string;
}

/**
 * Detailed real-time tracking timeline returned by Shiprocket's tracking API.
 * Contains transit checkpoints, courier status codes, weight auditing, and RTO markers.
 */
export interface ShiprocketTrackingResponse {
  tracking_data: {
    awb: string;
    courier: string;
    shipments: {
      id: number;
      awb: string;
      courier: string;
      pickup_date: string;
      delivered_date: string;
      etd: string;
      pod: string;
      pickup_location: string;
      current_location: string;
      current_status: string;
      current_status_code: number;
      tracking_url: string;
      tracking_status: number;
      first_attempt_date: string;
      weight: string;
      pieces: string;
      actual_weight: string;
      charged_weight: string;
      rto_initiated: number;
      rto_id: number;
      rto_delivered_date: string;
      rto_coa: string;
      rto_pod: string;
      rto_tracking_url: string;
      rto_first_attempt_date: string;
      from_name: string;
      from_address_1: string;
      from_address_2: string;
      from_city: string;
      from_state: string;
      from_country: string;
      from_pincode: string;
      to_name: string;
      to_address_1: string;
      to_address_2: string;
      to_city: string;
      to_state: string;
      to_country: string;
      to_pincode: string;
      order_id: number;
      shipment_id: number;
      channel_id: number;
      customer_name: string;
      channel_name: string;
      type: string;
      payment_mode: string;
      zone: string;
      courier_id: number;
      status: string;
      sub_status: string;
      rescheduled_date: string;
      scheduled_date: string;
      remarks: string;
      order_items: {
        id: number;
        shipment_id: number;
        name: string;
        sku: string;
        units: number;
        selling_price: string;
        discount: string;
        tax: string;
        hsn: string;
      }[];
      activities: {
        date: string;
        time: string;
        status: string;
        location: string;
        remark: string;
      }[];
    }[];
  };
}

/**
 * Commercial rate quote response from Shiprocket detailing forward and reverse charges,
 * including cash-on-delivery handling fees, fuel surcharges, insurance, and GST.
 */
export interface ShiprocketRateResponse {
  data: {
    id: number;
    awb_code: string;
    courier_company_id: number;
    courier_name: string;
    forward_rates: {
      rate: number;
      cod_charges: number;
      fuel_surcharge: number;
      advance_remittance_charges: number;
      insurance_charges: number;
      other_charges: number;
      tax: number;
      total_charge: number;
      rto_charges: number;
    };
    reverse_rates: {
      rate: number;
      cod_charges: number;
      fuel_surcharge: number;
      advance_remittance_charges: number;
      insurance_charges: number;
      other_charges: number;
      tax: number;
      total_charge: number;
      rto_charges: number;
    };
  }[];
}

/**
 * Register a new physical pickup location/warehouse in the Shiprocket account.
 * Couriers will navigate to this address during pickup scheduling.
 */
export const addPickupAddress = async (addressData: Partial<ShiprocketPickupAddress>) => {
  try {
    logger.info('📍 Adding pickup address:', addressData.email);
    const response = await makeShiprocketRequest('/settings/company/addpickup', 'POST', addressData);
    logger.info('✅ Pickup address added successfully');
    return response;
  } catch (error) {
    logger.error('❌ Pickup address creation failed:', error);
    throw error;
  }
};

/**
 * List all pickup addresses / vendor warehouses registered with the Shiprocket account.
 */
export const listPickupAddresses = async () => {
  return await makeShiprocketRequest('/settings/company/pickup');
};

/**
 * Check courier serviceability between a pickup pincode and delivery pincode.
 * Evaluates package weight and physical dimensions to return eligible courier partners,
 * delivery speeds, and estimated shipping costs.
 */
export const checkCourierServiceability = async (serviceabilityData: {
  pickup_postcode: string;
  delivery_postcode: string;
  weight: number;
  length?: number;
  breadth?: number;
  height?: number;
  cod?: boolean;
}) => {
  return await makeShiprocketRequest('/courier/serviceability', 'GET', serviceabilityData);
};

/**
 * Create an ad-hoc order directly in Shiprocket.
 * Generates an order and shipment record in Shiprocket's system ready for AWB assignment
 * and courier scheduling.
 */
export const createShiprocketOrder = async (orderData: ShiprocketPayload) => {
  try {
    logger.info('🚀 Creating Shiprocket order:', orderData.order_id);
    const response = await makeShiprocketRequest('/orders/create/adhoc', 'POST', orderData);
    logger.info('✅ Shiprocket order created successfully');
    return response;
  } catch (error) {
    logger.error('❌ Shiprocket order creation failed:', error);
    throw error;
  }
};

/**
 * Generate printable PDF shipping labels for one or more shipment IDs.
 * Uses 'doc' requestClass to route to Shiprocket's dedicated document generation cluster.
 */
export const generateLabelAndManifest = async (shipmentIds: number[]) => {
  const response = await makeShiprocketRequest(
    '/courier/generate/label',
    'POST',
    { shipment_id: shipmentIds },
    { requestClass: 'doc' }
  );

  return response;
};

/**
 * Generate an official shipping manifest for one or more shipment IDs.
 * Used during physical parcel handover to verify packages picked up by the courier executive.
 */
export const generateManifest = async (shipmentIds: number[]) => {
  return await makeShiprocketRequest(
    '/manifests/generate',
    'POST',
    { shipment_id: shipmentIds },
    { requestClass: 'doc' }
  );
};

/**
 * Retrieve printable PDF manifest for courier handover by order IDs.
 */
export const printManifest = async (orderIds: number[]) => {
  return await makeShiprocketRequest(
    '/manifests/print',
    'POST',
    { order_ids: orderIds },
    { requestClass: 'doc' }
  );
};

/**
 * Assign an Air Waybill (AWB) number to a registered shipment.
 * If courierId is provided, forces assignment to that specific courier partner;
 * otherwise Shiprocket assigns according to configured account routing rules.
 */
export const assignAWB = async (shipmentId: number, courierId?: number) => {
  const payload: { shipment_id: number; courier_id?: number } = { shipment_id: shipmentId };
  if (courierId) {
    payload.courier_id = courierId;
  }
  return await makeShiprocketRequest('/courier/assign/awb', 'POST', payload);
};

/**
 * Request a courier pickup dispatch for one or more shipments.
 * Alerts the selected courier partner to dispatch a pickup van to the warehouse.
 */
export const requestPickup = async (shipmentIds: number[]) => {
  return await makeShiprocketRequest('/courier/generate/pickup', 'POST', {
    shipment_id: shipmentIds,
  });
};

/**
 * Ensure end-to-end shipment fulfillment by guaranteeing an AWB is assigned
 * and scheduling pickup with the courier.
 *
 * Handles edge cases where ad-hoc order creation did not auto-assign an AWB,
 * assigning one explicitly with the seller's preferred courier partner before requesting pickup.
 */
export const ensureShipmentFulfillment = async (
  shipmentId: number,
  awbAlreadyAssigned: boolean,
  courierId?: number
): Promise<{ success: boolean; awbAssignResponse?: ShiprocketAwbAssignResponse; pickupResponse?: unknown; error?: string }> => {
  try {
    let awbAssignResponse: ShiprocketAwbAssignResponse | undefined;

    if (!awbAlreadyAssigned) {
      logger.info('📮 No AWB from order creation, assigning one explicitly for shipment:', shipmentId, courierId ? `(seller-selected courier ${courierId})` : '');
      awbAssignResponse = await assignAWB(shipmentId, courierId);
    }

    logger.info('🚚 Requesting courier pickup for shipment:', shipmentId);
    const pickupResponse = await requestPickup([shipmentId]);

    return { success: true, awbAssignResponse, pickupResponse };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown fulfillment error';
    logger.error('❌ Shipment fulfillment (AWB/pickup) failed:', message);
    return { success: false, error: message };
  }
};

/**
 * Fetch real-time tracking checkpoints and delivery status for a specific AWB number.
 */
export const trackShipment = async (awbNumber: string) => {
  return await makeShiprocketRequest(`/courier/track/awb/${awbNumber}`, 'GET');
};

/**
 * Track shipment status by internal Shiprocket order ID and optional channel ID.
 */
export const trackByOrderId = async (orderId: number, channelId?: number) => {
  const params: { order_id: number; channel_id?: number } = { order_id: orderId };
  if (channelId) {
    params.channel_id = channelId;
  }
  return await makeShiprocketRequest('/courier/track', 'GET', params);
};

/**
 * Batch track multiple shipments simultaneously using an array of AWB numbers.
 */
export const trackMultipleShipments = async (awbNumbers: string[]) => {
  return await makeShiprocketRequest('/courier/track/awbs', 'POST', {
    awbs: awbNumbers,
  });
};

/**
 * Cancel an active shipment before physical courier pickup by its shipment ID.
 */
export const cancelShipment = async (shipmentId: number) => {
  return await makeShiprocketRequest('/orders/cancel', 'POST', {
    shipment_id: [shipmentId],
  });
};

/**
 * Cancel shipments in bulk using their assigned AWB numbers.
 */
export const cancelShipmentByAwbs = async (awbs: string[]) => {
  return await makeShiprocketRequest('/orders/cancel/shipment/awbs', 'POST', {
    awbs,
  });
};

/**
 * Retrieve paginated shipment list from the Shiprocket account.
 */
export const getAllShipments = async (params?: { page?: number; per_page?: number }) => {
  return await makeShiprocketRequest('/shipments', 'GET', params);
};

/**
 * Retrieve available credit balance in the Shiprocket prepaid wallet.
 * Alerts admins if funds are running low for upcoming label bookings.
 */
export const getWalletBalance = async () => {
  return await makeShiprocketRequest('/account/details/wallet-balance', 'GET');
};

/**
 * Retrieve list of all integrated courier partners and their current service metrics.
 */
export const getCourierList = async () => {
  return await makeShiprocketRequest('/courier/courierListWithCounts', 'GET');
};

/**
 * Fetch all Non-Delivery Reports (NDR) where initial delivery attempt was unsuccessful
 * (e.g., recipient unavailable, incorrect address, customer refused package).
 */
export const getAllNdr = async (params?: { page?: number }) => {
  return await makeShiprocketRequest('/ndr/all', 'GET', params);
};

/**
 * Fetch NDR details and historical delivery attempt notes for a specific AWB.
 */
export const getNdrByAwb = async (awb: string) => {
  return await makeShiprocketRequest(`/ndr/${awb}`, 'GET');
};

/**
 * Submit seller or buyer instructions for an NDR exception.
 * Supported actions: 're-attempt' delivery on a specified date or 'return' (initiate RTO).
 */
export const actionNdr = async (
  awb: string,
  action: { action: 're-attempt' | 'return'; comment?: string; [key: string]: unknown }
) => {
  return await makeShiprocketRequest(`/ndr/${awb}/action`, 'POST', action);
};

/**
 * Create a reverse logistics return order in Shiprocket to pick up items from customer.
 */
export const createReturnOrder = async (returnOrderData: ShiprocketPayload) => {
  return await makeShiprocketRequest('/orders/create/return', 'POST', returnOrderData);
};

/**
 * Create an exchange order in Shiprocket (forward dispatch combined with reverse pickup).
 */
export const createExchangeOrder = async (exchangeOrderData: ShiprocketPayload) => {
  return await makeShiprocketRequest('/orders/create/exchange', 'POST', exchangeOrderData);
};

/**
 * Retrieve paginated list of all return orders currently in reverse processing.
 */
export const getAllReturnOrders = async (params?: { page?: number }) => {
  return await makeShiprocketRequest('/orders/processing/return', 'GET', params);
};

/**
 * Calculate forward shipping rates across courier partners for package weight & dimensions.
 */
export const calculateShippingRates = async (rateData: {
  pickup_postcode: string;
  delivery_postcode: string;
  weight: number;
  length?: number;
  breadth?: number;
  height?: number;
  cod?: boolean;
}) => {
  return await makeShiprocketRequest('/courier/serviceability', 'GET', rateData);
};

/**
 * Retrieve all orders recorded on the Shiprocket account.
 */
export const getAllOrders = async () => {
  return await makeShiprocketRequest('/orders');
};

/**
 * Retrieve comprehensive order information for a specific Shiprocket order ID.
 */
export const getOrderById = async (orderId: number) => {
  return await makeShiprocketRequest(`/orders/show/${orderId}`);
};

/**
 * Attempt to delete a pickup address via API.
 * Note: Shiprocket REST API explicitly rejects pickup address deletion.
 * This helper throws an instructive error prompting admins to use the web console.
 */
export const deletePickupAddress = async (_addressId: number): Promise<never> => {
  throw new Error(
    'Shiprocket does not support deleting a pickup location via API. Remove it from the Shiprocket dashboard under Settings > Pickup Addresses.'
  );
};

/**
 * Attempt to update status (active/inactive) for a pickup address.
 * Note: Shiprocket does not support toggling pickup address status programmatically via API.
 */
export const updatePickupAddressStatus = async (_addressId: number, _status: 0 | 1): Promise<never> => {
  throw new Error(
    'Shiprocket does not support activating/deactivating a pickup location via API. Manage it from the Shiprocket dashboard under Settings > Pickup Addresses.'
  );
};

/**
 * Programmatically create a dedicated pickup location for a multi-vendor merchant.
 * Automatically suffixes seller name with timestamp to avoid collision with existing locations.
 */
export const createVendorPickupAddress = async (vendorData: {
  sellerName: string;
  sellerEmail: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}) => {
  const pickupData = {
    pickup_location: `${vendorData.sellerName}_${Date.now()}`,
    name: vendorData.sellerName,
    email: vendorData.sellerEmail,
    phone: vendorData.phone,
    address: vendorData.address,
    address_2: "",
    city: vendorData.city,
    state: vendorData.state,
    country: "India",
    pin_code: vendorData.pincode
  };

  return await makeShiprocketRequest('/settings/company/addpickup', 'POST', pickupData);
};

/**
 * Calculate estimated delivery turnaround time between pickup and delivery postal codes.
 * Attempts to query Shiprocket's courier serviceability API to find the fastest eligible partner.
 * Falls back to internal pincode-distance heuristics if the API call fails or couriers are unserviceable.
 */
export const calculateDeliveryTime = async (deliveryData: {
  pickup_postcode: string;
  delivery_postcode: string;
  weight: number;
  cod?: boolean;
}) => {
  try {
    const serviceabilityResponse = await makeShiprocketRequest('/courier/serviceability', 'GET', deliveryData);

    if (serviceabilityResponse?.data?.available_courier_companies?.length > 0) {
      // Find the courier with the lowest estimated turnaround time (ETD)
      const fastestCourier = serviceabilityResponse.data.available_courier_companies
        .filter((courier: ServiceableCourier) => courier.etd)
        .sort((a: ServiceableCourier, b: ServiceableCourier) => {
          const etdA = parseInt(a.etd.replace(/\D/g, '')) || 999;
          const etdB = parseInt(b.etd.replace(/\D/g, '')) || 999;
          return etdA - etdB;
        })[0];

      if (fastestCourier) {
        return {
          success: true,
          estimatedDays: fastestCourier.etd,
          courierName: fastestCourier.courier_name,
          rate: fastestCourier.rate
        };
      }
    }

    return calculateFallbackDeliveryTime(deliveryData.pickup_postcode, deliveryData.delivery_postcode);
  } catch  {
    return calculateFallbackDeliveryTime(deliveryData.pickup_postcode, deliveryData.delivery_postcode);
  }
};

/**
 * Fallback delivery turnaround estimator when the live Shiprocket API is unavailable.
 * Uses numerical postal code difference heuristics:
 * - < 10,000 diff: Local / Same city (1-2 days)
 * - < 50,000 diff: Regional / Neighboring state (2-3 days)
 * - < 100,000 diff: Inter-state / National metro (3-4 days)
 * - >= 100,000 diff: Long haul / Remote locations (4-7 days)
 */
const calculateFallbackDeliveryTime = (pickupPincode: string, deliveryPincode: string) => {
  const pickupNum = parseInt(pickupPincode);
  const deliveryNum = parseInt(deliveryPincode);
  const pincodeDistance = Math.abs(pickupNum - deliveryNum);

  let estimatedDays = "3-5 days";

  if (pincodeDistance < 10000) {
    estimatedDays = "1-2 days";
  } else if (pincodeDistance < 50000) {
    estimatedDays = "2-3 days";
  } else if (pincodeDistance < 100000) {
    estimatedDays = "3-4 days";
  } else {
    estimatedDays = "4-7 days";
  }

  return {
    success: true,
    estimatedDays,
    courierName: "Standard Delivery",
    rate: null
  };
};

/**
 * Retrieve seller dispatch warehouse address from Seller collection via registered email.
 */
export const getSellerAddress = async (sellerEmail: string) => {
  try {
    const seller = await Seller.findOne({ userEmail: sellerEmail });
    if (seller?.brand?.address) {
      return {
        success: true,
        address: seller.brand.address
      };
    }
    return {
      success: false,
      message: 'Seller address not found'
    };
  } catch  {
    return {
      success: false,
      message: 'Error fetching seller address'
    };
  }
};

/**
 * Multi-vendor shopping cart delivery time estimator.
 * Groups items by seller, retrieves each vendor's registered warehouse location,
 * calculates cumulative package weight, and calculates per-vendor ETD for the buyer's pincode.
 */
/** One cart line as consumed by the delivery-time estimator. */
interface CartDeliveryItem {
  productId: string;
  sellerEmail: string;
  sellerName?: string;
  quantity: number;
}

export const calculateCartDeliveryTime = async (cartData: {
  items: Array<{
    productId: string;
    sellerEmail: string;
    sellerName?: string;
    quantity: number;
  }>;
  userPincode: string;
}) => {
  try {
    const deliveryEstimates: Array<{ sellerEmail: string; sellerName: string; items: number; estimatedDays: string; courierName: string }> = [];

    // Group cart items by seller email to handle multi-origin fulfillment
    const itemsBySeller = cartData.items.reduce((acc: Record<string, CartDeliveryItem[]>, item) => {
      if (!acc[item.sellerEmail]) {
        acc[item.sellerEmail] = [];
      }
      acc[item.sellerEmail].push(item);
      return acc;
    }, {});

    for (const sellerEmail of Object.keys(itemsBySeller)) {
      const sellerItems = itemsBySeller[sellerEmail];
      const sellerAddress = await getSellerAddress(sellerEmail);

      if (sellerAddress.success && sellerAddress.address) {
        const totalWeight = sellerItems.reduce((sum: number, item) => sum + (item.quantity * 0.5), 0); 

        const deliveryTime = await calculateDeliveryTime({
          pickup_postcode: sellerAddress.address.postalCode,
          delivery_postcode: cartData.userPincode,
          weight: totalWeight,
          cod: true
        });

        deliveryEstimates.push({
          sellerEmail,
          sellerName: sellerItems[0]?.sellerName || 'Unknown Seller',
          items: sellerItems.length,
          estimatedDays: deliveryTime.estimatedDays,
          courierName: deliveryTime.courierName
        });
      } else {
        // If seller warehouse address is missing, assign standard fallback estimate
        deliveryEstimates.push({
          sellerEmail,
          sellerName: sellerItems[0]?.sellerName || 'Unknown Seller',
          items: sellerItems.length,
          estimatedDays: '3-5 days',
          courierName: 'Standard Delivery'
        });
      }
    }

    return {
      success: true,
      deliveryEstimates
    };
  } catch  {
    return {
      success: false,
      message: 'Error calculating delivery time'
    };
  }
};

/**
 * Normalize raw tracking payload from Shiprocket API.
 * Handles variations where responses may be nested within arrays or single root objects.
 */
const extractTrackingData = (trackingResponse: unknown): ShiprocketTrackingData | null => {
  let td = (trackingResponse as { tracking_data?: ShiprocketTrackingData } | null | undefined)?.tracking_data;
  if (!td && Array.isArray(trackingResponse)) {
    const entry = trackingResponse[0];
    if (entry && typeof entry === 'object') {
      const first = Object.values(entry)[0] as { tracking_data?: ShiprocketTrackingData } | undefined;
      td = first?.tracking_data;
    }
  }
  if (!td) return null;
  const current =
    (typeof td?.shipment_track?.[0]?.current_status === 'string' && td.shipment_track[0].current_status) ||
    (typeof td?.shipment_status === 'string' && td.shipment_status) ||
    '';
  if (!current) return null;
  return td;
};

/**
 * Extract current tracking status string from normalized tracking data payload.
 */
const trackingStatusFrom = (trackingData: ShiprocketTrackingData | null | undefined): string | undefined => {
  const st = trackingData?.shipment_track?.[0]?.current_status;
  if (typeof st === 'string' && st) return st;
  const ss = trackingData?.shipment_status;
  return typeof ss === 'string' && ss ? ss : undefined;
};

/**
 * Map Shiprocket courier tracking status to Optima Connect Checkout order status.
 * Ensures customer portal reflects standard lifecycle stages (Shipped, Delivered, Canceled).
 */
const applyNormalizedShiprocketStatus = (order: { status: TCheckout['status'] }, currentStatus?: string) => {
  if (!currentStatus) return;
  const normalized = currentStatus.toLowerCase();
  if (normalized.includes('delivered')) {
    order.status = 'Delivered';
  } else if (
    normalized.includes('out for delivery') ||
    normalized.includes('in transit') ||
    normalized.includes('shipped')
  ) {
    order.status = 'Shipped';
  } else if (normalized.includes('picked')) {
    order.status = 'Picked Up';
  } else if (normalized.includes('cancel')) {
    order.status = 'Canceled';
  } else if (
    normalized.includes('rto') ||
    normalized.includes('undelivered') ||
    normalized.includes('ndr')
  ) {
    order.status = 'Return Requested';
  }
};

/**
 * Fallback webhook handler for legacy single-vendor orders.
 * Updates the Checkout model directly and sends status change notifications to buyers.
 */
const handleLegacyCheckoutWebhook = async (
  payload: ShiprocketWebhookPayload,
  srOrderId: number | string | undefined,
  awb: string | undefined,
  currentStatus?: string
) => {
  let order = null;

  if (srOrderId && !Number.isNaN(Number(srOrderId))) {
    order = await Checkout.findOne({ shiprocketOrderId: Number(srOrderId) });
  }
  if (!order && awb) {
    order = await Checkout.findOne({
      $or: [{ 'manualShippingDetails.awbNumber': awb }, { awbNumber: awb }],
    });
  }

  if (!order) {
    logger.warn('⚠️ Shiprocket webhook: no matching Shipment or legacy order found for payload', { srOrderId, awb });
    return { matched: false };
  }

  // Record webhook snapshot for audit trail
  order.set('shiprocketWebhookLastEvent', {
    status: currentStatus,
    awb,
    receivedAt: new Date(),
    raw: payload,
  });

  const previousStatus = order.status;
  applyNormalizedShiprocketStatus(order, currentStatus);

  await order.save();

  // Send status update notification if order status changed
  if (order.status !== previousStatus) {
    try {
      const { CheckoutService } = await import('../checkout/checkout.service');
      await CheckoutService.updateOrderStatusInDb(order._id.toString(), order.status);
    } catch (notifyError) {
      logger.error('⚠️ Shiprocket webhook: failed to send status-change notifications', notifyError);
    }
  }

  return { matched: true, orderId: order._id?.toString(), status: order.status };
};

/**
 * Handle reverse logistics webhook updates for customer return requests.
 * Tracks return package pickup, transit, and delivery back to seller warehouse.
 * Automatically triggers refund processing when reverse shipment is delivered.
 */
const handleReverseShipmentWebhook = async (
  srOrderId: number | string | undefined,
  awb: string | undefined,
  rawStatus: string | undefined,
  payload: ShiprocketWebhookPayload,
  mapShiprocketStatusToShipmentStatus: (rawStatus?: string) => string | undefined
) => {
  const { Return } = await import('../return/return.model');

  let returnReq = null;
  if (srOrderId && !Number.isNaN(Number(srOrderId))) {
    returnReq = await Return.findOne({ shiprocketReturnOrderId: Number(srOrderId) });
  }
  if (!returnReq && awb) {
    returnReq = await Return.findOne({ reversePickupAwb: awb });
  }
  if (!returnReq) return null;

  const normalizedStatus = mapShiprocketStatusToShipmentStatus(rawStatus);
  if (!normalizedStatus) {
    logger.warn('⚠️ Shiprocket webhook: unrecognized status string for a reverse shipment, leaving it untouched', rawStatus);
    return { matched: true, returnId: returnReq._id.toString(), unrecognizedStatus: rawStatus };
  }

  // Deduplicate identical consecutive webhook events
  if (returnReq.reverseShipmentStatus === normalizedStatus) {
    return { matched: true, returnId: returnReq._id.toString(), deduped: true };
  }

  // Append tracking event to return timeline
  await Return.findByIdAndUpdate(returnReq._id, {
    reverseShipmentStatus: normalizedStatus,
    $push: {
      reverseTrackingEvents: {
        status: normalizedStatus,
        rawStatus,
        location: payload?.current_location || payload?.location,
        remark: payload?.remark || payload?.remarks,
        receivedAt: new Date(),
      },
    },
  });

  // Once return arrives at seller warehouse, trigger refund execution
  if (normalizedStatus === 'DELIVERED') {
    const { ReturnRefundService } = await import('../return/return.service');
    await ReturnRefundService.handleReverseShipmentDelivered(returnReq._id.toString());
  }

  return { matched: true, returnId: returnReq._id.toString(), status: normalizedStatus };
};

/**
 * Central webhook receiver for all incoming Shiprocket push notifications.
 * Routes events through a 3-tier hierarchy:
 * 1. Modern multi-vendor Shipment model (matches providerOrderId or awb)
 * 2. Reverse logistics Return model (matches return order ID or reverse AWB)
 * 3. Legacy single-vendor Checkout model (backward compatibility fallback)
 */
export const handleShiprocketWebhook = async (payload: ShiprocketWebhookPayload) => {
  try {
    const srOrderId = payload?.sr_order_id ?? payload?.order_id;
    const awb = payload?.awb || payload?.awb_code;
    const rawStatus: string | undefined = payload?.current_status || payload?.shipment_status;

    const { default: Shipment } = await import('../fulfillment/shipment.model');
    const { default: TrackingEvent } = await import('../fulfillment/trackingEvent.model');
    const { mapShiprocketStatusToShipmentStatus, recomputeStatusForShipment } = await import(
      '../fulfillment/statusAggregation.service'
    );

    let shipment = null;
    if (srOrderId && !Number.isNaN(Number(srOrderId))) {
      shipment = await Shipment.findOne({ providerOrderId: Number(srOrderId) });
    }
    if (!shipment && awb) {
      shipment = await Shipment.findOne({ awb });
    }

    if (!shipment) {
      // Check if event belongs to reverse shipment or legacy single-vendor order
      const reverseMatch = await handleReverseShipmentWebhook(
        srOrderId,
        awb,
        rawStatus,
        payload,
        mapShiprocketStatusToShipmentStatus
      );
      if (reverseMatch) return reverseMatch;
      return await handleLegacyCheckoutWebhook(payload, srOrderId, awb, rawStatus);
    }

    const normalizedStatus = mapShiprocketStatusToShipmentStatus(rawStatus);
    if (!normalizedStatus) {
      logger.warn('⚠️ Shiprocket webhook: unrecognized status string, leaving shipment untouched', rawStatus);
      return { matched: true, shipmentId: shipment._id.toString(), unrecognizedStatus: rawStatus };
    }

    if (shipment.status === normalizedStatus) {
      return { matched: true, shipmentId: shipment._id.toString(), deduped: true };
    }

    // Update shipment state and record milestone timestamps
    shipment.status = normalizedStatus;
    shipment.rawStatus = rawStatus;
    if (normalizedStatus === 'PICKED_UP' && !shipment.pickedUpAt) shipment.pickedUpAt = new Date();
    if (normalizedStatus === 'DELIVERED' && !shipment.deliveredAt) shipment.deliveredAt = new Date();
    if (normalizedStatus === 'CANCELLED' && !shipment.cancelledAt) shipment.cancelledAt = new Date();
    await shipment.save();

    // Create immutable audit log entry for this tracking scan
    await TrackingEvent.create({
      shipmentId: shipment._id,
      status: normalizedStatus,
      rawStatus,
      location: payload?.current_location || payload?.location,
      remark: payload?.remark || payload?.remarks,
      receivedAt: new Date(),
      source: 'webhook',
      raw: payload,
    });

    // Recompute composite fulfillment and order status
    await recomputeStatusForShipment(shipment);

    return { matched: true, shipmentId: shipment._id.toString(), status: normalizedStatus };
  } catch (error) {
    logger.error('❌ Failed to process Shiprocket webhook payload:', error);
    return { matched: false, error: error instanceof Error ? error.message : 'Unknown error' };
  }
};

/**
 * List of non-terminal shipment statuses that require ongoing tracking synchronization.
 * Terminated statuses like DELIVERED, CANCELLED, and RTO_DELIVERED are excluded.
 */
const NON_TERMINAL_SHIPMENT_STATUSES = [
  'CREATED',
  'AWB_ASSIGNED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'UNDELIVERED',
  'RTO_IN_TRANSIT',
];

/**
 * Background polling job / cron fallback to synchronize active shipments in case webhooks were delayed.
 * Queries up to `limit` active shipments ordered by oldest `lastCheckedAt`.
 * Updates Shipment, creates TrackingEvent entries, and rolls up composite status.
 */
export const syncPendingShipmentStatuses = async (limit = 100) => {
  const { default: Shipment } = await import('../fulfillment/shipment.model');
  const { default: TrackingEvent } = await import('../fulfillment/trackingEvent.model');
  const { default: Fulfillment } = await import('../fulfillment/fulfillment.model');
  const { mapShiprocketStatusToShipmentStatus, recomputeStatusForShipment } = await import(
    '../fulfillment/statusAggregation.service'
  );

  const shipments = await Shipment.find({
    status: { $in: NON_TERMINAL_SHIPMENT_STATUSES },
    $or: [{ providerOrderId: { $exists: true, $ne: null } }, { awb: { $exists: true, $ne: null } }],
  })
    .sort({ lastCheckedAt: 1 })
    .limit(limit);

  let updated = 0;
  let failed = 0;

  for (const shipment of shipments) {
    try {
      const trackingResponse = shipment.providerOrderId
        ? await trackByOrderId(shipment.providerOrderId)
        : await trackShipment(shipment.awb as string);
      let trackingData = extractTrackingData(trackingResponse);

      if (!trackingData && shipment.providerOrderId && shipment.awb) {
        trackingData = extractTrackingData(await trackShipment(shipment.awb as string));
      }
      const rawStatus: string | undefined = trackingStatusFrom(trackingData);
      const normalizedStatus = mapShiprocketStatusToShipmentStatus(rawStatus);

      shipment.lastCheckedAt = new Date();

      if (normalizedStatus && normalizedStatus !== shipment.status) {
        shipment.status = normalizedStatus;
        shipment.rawStatus = rawStatus;
        if (normalizedStatus === 'PICKED_UP' && !shipment.pickedUpAt) shipment.pickedUpAt = new Date();
        if (normalizedStatus === 'DELIVERED' && !shipment.deliveredAt) shipment.deliveredAt = new Date();
        if (normalizedStatus === 'CANCELLED' && !shipment.cancelledAt) shipment.cancelledAt = new Date();
        await shipment.save();

        await TrackingEvent.create({
          shipmentId: shipment._id,
          status: normalizedStatus,
          rawStatus,
          receivedAt: new Date(),
          source: 'cron',
          raw: trackingResponse,
        });

        try {
          await recomputeStatusForShipment(shipment);
        } catch (notifyError) {
          logger.error(`⚠️ Shiprocket cron sync: aggregation/notification failed for shipment ${shipment._id}`, notifyError);
        }

        updated++;
      } else {
        // Touch lastCheckedAt even if status didn't change to prevent starvation of other records
        await Shipment.updateOne({ _id: shipment._id }, { lastCheckedAt: shipment.lastCheckedAt });
      }
    } catch (error) {
      failed++;
      logger.error(
        `❌ Shiprocket tracking sync failed for shipment ${shipment._id}:`,
        error instanceof Error ? error.message : error
      );

      await Shipment.updateOne({ _id: shipment._id }, { lastCheckedAt: new Date() }).catch(() => undefined);
    }
  }

  // Also sync legacy single-vendor orders that haven't migrated to modern fulfillments
  const orderIdsWithFulfillments = new Set((await Fulfillment.distinct('orderId')).map((id: unknown) => String(id)));
  const legacyOrders = await Checkout.find({
    status: { $in: ['Processing', 'Picked Up', 'Shipped'] },
    shiprocketOrderId: { $exists: true, $ne: null },
  })
    .sort({ updatedAt: 1 })
    .limit(limit);

  for (const order of legacyOrders) {
    if (orderIdsWithFulfillments.has(String(order._id))) continue;
    try {
      let trackingResponse = await trackByOrderId(order.shiprocketOrderId as number);
      let trackingData = extractTrackingData(trackingResponse);

      const legacyAwb = order.awbNumber || order.manualShippingDetails?.awbNumber;
      if (!trackingData && legacyAwb) {
        trackingResponse = await trackShipment(legacyAwb);
        trackingData = extractTrackingData(trackingResponse);
      }
      const currentStatus: string | undefined = trackingStatusFrom(trackingData);

      const previousStatus = order.status;
      applyNormalizedShiprocketStatus(order, currentStatus);
      order.set('shiprocketTrackingSnapshot', { data: trackingResponse, fetchedAt: new Date() });
      await order.save();

      if (order.status !== previousStatus) {
        updated++;
        try {
          const { CheckoutService } = await import('../checkout/checkout.service');
          await CheckoutService.updateOrderStatusInDb(order._id.toString(), order.status);
        } catch (notifyError) {
          logger.error(`⚠️ Shiprocket cron sync: failed to send status-change notifications for order ${order._id}`, notifyError);
        }
      }
    } catch (error) {
      failed++;
      logger.error(
        `❌ Shiprocket tracking sync failed for legacy order ${order._id}:`,
        error instanceof Error ? error.message : error
      );
    }
  }

  return { checked: shipments.length + legacyOrders.length, updated, failed };
};
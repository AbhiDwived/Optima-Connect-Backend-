import { Return } from './return.model';
import { TRMARequest } from './return.interface';
import Checkout from '../checkout/checkout.model';
import { NotificationService } from '../notification/notification.service';
import { PaymentService, GatewayRefundEntry } from '../payment/payment.service';
import { User } from '../user/user.model';
import { Seller } from '../seller/seller.model';
import {
  createReturnOrder,
  createExchangeOrder,
  ensureShipmentFulfillment,
  checkCourierServiceability,
} from '../shiprocket/shiprocket.service';
import { recordIntegrationAlert } from '../fulfillment/integrationAlert.service';
import { emailShell, statusPill, kvTable } from '../../utils/emailLayout';
import { NotificationDispatcher } from '../../notifications/notificationService';
import appConfig from '../../config';
import logger from '../../utils/logger';

/**
 * Automates reverse courier booking via Shiprocket when a return or exchange request is approved:
 * 1. Data Aggregation: Gathers customer pickup details from Checkout shipping details and merchant
 *    warehouse delivery address from the Seller profile.
 * 2. Weight Computation: Computes billable volumetric/dead weight (0.5 kg baseline per item, min 0.5 kg).
 * 3. Route Serviceability Check: Queries Shiprocket `checkCourierServiceability` between customer pincode
 *    and seller warehouse postal code.
 * 4. Reverse Order Creation: Dispatches reverse order payload via `createReturnOrder` or `createExchangeOrder`.
 * 5. AWB Assignment: Triggers `ensureShipmentFulfillment` to allocate reverse tracking AWB, transitioning
 *    RMA status to 'AWAITING_RECEIPT' (in transit).
 * 6. Resilient Error Handling: If route is unserviceable or API fails, logs an `integrationAlert`
 *    (`REVERSE_NOT_SERVICEABLE`) for administrative resolution without rolling back the approval.
 */
const scheduleReversePickup = async (returnId: string) => {
  try {
    const returnReq = await Return.findById(returnId);
    if (!returnReq) return;

    const order = await Checkout.findById(returnReq.orderId);
    if (!order) throw new Error('Order not found for return');

    const seller = await Seller.findById(returnReq.sellerId);
    if (!seller?.brand?.address) throw new Error('Seller pickup address not found');

    const customerPincode =
      order.shippingDetails?.pincode ||
      (order.shippingDetails.address.match(/\b\d{6}\b/) || [])[0];
    if (!customerPincode) throw new Error('Customer pincode not found for reverse pickup');

    const sellerPincode = seller.brand.address.postalCode;
    if (!sellerPincode) throw new Error('Seller pickup pincode not configured');

    const nameParts = order.shippingDetails.fullName.trim().split(' ');
    const firstName = nameParts[0] || order.shippingDetails.fullName;
    const lastName = nameParts.slice(1).join(' ') || '';

    const returnItems = returnReq.items.map((item) => {
      const orderItem = order.items.find((oi) => oi.productId === item.productId);
      return {
        name: orderItem?.name || 'Product',
        sku: item.productId,
        units: item.quantity,
        selling_price: orderItem?.price || 0,
        qc_enable: false,
      };
    });

    const totalWeight = Math.max(
      returnReq.items.reduce((sum, item) => sum + item.quantity * 0.5, 0),
      0.5
    );

    const serviceability = await checkCourierServiceability({
      pickup_postcode: customerPincode,
      delivery_postcode: sellerPincode,
      weight: totalWeight,
      cod: false,
    });
    const availableCouriers =
      serviceability?.data?.available_courier_companies || serviceability?.available_courier_companies || [];
    if (availableCouriers.length === 0) {
      const notServiceableError = new Error(
        `No courier is currently serviceable between pickup pincode ${customerPincode} and delivery pincode ${sellerPincode}`
      ) as Error & { notServiceable?: boolean };
      notServiceableError.notServiceable = true;
      throw notServiceableError;
    }

    const isExchange = returnReq.requestType === 'EXCHANGE';
    const reverseOrderPayload = {
      order_id: `${isExchange ? 'EXC' : 'RET'}-${returnReq._id?.toString().slice(-8)}`,
      order_date: new Date().toISOString().split('T')[0],
      channel_id: '',
      pickup_customer_name: firstName,
      pickup_last_name: lastName,
      pickup_address: order.shippingDetails.address,
      pickup_city: order.shippingDetails.city,
      pickup_state: order.shippingDetails.district || order.shippingDetails.city,
      pickup_country: order.shippingDetails.country || 'India',
      pickup_pincode: customerPincode,
      pickup_email: order.shippingDetails.email,
      pickup_phone: order.shippingDetails.phone,
      shipping_customer_name: seller.brand.address.companyName || seller.brand.name,
      shipping_address: seller.brand.address.streetAddress,
      shipping_city: seller.brand.address.city,
      shipping_state: seller.brand.address.state,
      shipping_country: 'India',
      shipping_pincode: sellerPincode,
      shipping_email: seller.userEmail,
      shipping_phone: seller.brand.phone,
      order_items: returnItems,
      payment_method: 'PREPAID',
      sub_total: returnReq.refundDetails?.amount || order.grandTotal,
      length: 15,
      breadth: 10,
      height: 5,
      weight: totalWeight,
    };

    const response = isExchange
      ? await createExchangeOrder(reverseOrderPayload)
      : await createReturnOrder(reverseOrderPayload);

    returnReq.shiprocketReturnResponse = response;
    if (response?.order_id) {
      returnReq.shiprocketReturnOrderId = response.order_id;
    }
    if (response?.shipment_id) {
      returnReq.shiprocketReturnShipmentId = response.shipment_id;
      const fulfillment = await ensureShipmentFulfillment(response.shipment_id, Boolean(response.awb_code));
      if (fulfillment.awbAssignResponse?.response?.data?.awb_code) {
        returnReq.reversePickupAwb = fulfillment.awbAssignResponse.response.data.awb_code;
      } else if (response.awb_code) {
        returnReq.reversePickupAwb = response.awb_code;
      }
    }

    if (response?.order_id) {
      returnReq.status = 'AWAITING_RECEIPT';
    }

    await returnReq.save();
  } catch (error) {
    logger.error('❌ Failed to schedule Shiprocket reverse pickup for return', returnId, error);
    await Return.findByIdAndUpdate(returnId, {
      shiprocketReturnError: {
        message: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
      },
    });

    const isNotServiceable = (error as { notServiceable?: boolean } | undefined)?.notServiceable === true;
    await recordIntegrationAlert({
      type: isNotServiceable ? 'REVERSE_NOT_SERVICEABLE' : 'OTHER',
      emailSubject: isNotServiceable
        ? 'Action needed: reverse pickup route not serviceable'
        : 'Action needed: reverse pickup scheduling failed',
      message: `${
        isNotServiceable ? 'No courier is serviceable for the reverse pickup route' : 'Scheduling the reverse pickup'
      } for return/exchange request ${returnId} failed: ${
        error instanceof Error ? error.message : 'Unknown error'
      }. The request remains at APPROVED with no reverse shipment created - arrange pickup manually or contact the customer.`,
    }).catch(() => undefined);
  }
};

/**
 * Dispatches branded responsive HTML notification emails for return and refund lifecycle milestones.
 */
const notifyReturnEmail = (event: string, to: string, subject: string, title: string, bodyHtml: string) => {
  NotificationDispatcher.notifyEmail({
    event,
    to,
    subject,
    html: emailShell(bodyHtml, { eyebrow: 'Returns & Refunds', title }),
  }).catch((err) => logger.error(`Return email (${event}) failed:`, err?.message));
};

/**
 * Dispatches automated WhatsApp template notifications informing customers of return status updates.
 */
const notifyReturnStatusWhatsApp = (event: string, phone: string, customerName: string, orderId: string, status: string, refundAmount: number, remarks: string) => {
  NotificationDispatcher.dispatch({
    event,
    channel: 'whatsapp',
    recipientContact: phone,
    templateId: 'return_refund_update',
    variables: {
      customerName,
      orderId: orderId.slice(-6),
      status,
      refundAmount: refundAmount.toFixed(2),
      remarks,
    },
  }).catch((err) => logger.error(`Return status WhatsApp (${event}) failed:`, err?.message));
};

export const ReturnRefundService = {

  /**
   * Creates a new Return Merchandise Authorization (RMA) ticket:
   * 1. Order Integrity Check: Verifies that the order exists and is eligible for returns.
   * 2. Item & Quantity Bounds: Confirms each requested item exists on the order and requested quantity
   *    does not exceed the original purchased count.
   * 3. Single-Vendor RMA Isolation: Enforces that all items in an RMA belong to the same merchant.
   *    Multi-vendor baskets require separate RMA filings per merchant for clear accounting.
   * 4. Lifecycle Initialization: Persists the ticket with status 'PENDING_SELLER_REVIEW'.
   * 5. Multi-Party Notification: Sends receipt acknowledgment to the buyer, inbox notification,
   *    and review alert email to the merchant.
   */
  createReturnRefundRequest: async (data: Partial<TRMARequest>) => {
    const order = await Checkout.findById(data.orderId);
    if (!order) throw new Error('Order not found');

    const requestedItems = Array.isArray(data.items) ? data.items : [];
    if (requestedItems.length === 0) {
      throw new Error('Select at least one item to return or exchange');
    }

    const matchedOrderItems = requestedItems.map((reqItem) => {
      const orderItem = order.items.find((oi) => oi.productId === reqItem.productId);
      if (!orderItem) {
        throw new Error(`Item ${reqItem.productId} was not found on this order`);
      }

      const requestedQty = reqItem.quantity || 1;
      if (!Number.isInteger(requestedQty) || requestedQty < 1) {
        throw new Error(`Requested quantity for ${reqItem.productId} must be a positive whole number`);
      }
      if (requestedQty > orderItem.quantity) {
        throw new Error(
          `Requested quantity for ${reqItem.productId} (${requestedQty}) exceeds the ordered quantity (${orderItem.quantity})`
        );
      }
      return orderItem;
    });

    const sellerEmails = new Set(matchedOrderItems.map((oi) => oi.sellerEmail).filter(Boolean));
    if (sellerEmails.size === 0) {
      throw new Error('Seller not found for the selected item(s)');
    }
    if (sellerEmails.size > 1) {
      throw new Error('Selected items belong to different sellers - submit a separate request per seller');
    }
    const sellerEmail = [...sellerEmails][0];

    const seller = await Seller.findOne({ userEmail: sellerEmail });
    if (!seller) throw new Error('Seller not found for this order');

    const items = requestedItems.map((reqItem) => ({
      productId: reqItem.productId,
      quantity: reqItem.quantity || 1,
      reason: data.reason || 'return_request',
      condition: reqItem.condition || 'used'
    }));

    const userId = data.userId || order.userId;

    const returnRequest = await Return.create({
      orderId: data.orderId,
      userId: userId,
      sellerId: seller._id,
      requestType: data.requestType === 'EXCHANGE' ? 'EXCHANGE' : 'RETURN',
      items: items,
      exchangeDetails: data.requestType === 'EXCHANGE' ? data.exchangeDetails : undefined,
      reason: data.reason,
      description: data.description,
      status: 'PENDING_SELLER_REVIEW'
    });

    const sellerUser = await User.findOne({ email: sellerEmail });
    if (sellerUser) {
      await NotificationService.createNotification({
        user: sellerUser._id.toString(),
        type: 'rma_update',
        message: `A return request has been filed for one of your orders`,
        link: '/dashboard/seller/orders'
      });
    }

    const buyer = await User.findById(userId);
    if (buyer?.email) {
      notifyReturnEmail(
        'return.created-buyer-ack',
        buyer.email,
        'We received your return request',
        'Return request received',
        `
          <p style="margin:0 0 16px;">Hi ${buyer.name}, we've received your return request and the seller will review it shortly.</p>
          ${statusPill('Pending Seller Review', 'pending')}
        `
      );
    }

    notifyReturnEmail(
      'return.created-seller-alert',
      sellerEmail,
      'New Return Request',
      'A return request needs your review',
      `
        <p style="margin:0 0 16px;">A customer has requested a return for one of your orders.</p>
        ${kvTable([['Reason', data.reason || 'N/A']])}
        <p style="margin:16px 0 0;">Please review this request from your seller dashboard.</p>
      `
    );

    return returnRequest;
  },

  /**
   * Processes the merchant's review verdict on an open RMA ticket:
   * 1. Authorization: Validates that the responding user owns the merchant profile assigned to the ticket.
   * 2. State Check: Ensures ticket is in 'PENDING_SELLER_REVIEW' to prevent conflicting decisions.
   * 3. Approval Flow: If APPROVED, marks status as 'APPROVED' and automatically schedules reverse pickup
   *    via Shiprocket to collect the goods from the customer.
   * 4. Rejection Flow: If REJECTED, marks status as 'REJECTED' with explanatory merchant feedback.
   * 5. Omnichannel Notification: Alerts the buyer via in-app notification, email, and WhatsApp.
   */
  sellerResponse: async (returnId: string, sellerId: string, decision: string, message?: string) => {
    const returnReq = await Return.findById(returnId);
    if (!returnReq) throw new Error('Return request not found');

    const user = await User.findById(sellerId);
    const seller = await Seller.findById(returnReq.sellerId);
    const sellerMatches = !!user && !!seller && seller.userEmail === user.email;

    if (!sellerMatches) throw new Error('Return request not found');
    if (returnReq.status !== 'PENDING_SELLER_REVIEW') {
      throw new Error(`This return request has already been decided (status: ${returnReq.status})`);
    }

    returnReq.sellerResponse = {
      decision: decision as NonNullable<TRMARequest['sellerResponse']>['decision'],
      message,
      respondedAt: new Date()
    };

    if (decision === 'APPROVED') {
      returnReq.status = 'APPROVED';
      await returnReq.save();

      await scheduleReversePickup(returnId);
    } else if (decision === 'REJECTED') {
      returnReq.status = 'REJECTED';
      await returnReq.save();
    }

    await NotificationService.createNotification({
      user: returnReq.userId,
      type: 'rma_update',
      message: `Your return request has been ${decision.toLowerCase()}`,
      link: `/order-history`
    });

    const isApprovedExchange = decision === 'APPROVED' && returnReq.requestType === 'EXCHANGE';
    const buyer = await User.findById(returnReq.userId);
    if (buyer?.email) {
      notifyReturnEmail(
        `return.seller-${decision.toLowerCase()}`,
        buyer.email,
        `${returnReq.requestType === 'EXCHANGE' ? 'Exchange' : 'Return'} Request ${decision === 'APPROVED' ? 'Approved' : 'Rejected'}`,
        `Your ${returnReq.requestType === 'EXCHANGE' ? 'exchange' : 'return'} was ${decision.toLowerCase()}`,
        `
          <p style="margin:0 0 16px;">Hi ${buyer.name}, the seller has responded to your ${returnReq.requestType === 'EXCHANGE' ? 'exchange' : 'return'} request.</p>
          ${statusPill(decision === 'APPROVED' ? 'Approved' : 'Rejected', decision === 'APPROVED' ? 'success' : 'danger')}
          ${decision === 'APPROVED' ? `<p style="margin:16px 0 0;">Our courier will pick up the item; your ${isApprovedExchange ? 'replacement' : 'refund'} will be arranged once we've received and inspected it.</p>` : ''}
          ${message ? `<p style="margin:16px 0 0;">${message}</p>` : ''}
        `
      );
    }

    if (buyer?.phone && decision === 'REJECTED') {
      notifyReturnStatusWhatsApp(
        'return.seller-rejected-whatsapp',
        buyer.phone,
        buyer.name,
        returnReq.orderId,
        'Rejected',
        0,
        message || 'Please contact support if you have questions.'
      );
    } else if (buyer?.phone && decision === 'APPROVED') {
      notifyReturnStatusWhatsApp(
        'return.seller-approved-whatsapp',
        buyer.phone,
        buyer.name,
        returnReq.orderId,
        isApprovedExchange ? 'Exchange Approved' : 'Return Approved',
        0,
        `Our courier will pick up the item; your ${isApprovedExchange ? 'replacement' : 'refund'} will be arranged once we've received and inspected it.`
      );
    }

    return returnReq;
  },

  /**
   * Applies an administrative arbitration override on a return or exchange ticket:
   * Enables marketplace customer support to intervene in disputed returns or overturn merchant rejections.
   * Schedules reverse courier pickup if approved and notifies both buyer and seller.
   */
  adminOverride: async (returnId: string, adminId: string, decision: string, message?: string) => {
    const returnReq = await Return.findById(returnId);
    if (!returnReq) throw new Error('Return request not found');
    if (returnReq.status === 'REFUND_PROCESSED' || returnReq.status === 'COMPLETED' || returnReq.adminOverride?.decision) {
      throw new Error(`This return request has already been overridden (status: ${returnReq.status})`);
    }

    returnReq.adminOverride = {
      decision: decision as NonNullable<TRMARequest['adminOverride']>['decision'],
      message,
      overriddenBy: adminId,
      overriddenAt: new Date()
    };

    const isApprovedExchange = decision === 'APPROVED' && returnReq.requestType === 'EXCHANGE';

    if (decision === 'APPROVED') {
      returnReq.status = 'APPROVED';
      await returnReq.save();

      await scheduleReversePickup(returnId);
    } else {
      returnReq.status = 'REJECTED';
      await returnReq.save();
    }

    const buyer = await User.findById(returnReq.userId);
    const seller = await Seller.findById(returnReq.sellerId);
    const decisionLabel = decision === 'APPROVED' ? 'Approved' : 'Rejected';
    const overrideBody = (audience: string) => `
      <p style="margin:0 0 16px;">${audience}, an admin has reviewed and overridden the decision on this return request.</p>
      ${statusPill(decisionLabel, decision === 'APPROVED' ? 'success' : 'danger')}
      ${decision === 'APPROVED' ? `<p style="margin:16px 0 0;">Our courier will pick up the item; the ${isApprovedExchange ? 'replacement' : 'refund'} will be arranged once we've received and inspected it.</p>` : ''}
      ${message ? `<p style="margin:16px 0 0;">${message}</p>` : ''}
    `;

    if (buyer?.email) {
      notifyReturnEmail(
        `return.admin-override-${decision.toLowerCase()}`,
        buyer.email,
        `Return Request ${decisionLabel} (Admin Review)`,
        `Your return was ${decisionLabel.toLowerCase()}`,
        overrideBody(`Hi ${buyer.name}`)
      );
    }
    if (seller?.userEmail) {
      notifyReturnEmail(
        `return.admin-override-seller-alert`,
        seller.userEmail,
        `Return Request ${decisionLabel} (Admin Review)`,
        `A return was ${decisionLabel.toLowerCase()} by admin`,
        overrideBody('An admin')
      );
    }

    if (buyer?.phone && decision === 'REJECTED') {
      notifyReturnStatusWhatsApp(
        'return.admin-override-rejected-whatsapp',
        buyer.phone,
        buyer.name,
        returnReq.orderId,
        'Rejected (Admin Review)',
        0,
        message || 'Please contact support if you have questions.'
      );
    } else if (buyer?.phone && decision === 'APPROVED') {
      notifyReturnStatusWhatsApp(
        'return.admin-override-approved-whatsapp',
        buyer.phone,
        buyer.name,
        returnReq.orderId,
        isApprovedExchange ? 'Exchange Approved (Admin Review)' : 'Return Approved (Admin Review)',
        0,
        `Our courier will pick up the item; your ${isApprovedExchange ? 'replacement' : 'refund'} will be arranged once we've received and inspected it.`
      );
    }

    return returnReq;
  },

  /**
   * Executes financial refund processing following an approved quality check:
   * 1. Refund Amount Calculation: Prorates item prices based on returned quantities.
   * 2. Gateway vs Manual Segregation:
   *    - Online Gateway (HDFC SmartGateway): Calls `PaymentService.refund` with an idempotent
   *      `unique_request_id` (`rf_<rmaId>`) to reverse funds directly to the customer's source account.
   *    - Cash on Delivery (COD): Online reversal is impossible; creates a manual pending record and
   *      fires an urgent email alert to platform administrators to issue a direct bank transfer.
   * 3. Audit Logging: Records refund amount, method, and transaction ID in `returnReq.refundDetails`.
   * 4. Lifecycle Finalization: Transitions status to 'REFUND_PROCESSED'.
   * 5. Customer Notification: Sends payment completion alerts via in-app message, email, and WhatsApp.
   */
  processRefund: async (returnId: string) => {
    const returnReq = await Return.findById(returnId);
    if (!returnReq) throw new Error('Return request not found');

    const order = await Checkout.findById(returnReq.orderId);
    if (!order) throw new Error('Order not found');

    const returnedQtyByProduct = new Map<string, number>();
    for (const i of returnReq.items || []) {
      const pid = i.productId?.toString();
      if (pid) returnedQtyByProduct.set(pid, (returnedQtyByProduct.get(pid) || 0) + i.quantity);
    }
    const refundAmount = returnedQtyByProduct.size > 0
      ? order.items.reduce((sum: number, item) => {
          const returnedQty = returnedQtyByProduct.get(item.productId?.toString()) || 0;
          return sum + item.price * Math.min(returnedQty, item.quantity);
        }, 0)
      : order.grandTotal;

    const gatewayOrderId = order.gatewayOrderId || order.transactionId;
    const isGatewayPayment = order.paymentMethod === 'hdfc' && !!gatewayOrderId;

    let transactionId: string;
    let method: 'WALLET' | 'ORIGINAL_PAYMENT';
    let statusForEmail: 'processed' | 'pending-manual';

    if (isGatewayPayment) {

      const uniqueRequestId = `rf_${String(returnReq._id).slice(-16)}`;
      const refundResult = await PaymentService.refund({
        order_id: gatewayOrderId,
        amount: refundAmount,
        unique_request_id: uniqueRequestId,
      });

      if (!refundResult.success) {

        throw new Error(`Gateway refund failed: ${refundResult.error || 'unknown error'}`);
      }

      transactionId = refundResult.refundId || uniqueRequestId;
      method = 'ORIGINAL_PAYMENT';
      statusForEmail = 'processed';
    } else {

      transactionId = `MANUAL_${String(returnReq._id).slice(-10)}`;
      method = 'WALLET';
      statusForEmail = 'pending-manual';

      NotificationDispatcher.notifyEmail({
        event: 'system.manual-refund-needed',
        to: appConfig.admin_email,
        subject: 'Action needed: manual refund for COD return',
        html: emailShell(
          `
            <p style="margin:0 0 16px;">A COD return was approved and needs a manual bank transfer refund — there is no online payment to reverse automatically.</p>
            <p style="margin:0;font-size:13px;color:#7A7168;">Return ID: ${returnReq._id} · Order ID: ${order._id} · Amount: ₹${refundAmount}</p>
          `,
          { eyebrow: 'Action Needed', title: 'Manual refund required' }
        ),
      }).catch((err) => logger.error('Manual refund admin alert failed:', err?.message));
    }

    returnReq.refundDetails = {
      amount: refundAmount,
      method,
      processedAt: new Date(),
      transactionId,
    };

    returnReq.status = 'REFUND_PROCESSED';
    await returnReq.save();

    await NotificationService.createNotification({
      user: returnReq.userId,
      type: 'refund_processed',
      message: statusForEmail === 'processed'
        ? `Refund of ₹${refundAmount} has been processed`
        : `Refund of ₹${refundAmount} is being processed and will reach you via bank transfer`,
      link: `/order-history`
    });

    const buyer = await User.findById(returnReq.userId);
    if (buyer?.email) {
      notifyReturnEmail(
        'return.refund-processed',
        buyer.email,
        statusForEmail === 'processed' ? 'Your Refund Has Been Processed' : 'Your Refund Is Being Processed',
        statusForEmail === 'processed' ? 'Refund processed' : 'Refund pending manual transfer',
        `
          <p style="margin:0 0 16px;">Hi ${buyer.name}, ${statusForEmail === 'processed' ? 'your refund has been processed.' : 'your refund is being processed and will reach you via bank transfer within a few business days.'}</p>
          ${kvTable([
            ['Amount', `₹${refundAmount.toFixed(2)}`],
            ['Method', returnReq.refundDetails.method || 'N/A'],
            ['Transaction ID', returnReq.refundDetails.transactionId || 'N/A'],
          ])}
        `
      );
    }
    if (buyer?.phone) {
      notifyReturnStatusWhatsApp(
        'return.refund-processed-whatsapp',
        buyer.phone,
        buyer.name,
        order._id.toString(),
        statusForEmail === 'processed' ? 'Refund Processed' : 'Refund Pending (Bank Transfer)',
        refundAmount,
        statusForEmail === 'processed'
          ? `Processed to your original payment method. Txn: ${returnReq.refundDetails.transactionId || 'N/A'}`
          : 'Will reach you via bank transfer within a few business days.'
      );
    }

    return returnReq;
  },

  /**
   * Reverse logistics lifecycle callback triggered when courier tracking confirms delivery at the seller warehouse:
   * Transitions status from 'AWAITING_RECEIPT' to 'QC_PENDING' and dispatches alerts to prompt inspection.
   */
  handleReverseShipmentDelivered: async (returnId: string) => {

    const returnReq = await Return.findOneAndUpdate(
      { _id: returnId, status: 'AWAITING_RECEIPT' },
      { status: 'QC_PENDING' },
      { new: true }
    );
    if (!returnReq) return;

    const seller = await Seller.findById(returnReq.sellerId);
    if (seller?.userEmail) {
      notifyReturnEmail(
        'return.reverse-delivered-seller-alert',
        seller.userEmail,
        'Action needed: quality check',
        'A returned item has arrived - please complete quality check',
        `
          <p style="margin:0 0 16px;">The item for ${returnReq.requestType === 'EXCHANGE' ? 'an exchange' : 'a return'} request has been delivered back to you.</p>
          <p style="margin:0;">Please inspect it and record a pass/fail quality-check decision from your seller dashboard.</p>
        `
      );
      const sellerUser = await User.findOne({ email: seller.userEmail });
      if (sellerUser) {
        await NotificationService.createNotification({
          user: sellerUser._id.toString(),
          type: 'rma_update',
          message: 'A returned item has arrived - quality check needed',
          link: '/dashboard/seller/return'
        });
      }
    }

    const buyer = await User.findById(returnReq.userId);
    if (buyer?.email) {
      notifyReturnEmail(
        'return.reverse-delivered-buyer-ack',
        buyer.email,
        'Your item has been received',
        'Item received - quality check in progress',
        `
          <p style="margin:0 0 16px;">Hi ${buyer.name}, the seller has received your returned item and is completing a quality check before your ${returnReq.requestType === 'EXCHANGE' ? 'replacement' : 'refund'} is arranged.</p>
        `
      );
    }
  },

  /**
   * Records the warehouse physical inspection verdict following receipt of returned goods:
   * 1. State Validation: Ensures ticket is in 'QC_PENDING' or 'AWAITING_RECEIPT'.
   * 2. Failed Inspection (FAIL): Sets status to 'QC_REJECTED', logs an integration alert for dispute tracking,
   *    and notifies the customer that no refund will be issued with findings notes.
   * 3. Passed Exchange (PASS & EXCHANGE): Sets status to 'COMPLETED' and triggers replacement confirmation.
   * 4. Passed Return (PASS & RETURN): Dispatches automated payment refund processing via `processRefund`.
   */
  qcDecision: async (
    returnId: string,
    actorId: string,
    actorRole: 'seller' | 'admin',
    decision: string,
    notes?: string
  ) => {
    const returnReq = await Return.findById(returnId);
    if (!returnReq) throw new Error('Return request not found');

    if (actorRole === 'seller') {
      const user = await User.findById(actorId);
      const seller = await Seller.findById(returnReq.sellerId);
      const sellerMatches = !!user && !!seller && seller.userEmail === user.email;
      if (!sellerMatches) throw new Error('Return request not found');
    }

    if (returnReq.status !== 'QC_PENDING' && returnReq.status !== 'AWAITING_RECEIPT') {
      throw new Error(`Quality check is not applicable for this request (status: ${returnReq.status})`);
    }
    if (decision !== 'PASS' && decision !== 'FAIL') {
      throw new Error('Decision must be PASS or FAIL');
    }

    returnReq.qcDecision = {
      decision: decision as 'PASS' | 'FAIL',
      notes,
      decidedBy: actorId,
      decidedByRole: actorRole,
      decidedAt: new Date(),
    };

    await returnReq.save();

    const isExchange = returnReq.requestType === 'EXCHANGE';

    if (decision === 'FAIL') {
      returnReq.status = 'QC_REJECTED';
      await returnReq.save();

      const buyer = await User.findById(returnReq.userId);
      const seller = await Seller.findById(returnReq.sellerId);

      if (buyer?.email) {
        notifyReturnEmail(
          'return.qc-rejected-buyer',
          buyer.email,
          'Update on your return/exchange',
          'Quality check did not pass',
          `
            <p style="margin:0 0 16px;">Hi ${buyer.name}, the item you sent back did not pass our quality check${notes ? `: ${notes}` : '.'}</p>
            <p style="margin:0;">No refund or replacement will be issued for this request. Contact support if you believe this is incorrect.</p>
          `
        );
      }
      if (buyer?.phone) {
        notifyReturnStatusWhatsApp(
          'return.qc-rejected-whatsapp',
          buyer.phone,
          buyer.name,
          returnReq.orderId,
          'Rejected After Inspection',
          0,
          notes || 'Please contact support if you have questions.'
        );
      }
      if (seller?.userEmail) {
        notifyReturnEmail(
          'return.qc-rejected-seller-ack',
          seller.userEmail,
          'Quality check recorded',
          'Quality check: rejected',
          `<p style="margin:0;">Your quality-check decision (rejected) for ${returnReq.requestType.toLowerCase()} request ${returnId} has been recorded.</p>`
        );
      }

      await recordIntegrationAlert({
        type: 'QC_FAILED',
        orderId: returnReq.orderId,
        sellerEmail: seller?.userEmail,
        emailSubject: 'Return/exchange rejected at quality check',
        message: `Quality check failed for ${returnReq.requestType} request ${returnId} (order ${returnReq.orderId}), decided by ${actorRole} ${actorId}${notes ? `: ${notes}` : ''}. No refund/replacement issued - review for correctness.`,
      });

      return returnReq;
    }

    if (isExchange) {
      returnReq.status = 'COMPLETED';
      await returnReq.save();

      const buyer = await User.findById(returnReq.userId);
      if (buyer?.email) {
        notifyReturnEmail(
          'return.qc-passed-exchange-buyer',
          buyer.email,
          'Your exchange is confirmed',
          'Quality check passed - replacement confirmed',
          `<p style="margin:0;">Hi ${buyer.name}, your returned item passed quality check and your replacement is confirmed.</p>`
        );
      }
      if (buyer?.phone) {
        notifyReturnStatusWhatsApp(
          'return.qc-passed-exchange-whatsapp',
          buyer.phone,
          buyer.name,
          returnReq.orderId,
          'Replacement Confirmed',
          0,
          'Your replacement has been confirmed after a successful quality check.'
        );
      }
      return returnReq;
    }

    return ReturnRefundService.processRefund(returnId);
  },

  /**
   * Retrieves return and exchange records matching the given filter criteria,
   * sorted in reverse chronological order and populated with seller profile details.
   */
  getReturnRefundRequests: async (filters: Record<string, unknown> = {}) => {
    return Return.find(filters).sort({ createdAt: -1 }).populate('sellerId', 'userEmail brand.name');
  },

  /**
   * Fetches an individual return request by its MongoDB ID with populated merchant profile details.
   */
  getReturnRefundById: async (returnId: string) => {
    return Return.findById(returnId).populate('sellerId', 'userEmail brand.name');
  },

  /**
   * Diagnostic service querying real-time payment gateway refund reconciliation status
   * directly from HDFC SmartGateway / Juspay for online orders.
   */
  getGatewayRefundStatus: async (returnId: string) => {
    const returnReq = await Return.findById(returnId);
    if (!returnReq) throw new Error('Return request not found');

    const order = await Checkout.findById(returnReq.orderId);
    if (!order) throw new Error('Order not found');

    const gatewayOrderId = order.gatewayOrderId || order.transactionId;
    const isGatewayPayment = order.paymentMethod === 'hdfc' && !!gatewayOrderId;
    const uniqueRequestId = `rf_${String(returnReq._id).slice(-16)}`;

    if (!isGatewayPayment) {
      return {
        isGatewayPayment: false,
        message: 'This order was paid via COD (or another non-gateway method) - refund is a manual bank transfer, not a gateway call.',
      };
    }

    const result = await PaymentService.getPendingRefunds(gatewayOrderId);
    if (!result.success) {
      return { isGatewayPayment: true, gatewayOrderId, uniqueRequestId, error: result.error };
    }

    const thisAttempt = result.pending.find((r: GatewayRefundEntry) => r.unique_request_id === uniqueRequestId);

    return {
      isGatewayPayment: true,
      gatewayOrderId,
      uniqueRequestId,
      maximumEligibleRefundAmount: result.maximumEligibleRefundAmount,
      thisAttempt: thisAttempt || null,
      allPendingRefunds: result.pending,
    };
  },
};

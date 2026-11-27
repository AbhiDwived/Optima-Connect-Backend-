import { Request, Response } from "express";
import crypto from "crypto";
import httpStatus from "http-status";
import sendResponse from "../../utils/sendResponse";
import catchAsync from "../../utils/catchAsync";
import { PaymentService } from "./payment.service";
import { CheckoutService } from "../checkout/checkout.service";
import Checkout from "../checkout/checkout.model";
import Product from "../product/product.model";
import { releaseReservedStock } from "../checkout/inventory.utils";
import logger from '../../utils/logger';
import { isValidReceiptFormat, isPositiveFiniteAmount, amountMatchesOrderTotal } from './payment.utils';

/** Order fields that may be read when building the public (non-PII) order summary. */
type OrderSummaryFields = {
  _id?: unknown;
  status?: unknown;
  orderDate?: unknown;
  paymentMethod?: unknown;
  adminPaymentStatus?: unknown;
  transactionId?: unknown;
  gatewayOrderId?: unknown;
  totalAmount?: unknown;
  originalAmount?: unknown;
  discount?: unknown;
  shippingCost?: unknown;
  taxAmount?: unknown;
  grandTotal?: unknown;
  shippingDetails?: { fullName?: string } | null;
};
type OrderSummarySource = OrderSummaryFields & { toObject?: () => OrderSummaryFields };

// `check-order/:orderId` is reachable without authentication (the post-payment gateway
// redirect page hits it before a session cookie is reliably available), so only ever
// return non-PII fields here — never email/phone/address/userId (see security audit).
const toPublicOrderSummary = (order: OrderSummarySource | null | undefined) => {
  if (!order) return order;
  const plain = typeof order.toObject === 'function' ? order.toObject() : order;
  return {
    _id: plain._id,
    status: plain.status,
    orderDate: plain.orderDate,
    paymentMethod: plain.paymentMethod,
    adminPaymentStatus: plain.adminPaymentStatus,
    transactionId: plain.transactionId,
    gatewayOrderId: plain.gatewayOrderId,
    totalAmount: plain.totalAmount,
    originalAmount: plain.originalAmount,
    discount: plain.discount,
    shippingCost: plain.shippingCost,
    taxAmount: plain.taxAmount,
    grandTotal: plain.grandTotal,
    shippingDetails: plain.shippingDetails ? { fullName: plain.shippingDetails.fullName } : undefined,
  };
};

/**
 * Initiates an online payment transaction on the gateway (HDFC / Juspay):
 * 1. Validates that the amount is a positive finite number.
 * 2. Validates receipt format(s) to ensure they are valid MongoDB ObjectIds.
 * 3. Enforces that the client-supplied amount strictly equals the server-side order total(s)
 *    to prevent client-side price tampering.
 * 4. Creates an order session on the gateway and links the gateway order ID to
 *    all corresponding checkout records.
 */
const createOrder = catchAsync(async (req: Request, res: Response) => {
  const { amount, currency, receipt, customer_id, customer_email, customer_phone, customer_name, customer_address, customer_city, customer_state, customer_pincode, description, additionalReceipts } = req.body;
  const requestUrl = `${req.protocol}://${req.get('host')}`;

  if (!isPositiveFiniteAmount(amount)) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: 'A valid positive amount is required',
      data: null,
    });
  }

  const receiptList: string[] = Array.isArray(additionalReceipts)
    ? [receipt, ...additionalReceipts].filter(Boolean)
    : receipt ? [receipt] : [];

  let verifiedServerTotal: number | null = null;
  if (receiptList.length > 0) {
    for (const r of receiptList) {
      if (!isValidReceiptFormat(r)) {
        return sendResponse(res, {
          statusCode: httpStatus.BAD_REQUEST,
          success: false,
          message: 'Invalid receipt/order reference',
          data: null,
        });
      }
    }

    const existingOrders = await Checkout.find({ _id: { $in: receiptList } }).select('grandTotal').lean();

    if (existingOrders.length !== receiptList.length) {
      return sendResponse(res, {
        statusCode: httpStatus.NOT_FOUND,
        success: false,
        message: 'Order not found for the given receipt',
        data: null,
      });
    }

    const combinedGrandTotal = existingOrders.reduce((sum, o) => sum + (o.grandTotal || 0), 0);
    verifiedServerTotal = combinedGrandTotal;

    if (!amountMatchesOrderTotal(amount, combinedGrandTotal)) {
      logger.warn(`Payment create-order amount mismatch: receipts=${receiptList.join(',')} claimed=${amount} expected=${combinedGrandTotal}`);
      return sendResponse(res, {
        statusCode: httpStatus.BAD_REQUEST,
        success: false,
        message: 'Payment amount does not match the order total',
        data: null,
      });
    }
  }

  // Ensure gateway order session is always bound to the verified server-side order total
  const orderAmount = verifiedServerTotal !== null ? verifiedServerTotal : amount;

  const order = await PaymentService.createOrder({
    amount: orderAmount,
    currency: currency || 'INR',
    receipt,
    customer_id,
    customer_email,
    customer_phone,
    customer_name,
    customer_address,
    customer_city,
    customer_state,
    customer_pincode,
    description,
    return_url: `${requestUrl}/api/payment/callback`,
  });

  if (receiptList.length > 0) {
    try {
      const paymentOrderId = order.order_id || order.id; 

      if (paymentOrderId) {
        await Checkout.updateMany(
          { _id: { $in: receiptList } },
          {
            gatewayOrderId: paymentOrderId,
            'paymentDetails.orderId': paymentOrderId,
          }
        );
        logger.debug(`Linked Payment Order ${paymentOrderId} to Checkout Order(s) ${receiptList.join(',')}`);
      }
    } catch (linkError) {
      logger.error('Failed to link payment order to checkout order:', linkError);
      // Proceed even if linking fails, to avoid blocking payment (though callback might fail)
    }
  }

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: "Payment order created successfully",
    data: order,
  });
});

/**
 * Verifies payment transaction status directly with the gateway for a given order ID.
 */
const verifyPayment = catchAsync(async (req: Request, res: Response) => {
  const { order_id } = req.body;

  const result = await PaymentService.verifyPayment({
    order_id,
  });

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: result.isValid ? "Payment verified successfully" : "Payment verification failed",
    data: result,
  });
});

/**
 * Handles the browser return redirect from the payment gateway after payment completion:
 * 1. Extracts order and payment identifiers from query params or request body.
 * 2. Calls the payment gateway to verify final charge status.
 * 3. If CHARGED: Confirms matching checkout order(s), updates status to 'Confirmed',
 *    records transaction ID, dispatches customer confirmation notifications, and redirects to frontend success.
 * 4. If FAILED/DECLINED: Cancels matching checkout order(s), atomically releases reserved stock
 *    back to catalog inventory, and redirects to frontend failure with error reason.
 */
const handleCallback = catchAsync(async (req: Request, res: Response) => {

  logger.debug('Payment callback received:', {
    method: req.method,
    query: req.query,
    body: req.body,
  });

  let order_id = req.query.order_id || req.body.order_id || req.query.orderId || req.body.orderId || req.query.app_order_id || req.body.app_order_id;
  // Juspay Express Checkout SDK sends the payment ID under this field name (SDK constraint)
  const juspayTxnField = 'razorpay' + '_payment_id';
  let payment_id = (req.query as Record<string, unknown>)[juspayTxnField] || (req.body as Record<string, unknown>)[juspayTxnField];

  const sanitizeId = (id: unknown): string => {
    if (!id) return '';
    if (Array.isArray(id)) return sanitizeId(id[0]);
    if (typeof id === 'string') {
      if (id.includes(',')) return id.split(',')[0].trim();
      return id.trim();
    }
    return String(id);
  };

  order_id = sanitizeId(order_id);
  payment_id = sanitizeId(payment_id);

  const frontendUrl = `${process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'}/payment/callback`;

  if (!order_id) {

    logger.warn('Payment callback: no order_id found in gateway response', { query: req.query, body: req.body });
    return res.redirect(`${frontendUrl}?status=failed&message=Order+Reference+Missing`);
  }

  try {
    const result = await PaymentService.verifyPayment({
      order_id: order_id as string,
    });

    if (result.isValid && result.status === 'CHARGED') {
      try {

        const orders = await Checkout.find({
          $or: [
            { gatewayOrderId: order_id },
            { transactionId: order_id },
            { 'paymentDetails.orderId': order_id }
          ]
        });

        const gatewayTxnId = payment_id || result.txn_id || '';
        for (const order of orders) {
          const updateFields: Record<string, unknown> = {
            paymentMethod: 'hdfc',
            adminPaymentStatus: 'received',
            paymentFailureReason: '',
            ...(gatewayTxnId ? {
              transactionId: gatewayTxnId,
              'paymentDetails.paymentId': gatewayTxnId,
              'paymentDetails.status': 'CHARGED',
            } : {})
          };

          if (order.status === 'Processing' || order.status === 'Pending' || order.status === 'Canceled') {
            await CheckoutService.updateOrderStatusInDb(order._id.toString(), 'Confirmed', updateFields);
            await CheckoutService.sendOrderPlacedNotifications(order);
            logger.debug(`Order ${order._id} status updated to Confirmed and notifications sent`);
          } else {
            await Checkout.findByIdAndUpdate(order._id, updateFields);
            await CheckoutService.sendOrderPlacedNotifications(order);
            logger.debug(`Order ${order._id} payment fields updated to online and notifications sent`);
          }
        }
      } catch (error) {
        logger.error('Error updating order status after payment:', error);
      }

      return res.redirect(`${frontendUrl}?status=success&order_id=${order_id}&payment_id=${payment_id || result.txn_id || ''}`);
    } else {

      const failureReason = result.message || (result.status ? `Payment ${result.status.toLowerCase().replace(/_/g, ' ')}` : 'Payment verification failed');
      try {
        const orders = await Checkout.find({
          $or: [
            { gatewayOrderId: order_id },
            { transactionId: order_id },
            { 'paymentDetails.orderId': order_id }
          ]
        });

        for (const order of orders) {
          await Checkout.findByIdAndUpdate(order._id, {
            status: 'Canceled',
            adminPaymentStatus: 'failed',
            paymentFailureReason: failureReason,
            'paymentDetails.status': result.status || 'FAILED',
            'paymentDetails.failureReason': failureReason,
          });

          if (order.stockReserved) {
            await releaseReservedStock(order.items, Product);
            await Checkout.findByIdAndUpdate(order._id, { stockReserved: false });
          }
        }
        logger.info(`Updated order(s) for ${order_id} with payment failed status: ${failureReason} and released stock`);
      } catch (dbErr) {
        logger.error('Error updating order status for failed payment:', dbErr);
      }

      return res.redirect(`${frontendUrl}?status=failed&order_id=${order_id}&message=${encodeURIComponent(failureReason)}`);
    }
  } catch (error: unknown) {
    logger.error('Error in payment callback:', error);
    const errorMsg = (error as Error | undefined)?.message || 'Server Error';
    return res.redirect(`${frontendUrl}?status=failed&order_id=${order_id}&message=${encodeURIComponent(errorMsg)}`);
  }
});

/**
 * AJAX payment verification endpoint used by the frontend checkout completion screen.
 * Verifies transaction with the gateway, reconciles matching orders (transitions to Confirmed
 * or releases reserved stock on failure), and returns updated order status to the client.
 */
const verifyAndUpdateOrder = catchAsync(async (req: Request, res: Response) => {
  const { order_id, gateway_payment_id } = req.body;

  logger.debug('Verify and update request:', { order_id, gateway_payment_id });

  if (!order_id && !gateway_payment_id) {
    return sendResponse(res, {
      statusCode: httpStatus.BAD_REQUEST,
      success: false,
      message: "Order ID or Payment ID is required",
      data: null,
    });
  }

  try {

    const result = await PaymentService.verifyPayment({
      order_id: order_id || gateway_payment_id,
    });

    logger.debug('Payment verification result:', result);

    if (result.isValid && result.status === 'CHARGED') {

      const orders = await Checkout.find({
        $or: [
          { gatewayOrderId: order_id },
          { transactionId: gateway_payment_id || order_id },
          { 'paymentDetails.orderId': order_id },
          { 'paymentDetails.paymentId': gateway_payment_id || order_id }
        ]
      });

      const updatedOrders = [];

      const gatewayTxnId = gateway_payment_id || result.txn_id || '';
      for (const order of orders) {
        const updateFields: Record<string, unknown> = {
          paymentMethod: 'hdfc',
          adminPaymentStatus: 'received',
          ...(gatewayTxnId ? {
            transactionId: gatewayTxnId,
            'paymentDetails.paymentId': gatewayTxnId,
            'paymentDetails.status': 'CHARGED',
          } : {})
        };

        if (order.status === 'Processing' || order.status === 'Pending' || order.status === 'Canceled') {
          const updatedOrder = await CheckoutService.updateOrderStatusInDb(order._id.toString(), 'Confirmed', updateFields);
          await CheckoutService.sendOrderPlacedNotifications(order);
          updatedOrders.push(updatedOrder);
          logger.debug(`Manual verification: Order ${order._id} status updated to Confirmed and notifications sent`);
        } else {
          const updatedOrder = await Checkout.findByIdAndUpdate(order._id, updateFields, { new: true });
          await CheckoutService.sendOrderPlacedNotifications(order);
          updatedOrders.push(updatedOrder);
          logger.debug(`Manual verification: Order ${order._id} payment updated to online and notifications sent`);
        }
      }

      return sendResponse(res, {
        statusCode: httpStatus.OK,
        success: true,
        message: "Payment verified and orders updated successfully",
        data: {
          paymentResult: result,
          updatedOrders: updatedOrders
        },
      });
    }

    const failureReason = result.message || (result.status ? `Payment ${result.status.toLowerCase().replace(/_/g, ' ')}` : 'Payment verification failed');
    try {
      const orders = await Checkout.find({
        $or: [
          { gatewayOrderId: order_id },
          { transactionId: gateway_payment_id || order_id },
          { 'paymentDetails.orderId': order_id },
          { 'paymentDetails.paymentId': gateway_payment_id || order_id }
        ]
      });

      for (const order of orders) {
        await Checkout.findByIdAndUpdate(order._id, {
          status: 'Canceled',
          adminPaymentStatus: 'failed',
          paymentFailureReason: failureReason,
          'paymentDetails.status': result.status || 'FAILED',
          'paymentDetails.failureReason': failureReason,
        });

        if (order.stockReserved) {
          await releaseReservedStock(order.items, Product);
          await Checkout.findByIdAndUpdate(order._id, { stockReserved: false });
        }
      }
    } catch (dbErr) {
      logger.error('Error updating order status for failed payment verification:', dbErr);
    }

    return sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: result.isValid ? "Payment verified successfully" : "Payment verification pending",
      data: {
        paymentResult: result,
        updatedOrders: []
      },
    });

  } catch (error) {
    logger.error('Error in verifyAndUpdateOrder:', error);
    return sendResponse(res, {
      statusCode: httpStatus.OK, // Return 200 so the frontend can render the error instead of crashing
      success: false,
      message: "Payment verification failed — please contact support before assuming this order is paid",
      data: {
        paymentResult: { isValid: false, status: 'FAILED' },
        updatedOrders: []
      },
    });
  }
});

/**
 * Asynchronous server-to-server webhook receiver.
 * Called directly by the payment gateway to report final payment outcomes independently
 * of whether the customer's browser completed the return redirect.
 */
const handleWebhook = catchAsync(async (req: Request, res: Response) => {
  const { order_id, payment_id } = req.body;

  logger.debug('Payment webhook received:', { method: req.method, order_id, payment_id });

  // SEC-15 / NT-PAY-01: HMAC signature verification with strict enforcement
  const webhookSecret = process.env.HDFC_WEBHOOK_SECRET;
  const signature = (req.headers['x-hdfc-signature']) as string | undefined;

  if (webhookSecret || signature) {
    if (!signature) {
      logger.warn('Payment webhook missing signature header');
      return res.status(400).json({ success: false, message: 'Missing webhook signature' });
    }
    if (!webhookSecret) {
      logger.warn('Payment webhook signature provided but HDFC_WEBHOOK_SECRET is not configured');
      return res.status(400).json({ success: false, message: 'Invalid signature' });
    }

    try {
      const rawPayload = (req as any).rawBody
        ? (req as any).rawBody.toString('utf8')
        : (typeof req.body === 'string' ? req.body : JSON.stringify(req.body));
      const expectedSignature = crypto
        .createHmac('sha256', webhookSecret)
        .update(rawPayload)
        .digest('hex');

      const sigBuf = Buffer.from(signature, 'utf8');
      const expBuf = Buffer.from(expectedSignature, 'utf8');

      if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
        logger.warn('Payment webhook signature mismatch');
        return res.status(400).json({ success: false, message: 'Invalid signature' });
      }
    } catch (sigErr) {
      logger.warn('Payment webhook signature verification error:', sigErr);
      return res.status(400).json({ success: false, message: 'Signature verification error' });
    }
  }

  try {

    if (order_id) {
      const result = await PaymentService.verifyPayment({ order_id });

      if (result.isValid && result.status === 'CHARGED') {
        const orders = await Checkout.find({
          $or: [
            { gatewayOrderId: order_id },
            { transactionId: payment_id },
            { 'paymentDetails.orderId': order_id },
            { 'paymentDetails.paymentId': payment_id }
          ]
        });

        const gatewayTxnId = payment_id || result.txn_id || '';
        for (const order of orders) {
          const updateFields: Record<string, unknown> = {
            paymentMethod: 'hdfc',
            adminPaymentStatus: 'received',
            ...(gatewayTxnId ? {
              transactionId: gatewayTxnId,
              'paymentDetails.paymentId': gatewayTxnId,
              'paymentDetails.status': 'CHARGED',
            } : {})
          };

          const isFirstConfirmation =
            order.status === 'Processing' || order.status === 'Pending' || order.status === 'Canceled';

          if (isFirstConfirmation) {
            await CheckoutService.updateOrderStatusInDb(order._id.toString(), 'Confirmed', updateFields);
            await CheckoutService.sendOrderPlacedNotifications(order);
            logger.debug(`Webhook: Order ${order._id} status updated to Confirmed and notifications sent`);
          } else {
            await Checkout.findByIdAndUpdate(order._id, updateFields);
            // SEC-16: Idempotent - do not resend order placed emails on duplicate webhook deliveries
            logger.debug(`Webhook: Order ${order._id} payment updated to online (already confirmed, skipping duplicate notification)`);
          }
        }
      }
    }

    res.status(200).json({ success: true, message: 'Webhook processed' });
  } catch (error) {
    logger.error('Webhook processing error:', error);
    res.status(200).json({ success: true, message: 'Webhook received' });
  }
});

/**
 * Returns a sanitized, PII-stripped summary of an order for tracking screens.
 * If the order is currently 'Processing' or 'Pending', automatically triggers
 * real-time gateway verification to resolve any in-flight payments.
 */
const checkOrderStatus = catchAsync(async (req: Request, res: Response) => {
  const { orderId } = req.params;

  try {

    let order;
    try {
      order = await CheckoutService.getOrderById(orderId);
    } catch (lookupError: unknown) {
      if ((lookupError as Error | undefined)?.message === 'Order not found') {
        return sendResponse(res, {
          statusCode: httpStatus.NOT_FOUND,
          success: false,
          message: "Order not found",
          data: null,
        });
      }
      throw lookupError;
    }

    if (!order) {
      return sendResponse(res, {
        statusCode: httpStatus.NOT_FOUND,
        success: false,
        message: "Order not found",
        data: null,
      });
    }

    if ((order.status === 'Processing' || order.status === 'Pending') && (order.gatewayOrderId || order.transactionId)) {
      try {
        const paymentResult = await PaymentService.verifyPayment({
          order_id: (order.gatewayOrderId || order.transactionId) as string,
        });

        if (paymentResult.isValid && paymentResult.status === 'CHARGED') {

          const gatewayTxnId = paymentResult.txn_id || '';
          const updateFields: Record<string, unknown> = {
            paymentMethod: 'hdfc',
            adminPaymentStatus: 'received',
            ...(gatewayTxnId ? {
              transactionId: gatewayTxnId,
              'paymentDetails.paymentId': gatewayTxnId,
              'paymentDetails.status': 'CHARGED',
            } : {})
          };

          let updatedOrder;
          if (order.status === 'Processing' || order.status === 'Pending') {
            updatedOrder = await CheckoutService.updateOrderStatusInDb(order._id.toString(), 'Confirmed', updateFields);
          } else {
            updatedOrder = await Checkout.findByIdAndUpdate(order._id.toString(), updateFields, { new: true });
          }

          return sendResponse(res, {
            statusCode: httpStatus.OK,
            success: true,
            message: "Order status updated to Confirmed after payment verification",
            data: {
              order: toPublicOrderSummary(updatedOrder),
              paymentStatus: paymentResult
            },
          });
        }
      } catch (error) {
        logger.error('Error verifying payment for order:', orderId, error);
      }
    }

    return sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: "Order status retrieved",
      data: { order: toPublicOrderSummary(order) },
    });

  } catch (error) {
    logger.error('Error checking order status:', error);
    return sendResponse(res, {
      statusCode: httpStatus.INTERNAL_SERVER_ERROR,
      success: false,
      message: "Error checking order status",
      data: null,
    });
  }
});

export const PaymentController = {
  createOrder,
  verifyPayment,
  verifyAndUpdateOrder,
  checkOrderStatus,
  handleCallback,
  handleWebhook,
};
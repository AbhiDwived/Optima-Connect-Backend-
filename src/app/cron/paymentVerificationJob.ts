import cron from 'node-cron';
import Checkout from '../modules/checkout/checkout.model';
import Product from '../modules/product/product.model';
import { releaseReservedStock } from '../modules/checkout/inventory.utils';
import { PaymentService } from '../modules/payment/payment.service';
import { NotificationDispatcher } from '../notifications/notificationService';
import { sendSMS } from '../utils/otp';
import { sendWhatsAppTemplate } from '../utils/whatsapp';
import { renderWhatsappTemplate } from '../notifications/whatsappTemplates';
import { emailShell, TOKENS } from '../utils/emailLayout';
import logger from '../utils/logger';

import { CheckoutService } from '../modules/checkout/checkout.service';

const MIN_AGE_MS = 5 * 60 * 1000; 
const MAX_AGE_MS = 24 * 60 * 60 * 1000; 
const MAX_VERIFICATION_ATTEMPTS = 3;

export async function verifyPendingOnlinePayments(): Promise<void> {
  const now = new Date();
  const minCreatedAt = new Date(now.getTime() - MIN_AGE_MS);
  const maxCreatedAt = new Date(now.getTime() - MAX_AGE_MS);

  try {
    const pendingOrders = await Checkout.find({
      paymentMethod: { $in: ['hdfc', 'online', 'online payment', 'juspay'] },
      adminPaymentStatus: 'pending',
      status: { $in: ['Pending', 'Processing'] },
      createdAt: { $lte: minCreatedAt, $gte: maxCreatedAt },
      paymentVerificationAttempts: { $lt: MAX_VERIFICATION_ATTEMPTS },
    });

    if (pendingOrders.length === 0) {
      return;
    }

    logger.info(`🔍 Payment Verification Cron: Found ${pendingOrders.length} pending online order(s) to verify`);

    for (const order of pendingOrders) {
      const orderIdStr = order._id.toString();
      const shortId = orderIdStr.slice(-6);
      const customerEmail = order.shippingDetails?.email;
      const customerPhone = order.shippingDetails?.phone;
      const customerName = order.shippingDetails?.fullName || 'Valued Customer';
      const orderAmount = (order.grandTotal || order.totalPrice || 0).toFixed(2);
      const retryUrl = `${process.env.NEXT_PUBLIC_SITE_URL || 'https://optimaconnect.in'}/cart/checkout`;

      let paymentVerified = false;
      let transactionId = '';

      try {
        const gatewayOrderId = order.gatewayOrderId || (order.paymentDetails as { orderId?: string } | undefined)?.orderId;
        if (!gatewayOrderId) {
          logger.info(`ℹ️ Payment Verification Cron: Order #${shortId} has no gateway order ID (abandoned before payment session was initiated).`);
        } else {
          const verifyResult = await PaymentService.verifyPayment({ order_id: gatewayOrderId });

          if (verifyResult && verifyResult.isValid && verifyResult.status === 'CHARGED') {
            paymentVerified = true;
            transactionId = verifyResult.txn_id || `txn_${Date.now()}`;
          }
        }
      } catch (err: unknown) {
        logger.warn(`Gateway check for order #${shortId} encountered an error:`, (err as Error | undefined)?.message);
      }

      if (paymentVerified) {

        logger.info(`✅ Payment confirmed for order #${shortId} (Txn: ${transactionId})`);
        order.adminPaymentStatus = 'received';
        order.status = 'Confirmed';
        order.transactionId = transactionId;
        order.lastPaymentVerificationAt = now;
        await order.save();

        await CheckoutService.sendOrderPlacedNotifications(order);

        if (customerEmail) {
          NotificationDispatcher.notifyEmail({
            event: 'order.payment-success-cron',
            to: customerEmail,
            subject: `Payment Successful: Order #${shortId} Confirmed - Optima Connect`,
            html: emailShell(
              `
                <p style="margin:0 0 16px;">Hi <strong>${customerName}</strong>,</p>
                <p style="margin:0 0 16px;">Great news! Your online payment of <strong>₹${orderAmount}</strong> for Order <strong>#${shortId}</strong> has been successfully verified.</p>
                <p style="margin:0 0 16px;">Your order is now confirmed and our team is preparing it for shipment.</p>
                <p style="margin:0;font-size:13px;color:${TOKENS.muted};">Transaction ID: ${transactionId}</p>
              `,
              { eyebrow: 'Order Confirmed', title: 'Payment Successful' }
            ),
          }).catch((err) => logger.error(`Confirmation email failed for order #${shortId}:`, err?.message));
        }
      } else {

        const currentAttempts = (order.paymentVerificationAttempts || 0) + 1;
        order.paymentVerificationAttempts = currentAttempts;
        order.lastPaymentVerificationAt = now;

        if (currentAttempts >= MAX_VERIFICATION_ATTEMPTS) {

          logger.info(`❌ Order #${shortId} failed payment verification after ${MAX_VERIFICATION_ATTEMPTS} attempts. Canceling order and releasing stock.`);
          order.status = 'Canceled';
          order.adminPaymentStatus = 'failed';
          order.paymentFailureReason = 'Online payment verification incomplete / timed out after multiple attempts';
          order.paymentFailedNotificationSentAt = now;
          await order.save();

          try {
            if (order.items && order.items.length > 0) {
              const stockEntries = order.items.map((item) => ({
                productId: ((item.productId as unknown as { _id?: { toString(): string } })?._id || item.productId).toString(),
                quantity: item.quantity,
              }));
              await releaseReservedStock(stockEntries, Product);
              logger.info(`📦 Released reserved stock for canceled order #${shortId}`);
            }
          } catch (stockErr: unknown) {
            logger.error(`Failed to release stock for order #${shortId}:`, (stockErr as Error | undefined)?.message);
          }

          if (customerEmail) {
            NotificationDispatcher.notifyEmail({
              event: 'order.payment-failed',
              to: customerEmail,
              subject: `Payment Incomplete for Order #${shortId} - Optima Connect`,
              html: emailShell(
                `
                  <p style="margin:0 0 16px;">Hi <strong>${customerName}</strong>,</p>
                  <p style="margin:0 0 16px;">We noticed that your online payment of <strong>₹${orderAmount}</strong> for Order <strong>#${shortId}</strong> was not completed or was interrupted.</p>
                  <p style="margin:0 0 20px;">Don't worry! Your items are saved in your cart. You can retry your checkout with a single click below:</p>

                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                    <tr>
                      <td align="center" style="padding:10px 0 24px;">
                        <a href="${retryUrl}" style="display:inline-block;padding:12px 28px;background:${TOKENS.brand};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;border-radius:6px;">
                          Retry Payment & Complete Order
                        </a>
                      </td>
                    </tr>
                  </table>

                  <p style="margin:0;font-size:13px;color:${TOKENS.muted};">
                    If money was deducted from your account, it will automatically be refunded back by your bank within 3–5 business days. For assistance, contact support@optimaconnect.in.
                  </p>
                `,
                { eyebrow: 'Payment Incomplete', title: 'Action Required: Complete Your Order' }
              ),
            }).catch((err) => logger.error(`Payment failed email failed for order #${shortId}:`, err?.message));
          }

          if (customerPhone) {
            try {
              const firstItem = order.items?.[0];
              const productName = firstItem?.name || 'Industrial Product';
              const productImage = firstItem?.productImage?.[0] || '';
              const { templateName, bodyParams, buttonParams, imageUrl } = renderWhatsappTemplate('order_update', {
                customerName: customerName || 'Customer',
                orderId: `#${shortId}`,
                status: 'Payment Incomplete',
                productName,
                amount: `₹${orderAmount}`,
                expectedDelivery: 'N/A',
                orderMongoId: order._id.toString(),
                trackingId: order._id.toString(),
                imageUrl: productImage,
              });

              await sendWhatsAppTemplate({
                to: customerPhone,
                templateName,
                bodyParams,
                buttonParams,
                imageUrl,
              });
              logger.info(`📱 Sent payment failed WhatsApp alert to ${customerPhone} for order #${shortId}`);
            } catch (waErr: unknown) {
              logger.warn(`WhatsApp notification skipped/failed for order #${shortId}:`, (waErr as Error | undefined)?.message);
            }
          }

          if (customerPhone) {
            try {
              const smsMessage = `Optima Connect: Your payment of Rs.${orderAmount} for order #${shortId} was not completed. Click here to retry checkout: ${retryUrl}`;
              await sendSMS(customerPhone, smsMessage);
              logger.info(`💬 Sent payment failed SMS to ${customerPhone} for order #${shortId}`);
            } catch (smsErr: unknown) {
              logger.warn(`SMS notification failed for order #${shortId}:`, (smsErr as Error | undefined)?.message);
            }
          }
        } else {

          await order.save();
          logger.info(`⏳ Order #${shortId} payment still pending (Attempt ${currentAttempts}/${MAX_VERIFICATION_ATTEMPTS}). Will recheck in 5 minutes.`);
        }
      }
    }
  } catch (err: unknown) {
    logger.error('Error in payment verification cron job:', (err as Error | undefined)?.message || err);
  }
}

cron.schedule('*/5 * * * *', async () => {
  await verifyPendingOnlinePayments();
});

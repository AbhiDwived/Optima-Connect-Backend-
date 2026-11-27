import { OrderEmailData, OrderItem } from "../interface/email";
import config from "../config";
import { emailShell, emailButton, statusPill, kvTable, itemsTable, TOKENS } from "./emailLayout";
import { NotificationDispatcher } from "../notifications/notificationService";
import logger from './logger';

const toOrderItemsTable = (items: OrderItem[]) =>
  itemsTable(
    items.map((item) => ({
      name: item.name,
      meta: `Color: ${item.color} · Size: ${item.size}`,
      qty: item.quantity,
      price: item.price || 0,
    }))
  );

const paymentSummaryTable = (totalAmount: number, shippingCost: number, discountApplied: number, totalPrice: number) =>
  kvTable([
    ["Subtotal", `₹${totalAmount.toFixed(2)}`],
    ["Shipping", `₹${shippingCost.toFixed(2)}`],
    ["Discount", `-₹${discountApplied.toFixed(2)}`],
    ["Total", `₹${totalPrice.toFixed(2)}`],
  ]);

const shippingDetailsBlock = (data: {
  name: string;
  phone: string;
  to: string;
  address: string;
  city: string;
  district: string;
  country: string;
  deliveryNote: string;
}) => `
  <p style="margin:20px 0 6px;font-size:11px;font-weight:700;letter-spacing:0.5px;text-transform:uppercase;color:${TOKENS.muted};">Shipping Details</p>
  <p style="margin:0;font-size:13px;line-height:1.7;">
    ${data.name}<br/>
    ${data.phone} · ${data.to}<br/>
    ${data.address}, ${data.city}, ${data.district}, ${data.country}
    ${data.deliveryNote ? `<br/>Note: ${data.deliveryNote}` : ""}
  </p>
`;

const orderStatusPill = (status: string) => {
  const s = status.toLowerCase();
  if (s === "delivered") return statusPill("Delivered", "success");
  if (s === "canceled" || s === "cancelled" || s === "failed") return statusPill(status, "danger");
  if (s === "shipped") return statusPill("Shipped", "brand");
  return statusPill(status || "Pending", "pending");
};

export const sendOrderConfirmationEmail = async ({
  to,
  name,
  phone,
  orderId,
  address,
  status,
  deliveryNote,
  country,
  district,
  city,
  items,
  totalAmount,
  shippingCost,
  discountApplied,
  totalPrice,
}: OrderEmailData) => {
  const invoiceUrl = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'}/api/v1/checkout/invoice-pdf/${orderId}`;

  const userBody = `
    <p style="margin:0 0 4px;">Hi ${name}, your order has been placed successfully.</p>
    <p style="margin:0 0 18px;font-size:13px;color:${TOKENS.muted};">Order ID: ${orderId}</p>
    ${orderStatusPill(status)}
    ${toOrderItemsTable(items)}
    ${paymentSummaryTable(totalAmount, shippingCost, discountApplied, totalPrice)}
    ${shippingDetailsBlock({ name, phone, to, address, city, district, country, deliveryNote })}
    <div style="margin-top:22px;">${emailButton(invoiceUrl, "View Invoice")}</div>
  `;

  const internalBody = (heading: string) => `
    <p style="margin:0 0 4px;">${heading}</p>
    <p style="margin:0 0 18px;font-size:13px;color:${TOKENS.muted};">Order ID: ${orderId} · Placed ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Kolkata" })}</p>
    ${statusPill("Pending", "pending")}
    ${toOrderItemsTable(items)}
    ${paymentSummaryTable(totalAmount, shippingCost, discountApplied, totalPrice)}
    ${shippingDetailsBlock({ name, phone, to, address, city, district, country, deliveryNote })}
  `;

  try {
    await NotificationDispatcher.notifyEmail({
      event: "order.confirmation",
      to,
      subject: "Optima Connect Order Confirmation",
      html: emailShell(userBody, { eyebrow: "Order Confirmation", title: `Thank you for your order, ${name}` }),
    });

    await NotificationDispatcher.notifyEmail({
      event: "order.admin-alert",
      to: config.admin_email,
      subject: `New Order Received: ${orderId}`,
      html: emailShell(internalBody(`New order from ${name} (${to})`), { eyebrow: "New Order", title: "New order received" }),
    });

    const sellerEmails = Array.from(new Set(items.map((item) => item.sellerEmail).filter(Boolean)));
    for (const sellerEmail of sellerEmails) {
      await NotificationDispatcher.notifyEmail({
        event: "order.seller-alert",
        to: sellerEmail,
        subject: `You Have a New Order: ${orderId}`,
        html: emailShell(internalBody(`You have a new order from ${name}`), { eyebrow: "New Order", title: "New order received" }),
      });
    }
  } catch (error) {
    logger.error('sendOrderConfirmationEmail failed:', error);
  }
};

export const sendOrderStatusConfirmationEmail = async ({
  to,
  name,
  phone,
  orderId,
  address,
  status,
  deliveryNote,
  country,
  district,
  city,
  items,
  totalAmount,
  shippingCost,
  discountApplied,
  totalPrice,
}: OrderEmailData) => {
  const buildBody = (intro: string) => `
    <p style="margin:0 0 4px;">${intro}</p>
    <p style="margin:0 0 18px;font-size:13px;color:${TOKENS.muted};">Order ID: ${orderId}</p>
    ${orderStatusPill(status)}
    ${toOrderItemsTable(items)}
    ${paymentSummaryTable(totalAmount, shippingCost, discountApplied, totalPrice)}
    ${shippingDetailsBlock({ name, phone, to, address, city, district, country, deliveryNote })}
  `;

  try {
    if (status === "Processing") {

      await NotificationDispatcher.notifyEmail({
        event: "order.processing",
        to,
        subject: "Your Order is Being Processed",
        html: emailShell(buildBody(`Hi ${name}, we've started processing your order.`), {
          eyebrow: "Order Update",
          title: "Your order is being processed",
        }),
      });
    } else if (status === "Shipped") {
      await NotificationDispatcher.notifyEmail({
        event: "order.shipped",
        to,
        subject: "Your Order is On the Way!",
        html: emailShell(buildBody(`Good news, ${name} — your order is on its way.`), {
          eyebrow: "Shipment Update",
          title: "Your order is on the way",
        }),
      });
    } else if (status === "Delivered") {
      await NotificationDispatcher.notifyEmail({
        event: "order.delivered",
        to,
        subject: "Your Order Has Been Delivered",
        html: emailShell(buildBody(`Your order has been delivered, ${name}. We hope you're happy with it!`), {
          eyebrow: "Shipment Update",
          title: "Your order has been delivered",
        }),
      });
    }
  } catch (error) {
    logger.error('sendOrderStatusConfirmationEmail failed:', error);
  }
};

export const sendOrderCancelledEmail = async ({
  to,
  name,
  orderId,
  refundMessage,
  items,
}: {
  to: string;
  name: string;
  orderId: string;
  refundMessage?: string;
  items: OrderItem[];
}) => {
  const customerBody = `
    <p style="margin:0 0 16px;">Hi ${name}, your order has been canceled as requested.</p>
    ${statusPill("Canceled", "danger")}
    <p style="margin:18px 0 0;font-size:13px;color:${TOKENS.muted};">Order ID: ${orderId}</p>
    ${refundMessage ? `<p style="margin:12px 0 0;">${refundMessage}</p>` : ""}
  `;

  try {
    await NotificationDispatcher.notifyEmail({
      event: "order.cancelled",
      to,
      subject: `Order Canceled: ${orderId}`,
      html: emailShell(customerBody, { eyebrow: "Order Update", title: "Your order has been canceled" }),
    });

    const sellerEmails = Array.from(new Set(items.map((item) => item.sellerEmail).filter(Boolean)));
    for (const sellerEmail of sellerEmails) {
      const sellerBody = `
        <p style="margin:0 0 16px;">An order containing your product(s) has been canceled by the customer.</p>
        ${statusPill("Canceled", "danger")}
        <p style="margin:18px 0 0;font-size:13px;color:${TOKENS.muted};">Order ID: ${orderId}</p>
      `;
      await NotificationDispatcher.notifyEmail({
        event: "order.cancelled-seller-alert",
        to: sellerEmail,
        subject: `Order Canceled: ${orderId}`,
        html: emailShell(sellerBody, { eyebrow: "Order Update", title: "An order was canceled" }),
      });
    }
  } catch (error) {
    logger.error('sendOrderCancelledEmail failed:', error);
  }
};

export const sendInvoiceEmail = async ({
  to,
  name,
  orderId,
  invoiceUrl
}: {
  to: string;
  name: string;
  orderId: string;
  invoiceUrl: string;
}) => {
  const body = `
    <p style="margin:0 0 4px;">Hi ${name}, your invoice has been generated and is ready for download.</p>
    <p style="margin:0 0 20px;font-size:13px;color:${TOKENS.muted};">Order ID: ${orderId}</p>
    ${emailButton(invoiceUrl, "View Invoice")}
    <p style="margin:20px 0 0;font-size:13px;color:${TOKENS.muted};">You can access your invoice anytime using the link above.</p>
  `;

  try {
    await NotificationDispatcher.notifyEmail({
      event: "order.invoice-ready",
      to,
      subject: "Your Invoice is Ready - Optima Connect",
      html: emailShell(body, { eyebrow: "Invoice", title: "Your invoice is ready" }),
    });
  } catch (error) {
    logger.error('Invoice email send failed:', error);
  }
};

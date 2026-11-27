import config from '../config';

type WhatsappTemplate = {
  templateName: string;
  bodyParams: string[];
  buttonParams?: string[];

  imageUrl?: string;
};

const SITE_URL = config.domain_url.replace(/\/$/, '');

const renderWhatsappTemplate = (templateId: string, variables: Record<string, string>): WhatsappTemplate => {
  switch (templateId) {

    case 'seller_new_order':
      return {
        templateName: 'seller_new_order',
        bodyParams: [
          variables.sellerName,
          variables.orderId,
          variables.productName,
          variables.quantity,
          variables.orderAmount,
          variables.customerName,
          variables.orderDate,
        ],
        buttonParams: [
          `${SITE_URL}/seller/orders/${variables.orderMongoId}`,
          `${SITE_URL}/seller/dashboard/orders`,
        ],
        imageUrl: variables.imageUrl || config.whatsapp.default_image_url,
      };

    case 'order_update':
      return {
        templateName: 'order_update',
        bodyParams: [
          variables.customerName,
          variables.orderId,
          variables.status,
          variables.productName,
          variables.amount,
          variables.expectedDelivery,
        ],
        buttonParams: [
          `${SITE_URL}/order-history/${variables.orderMongoId}`,
          `${SITE_URL}/track-order/${variables.trackingId}`,
        ],
        imageUrl: variables.imageUrl || config.whatsapp.default_image_url,
      };

    case 'seller_status':
      return {
        templateName: 'seller_status',
        bodyParams: [
          variables.sellerName,
          variables.status,
          variables.remarks,
        ],
      };

    case 'return_refund_update':
      return {
        templateName: 'return_refund_update',
        bodyParams: [
          variables.customerName,
          variables.orderId,
          variables.status,
          variables.refundAmount,
          variables.remarks,
        ],
        imageUrl: variables.imageUrl || config.whatsapp.default_image_url,
      };

    case 'product_review':
      return {
        templateName: 'product_review',
        bodyParams: [
          variables.sellerName,
          variables.productName,
          variables.status,
          variables.message,
        ],
        buttonParams: [`${SITE_URL}/product/${variables.productSlug}`],
        imageUrl: variables.imageUrl || config.whatsapp.default_image_url,
      };

    case 'account_status':
      return {
        templateName: 'account_status',
        bodyParams: [
          variables.sellerName,
          variables.status,
          variables.message,
        ],
        buttonParams: [`${SITE_URL}/dashboard/seller`],
      };

    case 'withdrawal_update':
      return {
        templateName: 'withdrawal_update',
        bodyParams: [
          variables.sellerName,
          variables.withdrawalId,
          variables.status,
          variables.amount,
          variables.reference,
        ],
        buttonParams: [`${SITE_URL}/dashboard/seller/withdrawal`],
      };

    case 'review_request':
      return {
        templateName: 'review_request',
        bodyParams: [
          variables.customerName,
          variables.orderId,
          variables.productName,
        ],
        buttonParams: [`${SITE_URL}/order-history/${variables.orderMongoId}`],
        imageUrl: variables.imageUrl || config.whatsapp.default_image_url,
      };

    case 'bulk_order_rfq':
      return {
        templateName: 'bulk_order_rfq',
        bodyParams: [
          variables.customerName || 'Customer',
          variables.phone || 'N/A',
          variables.email || 'N/A',
          variables.quantity || '1',
          variables.requirement || 'Bulk Inquiry',
        ],
        imageUrl: variables.imageUrl || config.whatsapp.default_image_url,
      };

    default:
      throw new Error(`No WhatsApp template registered for "${templateId}"`);
  }
};

export { renderWhatsappTemplate };

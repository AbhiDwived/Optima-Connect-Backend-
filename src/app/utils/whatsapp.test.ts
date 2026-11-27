
import { sendWhatsAppTemplate } from './whatsapp';
import { renderWhatsappTemplate } from '../notifications/whatsappTemplates';
import logger from './logger';

const phone = process.argv[2];
const template = process.argv[3] || 'demo';

if (!phone) {
  logger.error('Usage: npm run test-whatsapp -- <phone-number> [demo|seller_new_order|order_update|seller_status|return_refund_update]');
  process.exit(1);
}

const TEST_IMAGE = 'https://www.optimaconnect.in/logo.png';

const FAKE_ORDER_ID = '64f1a2b3c4d5e6f7a8b9c0d1';

const buildRequest = (name: string) => {
  switch (name) {
    case 'seller_new_order':
      return renderWhatsappTemplate('seller_new_order', {
        sellerName: 'Test Seller',
        orderId: 'MIREXA-TEST01',
        productName: 'Test Product',
        quantity: '2',
        orderAmount: '999.00',
        customerName: 'Test Customer',
        orderDate: new Date().toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata' }),
        orderMongoId: FAKE_ORDER_ID,
        imageUrl: TEST_IMAGE,
      });
    case 'order_update':
      return renderWhatsappTemplate('order_update', {
        customerName: 'Test Customer',
        orderId: 'TEST01',
        status: 'Shipped',
        productName: 'Test Product',
        amount: '999.00',
        expectedDelivery: '3-5 business days',
        orderMongoId: FAKE_ORDER_ID,
        trackingId: 'AWBTEST123456',
        imageUrl: TEST_IMAGE,
      });
    case 'seller_status':
      return renderWhatsappTemplate('seller_status', {
        sellerName: 'Test Seller',
        status: 'Approved',
        remarks: 'Welcome aboard! You can now start listing products on Optima Connect.',
      });
    case 'return_refund_update':
      return renderWhatsappTemplate('return_refund_update', {
        customerName: 'Test Customer',
        orderId: 'TEST01',
        status: 'Refund Processed',
        refundAmount: '499.00',
        remarks: 'Processed to your original payment method. Txn: TESTTXN123',
        imageUrl: TEST_IMAGE,
      });
    case 'product_review':
      return renderWhatsappTemplate('product_review', {
        sellerName: 'Test Seller',
        productName: 'Toni Micro Soldering Station',
        status: 'Approved',
        message: 'Great news! Your product has been approved and is now active on the marketplace.',
        productSlug: 'toni-micro-soldering-station',
        imageUrl: TEST_IMAGE,
      });
    case 'account_status':
      return renderWhatsappTemplate('account_status', {
        sellerName: 'Test Seller',
        status: 'Expiring Soon',
        message: 'Your seller validity expires in 3 days. Renew your subscription to keep your listings live.',
      });
    case 'withdrawal_update':
      return renderWhatsappTemplate('withdrawal_update', {
        sellerName: 'Test Seller',
        withdrawalId: 'WD-TEST01',
        status: 'Approved',
        amount: '2500.00',
        reference: 'N/A',
      });
    case 'demo':
    default:
      return {
        templateName: 'demo',
        bodyParams: ['Test User', `TEST-${Date.now()}`],
      };
  }
};

(async () => {
  try {
    const request = buildRequest(template);
    logger.info(`Sending "${request.templateName}" to ${phone}...`);
    if ('buttonParams' in request) {
      logger.info('Button URLs:', request.buttonParams);
    }
    const response = await sendWhatsAppTemplate({ to: phone, ...request });
    logger.info('\n✅ SUCCESS');
    logger.info(JSON.stringify(response, null, 2));
  } catch (err: unknown) {
    const error = err as { response?: { status?: number; data?: unknown }; message?: string };
    logger.error('\n❌ FAILED');
    if (error.response) {
      logger.error(`Status: ${error.response.status}`);
      logger.error(JSON.stringify(error.response.data, null, 2));
    } else {
      logger.error(error.message);
    }
    process.exit(1);
  }
})();

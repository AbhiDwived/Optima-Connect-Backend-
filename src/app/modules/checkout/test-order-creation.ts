
/**
 * CLI testing utility for validating order creation, multi-vendor fulfillment splitting,
 * and live courier booking with Shiprocket during rollouts and deployments.
 * 
 * Usage:
 * - Create: npm run test-order -- --seller <email> --pincode <pincode>
 * - Cancel: npm run test-order -- --cancel <orderId>
 */

import mongoose from 'mongoose';
import config from '../../config';
import Checkout from './checkout.model';
import { Seller } from '../seller/seller.model';
import Product from '../product/product.model';
import Fulfillment from '../fulfillment/fulfillment.model';
import { splitOrderIntoFulfillments, cancelFulfillmentsForOrder } from '../fulfillment/fulfillment.service';
import { createCourierRequest } from '../courier/courier.service';
import { ICourierRequest } from '../courier/courier.interface';
import logger from '../../utils/logger';

const TEST_ORDER_MARKER = 'ROLLOUT TEST ORDER — safe to cancel (created by test-order-creation.ts)';

/**
 * Parses command-line arguments flags (e.g. --seller, --pincode, --product, --qty, --cancel).
 */
const parseArgs = () => {
  const args = process.argv.slice(2);
  const get = (flag: string) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  return {
    seller: get('--seller'),
    pincode: get('--pincode'),
    product: get('--product'),
    qty: get('--qty'),
    cancelOrderId: get('--cancel'),
  };
};

/**
 * Displays CLI usage instructions in console.
 */
const printUsage = () => {
  logger.info(`
Usage:
  npm run test-order -- --seller <sellerEmail> --pincode <deliverablePincode> [--product <productId>] [--qty <n>]
  npm run test-order -- --cancel <orderId>
`);
};

/**
 * Executes full cancellation and fulfillment rollback for a specified test order.
 */
const runCancel = async (orderId: string) => {
  logger.info(`\nCancelling all fulfillments for order ${orderId}...`);
  const { fullyCancelled, results } = await cancelFulfillmentsForOrder(orderId);
  logger.info(fullyCancelled ? '✅ Fully cancelled' : '⚠️ Not fully cancelled — see per-fulfillment results:');
  console.table(results);
};

/**
 * Creates a synthetic test order, splits it into seller fulfillments,
 * and initiates an actual courier booking with Shiprocket.
 */
const runCreate = async (opts: { seller: string; pincode: string; product?: string; qty?: string }) => {
  const seller = await Seller.findOne({ userEmail: opts.seller });
  if (!seller) {
    throw new Error(`No seller found with userEmail "${opts.seller}"`);
  }
  const sellerPincode = seller.brand?.address?.postalCode;
  if (!sellerPincode) {
    throw new Error(`Seller ${opts.seller} has no brand.address.postalCode set — this is required for the real serviceability check.`);
  }

  const product = opts.product
    ? await Product.findById(opts.product)
    : await Product.findOne({ sellerEmail: opts.seller, price: { $gt: 0 } });
  if (!product) {
    throw new Error(
      opts.product
        ? `No product found with id ${opts.product}`
        : `No product found for seller ${opts.seller} — pass --product <productId> explicitly if this seller has no listings yet.`
    );
  }

  const quantity = opts.qty ? Number(opts.qty) : 1;
  const price = product.price;
  const totalAmount = price * quantity;

  logger.info(`\nCreating test order: seller=${opts.seller}, product="${product.name}" (${product._id}), qty=${quantity}, total=₹${totalAmount}`);

  const order = await Checkout.create({
    userId: 'ROLLOUT-TEST-SCRIPT',
    items: [
      {
        productId: String(product._id),
        quantity,
        sellerEmail: opts.seller,
        sellerName: seller.brand?.name || 'Test Seller',
        price,
        name: product.name,
      },
    ],
    totalAmount,
    shippingCost: 0,
    grandTotal: totalAmount,
    status: 'Processing',
    orderDate: new Date(),
    shippingDetails: {
      fullName: 'Optima Connect Rollout Test',
      phone: '9999999999',
      email: 'rollout-test@optimaconnect.in',
      address: 'Rollout Test Address, Test Colony',
      city: 'Test City',
      district: 'Test District',
      deliveryNote: TEST_ORDER_MARKER,
      country: 'India',
      pincode: opts.pincode,
    },
    deliveryNote: TEST_ORDER_MARKER,
    totalPrice: totalAmount,
    paymentMethod: 'cod',
  });
  logger.info(`✅ Checkout created: ${order._id}`);

  await splitOrderIntoFulfillments(order);
  const fulfillment = await Fulfillment.findOne({ orderId: order._id, sellerEmail: opts.seller });
  if (!fulfillment) {
    throw new Error('Fulfillment split did not produce a row — check console output above for the underlying error.');
  }
  logger.info(`✅ Fulfillment created: ${fulfillment._id} (status: ${fulfillment.status})`);

  const courierData = {
    orderId: String(order._id),
    customer: {
      fullName: order.shippingDetails.fullName,
      phone: order.shippingDetails.phone,
      email: order.shippingDetails.email,
      address: order.shippingDetails.address,
      city: order.shippingDetails.city,

      district: order.shippingDetails.district || order.shippingDetails.city,
      country: order.shippingDetails.country,
      pincode: opts.pincode,
      deliveryNote: TEST_ORDER_MARKER,
    },
    seller: {
      name: seller.brand?.name || 'Test Seller',
      email: opts.seller,
      phone: seller.brand?.phone || '',

      location: seller.brand?.address?.streetAddress || '',
      whatsapp: seller.brand?.whatsapp,
    },
    orderItems: [
      {
        productName: product.name,
        quantity,
        price,
        productImage: [],
      },
    ],
    codAmount: totalAmount,
  } as unknown as ICourierRequest;

  logger.info('\nPushing through the real courier.service.ts#createCourierRequest path (real Shiprocket API call)...');
  const { courier, trackingLinked } = await createCourierRequest(courierData, opts.seller);

  logger.info(trackingLinked ? '\n✅ SUCCESS — shipment created and tracking linked' : '\n⚠️ Courier request went through but tracking was not linked yet (check CREATE_UNKNOWN / admin alerts)');
  logger.info({
    orderId: String(order._id),
    fulfillmentId: String(fulfillment._id),
    awb: courier.trackingId,
  });
  logger.info(`\nTo clean up: npm run test-order -- --cancel ${order._id}`);
};

(async () => {
  const opts = parseArgs();
  await mongoose.connect(config.database_url as string);
  logger.info('✅ MongoDB connected');

  try {
    if (opts.cancelOrderId) {
      await runCancel(opts.cancelOrderId);
    } else if (opts.seller && opts.pincode) {
      await runCreate({ seller: opts.seller, pincode: opts.pincode, product: opts.product, qty: opts.qty });
    } else {
      printUsage();
      process.exitCode = 1;
    }
  } catch (error: unknown) {
    logger.error('\n❌ FAILED:', (error as Error | undefined)?.message || error);
    process.exitCode = 1;
  } finally {
    await mongoose.connection.close();
  }
})();

import cron from 'node-cron';
import Checkout from '../modules/checkout/checkout.model';
import { emailShell, emailButton, itemsTable } from '../utils/emailLayout';
import { NotificationDispatcher } from '../notifications/notificationService';
import config from '../config';
import logger from '../utils/logger';

const DELAY_DAYS = 5;
const MAX_LOOKBACK_DAYS = 30;
const SITE_URL = config.domain_url.replace(/\/$/, '');

cron.schedule('0 11 * * *', async () => {
	const now = new Date();
	const cutoff = new Date(now.getTime() - DELAY_DAYS * 24 * 60 * 60 * 1000);
	const lookback = new Date(now.getTime() - MAX_LOOKBACK_DAYS * 24 * 60 * 60 * 1000);

	try {
		const candidates = await Checkout.find({
			status: 'Delivered',
			deliveredAt: { $lte: cutoff, $gte: lookback },
			reviewRequestSentAt: null,
		});

		let sent = 0;
		for (const order of candidates) {
			const { shippingDetails, items } = order;
			if (!shippingDetails?.email || !items?.length) continue;

			const shortOrderId = order._id.toString().slice(-6);
			const customerName = shippingDetails.fullName || 'Customer';
			const reviewLink = `${SITE_URL}/order-history/${order._id}`;
			const productName = items.length === 1 ? items[0].name || 'your product' : `${items[0].name || 'your product'} + ${items.length - 1} more`;

			NotificationDispatcher.notifyEmail({
				event: 'order.review-request',
				recipientId: order.userId,
				to: shippingDetails.email,
				subject: `How's your Optima Connect order #${shortOrderId}?`,
				html: emailShell(
					`<p style="margin:0 0 16px;">Hi ${customerName}, your order #${shortOrderId} was delivered a few days ago. Let other buyers know how it's holding up — it only takes a minute.</p>
					${itemsTable(items.map((item) => ({ name: item.name || 'Product', qty: item.quantity, price: item.price })))}
					${emailButton(reviewLink, 'Write a Review')}`,
					{ eyebrow: 'Your Order', title: 'How was it?' }
				),
			}).catch((err) => logger.error('Review request email failed:', err?.message));

			NotificationDispatcher.dispatch({
				event: 'order.review-request-whatsapp',
				channel: 'whatsapp',
				recipientId: order.userId,
				recipientContact: shippingDetails.phone,
				templateId: 'review_request',
				variables: {
					customerName,
					orderId: shortOrderId,
					productName,
					orderMongoId: order._id.toString(),
					imageUrl: items[0]?.productImage?.[0] || '',
				},
			}).catch((err) => logger.error('Review request WhatsApp failed:', err?.message));

			order.reviewRequestSentAt = now;
			await order.save();
			sent++;
		}

		if (sent > 0) {
			logger.info(`Sent ${sent} review request(s)`);
		}
	} catch (err) {
		logger.error('Error in review request cron:', err);
	}
});

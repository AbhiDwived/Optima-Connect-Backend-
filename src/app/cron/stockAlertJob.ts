import cron from 'node-cron';
import { StockAlert } from '../modules/stockAlert/stockAlert.model';
import { emailShell, emailButton } from '../utils/emailLayout';
import { NotificationDispatcher } from '../notifications/notificationService';
import config from '../config';
import logger from '../utils/logger';
import { TProduct } from '../modules/product/product.interface';

/** Product as populated onto a stock-alert subscription (null when the product was deleted). */
type PopulatedAlertProduct = (Pick<TProduct, 'name' | 'stockQuantity' | 'urlSlug'> & { _id: unknown }) | null;

cron.schedule('15 * * * *', async () => {
	try {
		const pending = await StockAlert.find({ notified: false }).populate('productId');

		for (const alert of pending) {
			const product = alert.productId as unknown as PopulatedAlertProduct;
			if (!product || product.stockQuantity <= 0) continue;

			const productUrl = `${config.domain_url}/product/${product.urlSlug || product._id}`;
			NotificationDispatcher.notifyEmail({
				event: 'product.back-in-stock',
				to: alert.email,
				subject: `${product.name} Is Back In Stock`,
				html: emailShell(
					`
						<p style="margin:0 0 20px;">Good news — <strong>${product.name}</strong> is back in stock.</p>
						${emailButton(productUrl, 'View Product')}
					`,
					{ eyebrow: 'Stock Alert', title: `${product.name} is back in stock` }
				),
			}).catch((err) => logger.error('Back-in-stock email failed:', err?.message));

			alert.notified = true;
			await alert.save();
		}

		if (pending.length > 0) {
			logger.info(`Processed ${pending.length} stock alert subscription(s)`);
		}
	} catch (err) {
		logger.error('Error in stock alert cron:', err);
	}
});

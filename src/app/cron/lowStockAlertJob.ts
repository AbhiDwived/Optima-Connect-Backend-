import cron from 'node-cron';
import Product from '../modules/product/product.model';
import { emailShell, kvTable } from '../utils/emailLayout';
import { NotificationDispatcher } from '../notifications/notificationService';
import logger from '../utils/logger';

const REALERT_WINDOW_MS = 24 * 60 * 60 * 1000;

cron.schedule('0 * * * *', async () => {
	const now = new Date();

	try {
		const lowStockProducts = await Product.find({
			$or: [
				{ $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] } },
				{ 'variants.stock': { $lte: 5 } },
			],
			status: 'active',
			trackInventory: true,
			$and: [
				{
					$or: [
						{ lowStockAlertSentAt: { $exists: false } },
						{ lowStockAlertSentAt: { $lt: new Date(now.getTime() - REALERT_WINDOW_MS) } },
					],
				},
			],
		}).select('name sku sellerEmail stockQuantity lowStockThreshold');

		for (const product of lowStockProducts) {
			if (!product.sellerEmail) continue;

			NotificationDispatcher.notifyEmail({
				event: 'product.low-stock',
				to: product.sellerEmail,
				subject: `Low Stock: ${product.name}`,
				html: emailShell(
					`
						${kvTable([
							['Product', product.name],
							['SKU', product.sku || 'N/A'],
							['Current Stock', String(product.stockQuantity)],
							['Threshold', String(product.lowStockThreshold ?? 10)],
						])}
						<p style="margin:16px 0 0;">Restock soon to avoid running out.</p>
					`,
					{ eyebrow: 'Inventory', title: 'Product running low on stock' }
				),
			}).catch((err) => logger.error('Low stock email failed:', err?.message));

			product.lowStockAlertSentAt = now;
			await product.save();
		}

		if (lowStockProducts.length > 0) {
			logger.info(`Sent low-stock alerts for ${lowStockProducts.length} product(s)`);
		}
	} catch (err) {
		logger.error('Error in low stock alert cron:', err);
	}
});

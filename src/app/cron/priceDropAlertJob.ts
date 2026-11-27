import cron from 'node-cron';
import { Wishlist, PopulatedWishlistEntry } from '../modules/wishlist/wishlist.model';
import { User } from '../modules/user/user.model';
import { emailShell, kvTable } from '../utils/emailLayout';
import { NotificationDispatcher } from '../notifications/notificationService';
import logger from '../utils/logger';

cron.schedule('30 * * * *', async () => {
	try {
		const entries = await Wishlist.find()
			.populate('product', 'name price finalPrice productImages status')
			.lean();

		let sent = 0;
		for (const entry of entries as unknown as PopulatedWishlistEntry[]) {
			const product = entry.product;
			if (!product || product.status !== 'active') continue;

			const currentPrice = product.finalPrice ?? product.price;
			if (currentPrice >= entry.priceWhenAdded) continue;

			const user = await User.findById(entry.user).select('name email');
			if (!user?.email) continue;

			NotificationDispatcher.notifyEmail({
				event: 'wishlist.price-drop',
				to: user.email,
				subject: `Price Drop: ${product.name}`,
				html: emailShell(
					`
						<p style="margin:0 0 16px;">Hi ${user.name}, a product on your wishlist just got cheaper.</p>
						${kvTable([
							['Product', product.name],
							['Old Price', `₹${entry.priceWhenAdded.toFixed(2)}`],
							['New Price', `₹${currentPrice.toFixed(2)}`],
						])}
					`,
					{ eyebrow: 'Wishlist', title: 'Price drop on a wishlisted item' }
				),
			}).catch((err) => logger.error('Price drop email failed:', err?.message));

			await Wishlist.findByIdAndUpdate(entry._id, {
				priceWhenAdded: currentPrice,
				priceDropAlertSentAt: new Date(),
			});
			sent++;
		}

		if (sent > 0) {
			logger.info(`Sent ${sent} price-drop alert(s)`);
		}
	} catch (err) {
		logger.error('Error in price drop alert cron:', err);
	}
});

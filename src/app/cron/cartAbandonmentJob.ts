import cron from 'node-cron';
import { CartActivity } from '../modules/cartActivity/cartActivity.model';
import { CartItem } from '../modules/cart/cart.model';
import { User } from '../modules/user/user.model';
import Checkout from '../modules/checkout/checkout.model';
import { emailShell, emailButton } from '../utils/emailLayout';
import { NotificationDispatcher } from '../notifications/notificationService';
import config from '../config';
import logger from '../utils/logger';

// Multi-tier recovery windows:
// Tier 1: Gentle nudge sent 2 to 24 hours after last activity
const TIER_1_MIN_AGE_MS = 2 * 60 * 60 * 1000;       // 2 hours
const TIER_1_MAX_AGE_MS = 24 * 60 * 60 * 1000;      // 24 hours

// Tier 2: Final urgency nudge sent 24 to 72 hours after last activity
const TIER_2_MIN_AGE_MS = 24 * 60 * 60 * 1000;      // 24 hours
const TIER_2_MAX_AGE_MS = 72 * 60 * 60 * 1000;      // 72 hours
const TIER_2_MIN_GAP_MS = 20 * 60 * 60 * 1000;      // At least 20 hours between reminders

export const runCartAbandonmentRecovery = async () => {
	const now = new Date();
	const siteUrl = (config.domain_url || '').replace(/\/$/, '');
	const cartUrl = `${siteUrl}/cart`;

	try {
		// --- STAGE 1: Gentle Reminder (2h - 24h) ---
		const stage1Candidates = await CartActivity.find({
			lastActivityAt: {
				$lte: new Date(now.getTime() - TIER_1_MIN_AGE_MS),
				$gte: new Date(now.getTime() - TIER_1_MAX_AGE_MS),
			},
			$or: [{ reminderStage: { $exists: false } }, { reminderStage: 0 }, { reminderStage: null }],
			reminderSentAt: null,
		});

		let stage1Sent = 0;
		for (const activity of stage1Candidates) {
			const alreadyOrdered = await Checkout.exists({
				userId: String(activity.user),
				orderDate: { $gt: activity.lastActivityAt },
			});
			if (alreadyOrdered) {
				await CartActivity.deleteOne({ _id: activity._id }).catch(() => {});
				continue;
			}

			const items = await CartItem.find({ user: activity.user }).limit(4).lean();
			if (!items || items.length === 0) {
				await CartActivity.deleteOne({ _id: activity._id }).catch(() => {});
				continue;
			}

			const user = await User.findById(activity.user).select('name email');
			if (!user?.email) continue;

			const itemListHtml = items
				.map(
					(i) =>
						`<li style="margin-bottom:6px;"><strong>${i.name || 'Product'}</strong> &times; ${i.quantity} &mdash; &#8377;${(i.price * i.quantity).toLocaleString('en-IN')}</li>`
				)
				.join('');

			const body = `
				<p style="margin:0 0 16px;">Hi ${user.name || 'there'},</p>
				<p style="margin:0 0 16px;">We noticed you left items in your shopping cart on Optima Connect. Your selected items are saved and ready for checkout:</p>
				<ul style="margin:0 0 20px;padding-left:20px;color:#4A4139;font-size:14px;line-height:1.6;">
					${itemListHtml}
				</ul>
				${emailButton(cartUrl, 'Complete Your Order')}
				<p style="margin:20px 0 0;font-size:13px;color:#7A7168;">Fast shipping & GST invoice available on all orders.</p>
			`;

			NotificationDispatcher.notifyEmail({
				event: 'cart.abandonment-reminder',
				to: user.email,
				subject: 'Items waiting in your cart - Optima Connect',
				html: emailShell(body, { eyebrow: 'Cart Reminder', title: 'Still thinking it over?' }),
			}).catch((err) => logger.error('Cart abandonment stage 1 email failed:', err?.message));

			activity.reminderSentAt = now;
			activity.reminderStage = 1;
			await activity.save();
			stage1Sent++;
		}

		// --- STAGE 2: Urgency / Final Reminder (24h - 72h) ---
		const stage2Candidates = await CartActivity.find({
			lastActivityAt: {
				$lte: new Date(now.getTime() - TIER_2_MIN_AGE_MS),
				$gte: new Date(now.getTime() - TIER_2_MAX_AGE_MS),
			},
			reminderStage: 1,
			reminderSentAt: { $lte: new Date(now.getTime() - TIER_2_MIN_GAP_MS) },
		});

		let stage2Sent = 0;
		for (const activity of stage2Candidates) {
			const alreadyOrdered = await Checkout.exists({
				userId: String(activity.user),
				orderDate: { $gt: activity.lastActivityAt },
			});
			if (alreadyOrdered) {
				await CartActivity.deleteOne({ _id: activity._id }).catch(() => {});
				continue;
			}

			const items = await CartItem.find({ user: activity.user }).limit(4).lean();
			if (!items || items.length === 0) {
				await CartActivity.deleteOne({ _id: activity._id }).catch(() => {});
				continue;
			}

			const user = await User.findById(activity.user).select('name email');
			if (!user?.email) continue;

			const body = `
				<p style="margin:0 0 16px;">Hi ${user.name || 'there'},</p>
				<p style="margin:0 0 16px;">This is a final reminder that items in your cart may soon sell out or have price updates. Don't miss out on securing your inventory at the best price.</p>
				${emailButton(cartUrl, 'View My Cart & Checkout')}
				<p style="margin:20px 0 0;font-size:13px;color:#7A7168;">Need help with your order or bulk quotation? Reply to our support or contact us directly.</p>
			`;

			NotificationDispatcher.notifyEmail({
				event: 'cart.abandonment-final-reminder',
				to: user.email,
				subject: 'Final reminder: Your Optima Connect cart is waiting',
				html: emailShell(body, { eyebrow: 'Limited Time', title: "Don't miss out on your order" }),
			}).catch((err) => logger.error('Cart abandonment stage 2 email failed:', err?.message));

			activity.reminderSentAt = now;
			activity.reminderStage = 2;
			await activity.save();
			stage2Sent++;
		}

		if (stage1Sent > 0 || stage2Sent > 0) {
			logger.info(`Sent ${stage1Sent} stage-1 and ${stage2Sent} stage-2 cart abandonment reminder(s)`);
		}
	} catch (err) {
		logger.error('Error in cart abandonment cron:', err);
	}
};

// Hourly cron schedule (avoid scheduling during test runs to prevent open handles)
if (process.env.NODE_ENV !== 'test') {
	cron.schedule('0 * * * *', runCartAbandonmentRecovery);
}


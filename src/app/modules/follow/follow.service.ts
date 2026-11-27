import { Follow } from "./follow.model";
import { Seller } from "../seller/seller.model";
import { User } from "../user/user.model";
import { emailShell } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";
import logger from '../../utils/logger';

/**
 * Creates a follow link between a user and a seller.
 * Checks for existing follow to prevent duplicates, saves the new relationship,
 * and asynchronously notifies the seller via email about their new follower.
 */
export const followSeller = async (userId: string, sellerId: string) => {
	const existingFollow = await Follow.findOne({ user: userId, seller: sellerId });
	if (existingFollow) throw new Error('Already following this seller');

	const follow = new Follow({ user: userId, seller: sellerId });
	const result = await follow.save();

	const [seller, follower] = await Promise.all([
		Seller.findById(sellerId),
		User.findById(userId),
	]);
	if (seller?.userEmail && follower) {
		NotificationDispatcher.notifyEmail({
			event: 'seller.new-follower',
			to: seller.userEmail,
			subject: 'You Have a New Follower',
			html: emailShell(
				`<p style="margin:0;">${follower.name} just started following your store on Optima Connect.</p>`,
				{ eyebrow: 'Followers', title: 'You have a new follower' }
			),
		}).catch((err) => logger.error('New follower email failed:', err?.message));
	}

	return result;
};

/**
 * Removes the follow relationship between a user and a seller.
 * Throws an error if the user was not following the merchant.
 */
export const unfollowSeller = async (userId: string, sellerId: string) => {
	const result = await Follow.findOneAndDelete({ user: userId, seller: sellerId });
	if (!result) throw new Error('Not following this seller');
	return result;
};

/**
 * Counts total active followers for a seller.
 * Used for merchant dashboard analytics and public store metrics.
 */
export const getFollowersCount = async (sellerId: string) => {
	return await Follow.countDocuments({ seller: sellerId });
};

/**
 * Checks whether a user is currently following a specific seller.
 * Returns true if a follow relationship exists, false otherwise.
 */
export const isFollowing = async (userId: string, sellerId: string) => {
	const follow = await Follow.findOne({ user: userId, seller: sellerId });
	return !!follow;
};

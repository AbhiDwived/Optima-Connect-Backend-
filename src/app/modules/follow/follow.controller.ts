import { Request, Response } from 'express';
import { followSeller, getFollowersCount, isFollowing, unfollowSeller } from './follow.service';

/**
 * Handles a request from an authenticated user to follow a seller.
 * Extracts the user ID from the session (req.user._id) and the seller ID from req.body.
 * Returns HTTP 201 upon creating the follow link.
 */
export const handleFollow = async (req: Request, res: Response) => {
	const { sellerId } = req.body;
	const userId = req.user._id;
	try {
		const follow = await followSeller(userId, sellerId);
		res.status(201).json({ success: true, message: 'Followed successfully', data: follow });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Handles a request from an authenticated user to unfollow a seller.
 * Removes the follow relationship for req.user._id and returns HTTP 200.
 */
export const handleUnfollow = async (req: Request, res: Response) => {
	const { sellerId } = req.body;
	const userId = req.user._id;
	try {
		const unfollow = await unfollowSeller(userId, sellerId);
		res.status(200).json({ success: true, message: 'Unfollowed successfully', data: unfollow });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Public handler that retrieves the total follower count for a seller ID.
 * Returns the aggregate count to display follower metrics on public storefronts.
 */
export const handleGetFollowersCount = async (req: Request, res: Response) => {
	const { sellerId } = req.params;

	try {
		const count = await getFollowersCount(sellerId);
		res.status(200).json({ success: true, followers: count });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};

/**
 * Checks whether the currently authenticated user is following a specific seller.
 * Takes sellerId from query parameters and user ID from req.user._id.
 * Used by client storefronts to toggle follow/unfollow button states.
 */
export const handleIsFollowing = async (req: Request, res: Response) => {
	const { sellerId } = req.query;
	const userId = req.user?._id;

	if (!userId) {
		return res.status(401).json({ success: false, message: "Unauthorized: No user found" });
	}

	if (!sellerId) {
		return res.status(400).json({ success: false, message: "Bad request: Missing resellerId" });
	}

	try {
		const following = await isFollowing(userId as string, sellerId as string);
		res.status(200).json({ success: true, isFollowing: following });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};


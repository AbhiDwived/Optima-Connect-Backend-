
import express from 'express';
import authenticate from '../../middlewares/authenticate';
import { handleFollow, handleGetFollowersCount, handleIsFollowing, handleUnfollow } from './follow.controller';

const router = express.Router();

/**
 * POST /follow
 * Allowed roles: Authenticated users ('user', 'seller', 'admin').
 * Action: Follows a seller store and triggers an email notification to the merchant.
 */
router.post('/follow', authenticate, handleFollow);

/**
 * POST /unfollow
 * Allowed roles: Authenticated users ('user', 'seller', 'admin').
 * Action: Removes the follow link between the logged-in user and the seller.
 */
router.post('/unfollow', authenticate, handleUnfollow);

/**
 * GET /followers/:sellerId
 * Allowed roles: Public (anyone).
 * Action: Retrieves the total follower count for a seller store to display social proof on store profiles.
 */
router.get('/followers/:sellerId', handleGetFollowersCount);

/**
 * GET /is-following
 * Allowed roles: Authenticated users ('user', 'seller', 'admin').
 * Action: Checks if the current authenticated user is following a specific seller store.
 */
router.get('/is-following', authenticate, handleIsFollowing);

export const FollowRoutes = router;

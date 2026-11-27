import express from 'express';
import authenticate from '../../middlewares/authenticate';
import validateRequest from '../../middlewares/validateRequest';
import { WishlistValidation } from './wishlist.validation';
import {
	handleAddToWishlist,
	handleCheckWishlisted,
	handleGetWishlist,
	handleRemoveFromWishlist,
} from './wishlist.controller';

const router = express.Router();

/**
 * Route: POST /add
 * Description: Add a product to the authenticated user's wishlist.
 * Security & Permissions:
 * - Requires authentication (`authenticate` middleware).
 * - Validated against `addToWishlistValidationSchema` requiring `productId` in body.
 * - Captures current price and atomically increments catalog product `wishlistCount`.
 */
router.post('/add', authenticate, validateRequest(WishlistValidation.addToWishlistValidationSchema), handleAddToWishlist);

/**
 * Route: POST /remove
 * Description: Remove a product from the authenticated user's wishlist.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Validated against `removeFromWishlistValidationSchema`.
 * - Atomically decrements catalog product `wishlistCount`.
 */
router.post('/remove', authenticate, validateRequest(WishlistValidation.removeFromWishlistValidationSchema), handleRemoveFromWishlist);

/**
 * Route: GET /check/:productId
 * Description: Check whether a specific catalog product is currently in the caller's wishlist.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Used by storefront product cards and detail pages to toggle the active heart icon state.
 */
router.get('/check/:productId', authenticate, handleCheckWishlisted);

/**
 * Route: GET /
 * Description: Retrieve all bookmarked products for the authenticated user.
 * Security & Permissions:
 * - Requires authentication (`authenticate`).
 * - Scoped strictly to the calling user session (`req.user._id`).
 * - Populates live product metadata (images, prices, stock availability).
 */
router.get('/', authenticate, handleGetWishlist);

export const WishlistRoutes = router;


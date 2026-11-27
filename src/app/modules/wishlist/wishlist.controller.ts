import { Request, Response } from 'express';
import { addToWishlist, checkWishlisted, getWishlistForUser, removeFromWishlist } from './wishlist.service';

/**
 * Controller: handleAddToWishlist
 * 
 * Action:
 * Adds a catalog product to the authenticated user's wishlist.
 * 
 * Request Context:
 * - `req.user._id`: Active user ID from authenticated JWT.
 * - `req.body.productId`: Unique MongoDB identifier of the product to bookmark.
 * 
 * HTTP Responses:
 * - 201 Created: Item successfully added to wishlist with initial price snapshot.
 * - 400 Bad Request: If product does not exist or item is already bookmarked.
 */
export const handleAddToWishlist = async (req: Request, res: Response) => {
	const { productId } = req.body;
	const userId = req.user._id;
	try {
		const result = await addToWishlist(userId, productId);
		res.status(201).json({ success: true, message: 'Added to wishlist', data: result });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleRemoveFromWishlist
 * 
 * Action:
 * Removes a product from the authenticated user's wishlist.
 * 
 * Request Context:
 * - `req.user._id`: Active user ID from authenticated JWT.
 * - `req.body.productId`: Unique MongoDB identifier of the product to remove.
 * 
 * HTTP Responses:
 * - 200 OK: Item successfully removed from wishlist.
 * - 400 Bad Request: If item was not found in user's wishlist.
 */
export const handleRemoveFromWishlist = async (req: Request, res: Response) => {
	const { productId } = req.body;
	const userId = req.user._id;
	try {
		const result = await removeFromWishlist(userId, productId);
		res.status(200).json({ success: true, message: 'Removed from wishlist', data: result });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleCheckWishlisted
 * 
 * Action:
 * Checks whether a specific product is currently wishlisted by the authenticated user.
 * 
 * Request Context:
 * - `req.user._id`: Active user ID.
 * - `req.params.productId`: Product ID to check.
 * 
 * HTTP Responses:
 * - 200 OK: Returns `{ success: true, isWishlisted: boolean }`.
 * - 500 Internal Server Error: Handled if database query fails.
 */
export const handleCheckWishlisted = async (req: Request, res: Response) => {
	const { productId } = req.params;
	const userId = req.user._id;
	try {
		const isWishlisted = await checkWishlisted(userId, productId);
		res.status(200).json({ success: true, isWishlisted });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};

/**
 * Controller: handleGetWishlist
 * 
 * Action:
 * Retrieves the full list of wishlisted products for the active user with populated product metadata.
 * 
 * Request Context:
 * - `req.user._id`: Active user identifier.
 * 
 * HTTP Responses:
 * - 200 OK: Returns array of formatted wishlist items (name, image, price, stock status).
 * - 500 Internal Server Error: If retrieval fails.
 */
export const handleGetWishlist = async (req: Request, res: Response) => {
	const userId = req.user._id;
	try {
		const data = await getWishlistForUser(userId);
		res.status(200).json({ success: true, data });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};


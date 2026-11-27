import { Request, Response } from 'express';
import {
	addToCart,
	clearCart,
	getCartForUser,
	removeFromCart,
	updateCartQuantity,
} from './cart.service';

// Handles adding an item or variant to the user's cart using req.user._id
export const handleAddToCart = async (req: Request, res: Response) => {
	const userId = req.user?._id;
	if (!userId) {
		return res.status(401).json({ success: false, message: 'Authentication required' });
	}
	try {
		const result = await addToCart(userId, req.body);
		res.status(201).json({ success: true, message: 'Added to cart', data: result });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

// Retrieves all cart items for the logged-in user (req.user._id) with real-time stock levels
export const handleGetCart = async (req: Request, res: Response) => {
	const userId = req.user._id;
	try {
		const data = await getCartForUser(userId);
		res.status(200).json({ success: true, data });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};

// Removes a specific product variant from the logged-in user's cart (req.user._id)
export const handleRemoveFromCart = async (req: Request, res: Response) => {
	const userId = req.user._id;
	const { productId, color, size, innerSlug, innerSubSlug } = req.body;
	try {
		const result = await removeFromCart(userId, productId, { color, size, innerSlug, innerSubSlug });
		res.status(200).json({ success: true, message: 'Removed from cart', data: result });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

// Updates the quantity of an item in the logged-in user's cart (req.user._id)
export const handleUpdateCartQuantity = async (req: Request, res: Response) => {
	const userId = req.user._id;
	const { itemId, quantity } = req.body;
	try {
		const result = await updateCartQuantity(userId, itemId, Number(quantity));
		res.status(200).json({ success: true, message: 'Cart updated', data: result });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(400).json({ success: false, message: error.message });
	}
};

// Empties all items from the logged-in user's cart (req.user._id)
export const handleClearCart = async (req: Request, res: Response) => {
	const userId = req.user._id;
	try {
		await clearCart(userId);
		res.status(200).json({ success: true, message: 'Cart cleared' });
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(500).json({ success: false, message: error.message });
	}
};

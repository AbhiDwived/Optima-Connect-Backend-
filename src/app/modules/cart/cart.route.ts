import express from 'express';
import authenticate from '../../middlewares/authenticate';
import validateRequest from '../../middlewares/validateRequest';
import { CartValidation } from './cart.validation';
import {
	handleAddToCart,
	handleClearCart,
	handleGetCart,
	handleRemoveFromCart,
	handleUpdateCartQuantity,
} from './cart.controller';

const router = express.Router();

// Adds a product or variant to the user's shopping cart. Requires authentication.
router.post('/', authenticate, validateRequest(CartValidation.addToCartValidationSchema), handleAddToCart);

// Alias endpoint to add an item to the shopping cart. Requires authentication.
router.post('/add', authenticate, validateRequest(CartValidation.addToCartValidationSchema), handleAddToCart);

// Retrieves all shopping cart items for the logged-in user with live stock availability. Requires authentication.
router.get('/', authenticate, handleGetCart);

// Removes a specific product variant from the user's shopping cart. Requires authentication.
router.post('/remove', authenticate, validateRequest(CartValidation.removeFromCartValidationSchema), handleRemoveFromCart);

// Updates the quantity of an existing cart item with inventory checks. Requires authentication.
router.post('/update-quantity', authenticate, validateRequest(CartValidation.updateCartQuantityValidationSchema), handleUpdateCartQuantity);

// Empties all items from the authenticated user's shopping cart. Requires authentication.
router.post('/clear', authenticate, handleClearCart);

export const CartRoutes = router;

import { Types } from 'mongoose';
import { CartItem } from './cart.model';
import Product from '../product/product.model';
import { pingCartActivity } from '../cartActivity/cartActivity.service';
import { CartActivity } from '../cartActivity/cartActivity.model';

// Parameters required when adding an item or product variant to the cart
interface AddToCartPayload {
	productId: string;
	quantity?: number;
	color?: string;
	size?: string;
	innerSlug?: string;
	innerSubSlug?: string;
	sku?: string;
	couponCode?: string | null;
	couponDiscount?: number;

	variantPrice?: number;
}

// Adds an item to the user's cart after checking live inventory, duplicate variants, and resolving prices
export const addToCart = async (userId: string, payload: AddToCartPayload) => {
	const {
		productId,
		quantity = 1,
		color = '',
		size = '',
		innerSlug = '',
		innerSubSlug = '',
	} = payload;

	if (!productId) throw new Error('productId is required');
	if (quantity < 1) throw new Error('Quantity must be at least 1');

	// Verify that product exists, is active, and is not deleted
	const product = await Product.findById(productId).select(
		'name price finalPrice discountPrice discountPercentage stockQuantity status isDeleted productImages sku sellerEmail sellerName variants'
	);
	if (!product || product.isDeleted || product.status !== 'active') {
		throw new Error('Product not found');
	}
	// Check available inventory before adding
	if ((product.stockQuantity ?? 0) < quantity) throw new Error('Insufficient stock');

	// Check if this exact variant already exists in the user's cart
	const existing = await CartItem.findOne({
		user: userId,
		product: productId,
		color,
		size,
		innerSlug,
		innerSubSlug,
	});
	if (existing) throw new Error('Already in cart');

	// Calculate appropriate selling price considering discounts and variant pricing
	let price = product.finalPrice ?? product.discountPrice ?? product.price;
	if (
		!price &&
		product.discountPercentage &&
		product.discountPercentage > 0
	) {
		price = Math.round((product.price - (product.price * product.discountPercentage) / 100) * 100) / 100;
	}
	if (color || size) {
		const variant = (product.variants || []).find(
			(v: { color?: unknown; size?: unknown }) => (v.color || '') === color && (v.size || '') === size
		);
		if (variant) price = variant.finalprice ?? variant.price ?? price;
	}
	if (!price || price <= 0) price = product.price;

	// Snapshot product metadata at add-time so cart displays quickly and reliably
	const item = await CartItem.create({
		user: userId,
		product: productId,
		quantity,
		price,
		originalPrice: product.price,
		couponCode: payload.couponCode ?? null,
		couponDiscount: payload.couponDiscount ?? 0,
		name: product.name,
		sellerEmail: product.sellerEmail,
		sellerName: product.sellerName,
		productImages: product.productImages,
		sku: payload.sku ?? product.sku,
		color,
		size,
		innerSlug,
		innerSubSlug,
	});

	pingCartActivity(userId).catch(() => {});
	return item;
};

// Retrieves all cart items for a user, populating real-time stock and status from products
export const getCartForUser = async (userId: string) => {
	const items = await CartItem.find({ user: userId })
		.populate<{ product: { _id: Types.ObjectId; stockQuantity?: number } | null }>('product', 'stockQuantity status urlSlug')
		.sort({ createdAt: -1 })
		.lean();

	return items.map((item) => ({
		_id: item._id,
		userId: item.user,
		productId: item.product?._id ?? item.product,
		quantity: item.quantity,
		name: item.name,
		price: item.price,
		originalPrice: item.originalPrice,
		couponCode: item.couponCode,
		couponDiscount: item.couponDiscount,
		sellerEmail: item.sellerEmail,
		sellerName: item.sellerName,
		stockQuantity: item.product?.stockQuantity ?? 0,
		productImages: item.productImages,
		color: item.color,
		size: item.size,
		sku: item.sku,
		innerSlug: item.innerSlug,
		innerSubSlug: item.innerSubSlug,
	}));
};

// Removes a specific product variant from the user's cart, isolated by userId
export const removeFromCart = async (
	userId: string,
	productId: string,
	variant: { color?: string; size?: string; innerSlug?: string; innerSubSlug?: string } = {}
) => {
	const result = await CartItem.findOneAndDelete({
		user: userId,
		product: productId,
		color: variant.color ?? '',
		size: variant.size ?? '',
		innerSlug: variant.innerSlug ?? '',
		innerSubSlug: variant.innerSubSlug ?? '',
	});
	if (!result) throw new Error('Not in cart');

	const remaining = await CartItem.countDocuments({ user: userId });
	if (remaining === 0) {
		CartActivity.deleteOne({ user: userId }).catch(() => {});
	} else {
		pingCartActivity(userId).catch(() => {});
	}

	return result;
};

// Updates the quantity of a cart item after verifying user ownership and stock availability
export const updateCartQuantity = async (
	userId: string,
	itemId: string,
	quantity: number
) => {
	if (quantity < 1) throw new Error('Quantity must be at least 1');
	const item = await CartItem.findOne({ _id: itemId, user: userId });
	if (!item) throw new Error('Not in cart');

	// Verify inventory can satisfy the updated quantity
	const product = await Product.findById(item.product).select('stockQuantity');
	if (product && (product.stockQuantity ?? 0) < quantity) throw new Error('Insufficient stock');

	item.quantity = quantity;
	await item.save();
	pingCartActivity(userId).catch(() => {});
	return item;
};

// Empties all cart items belonging to the specified user
export const clearCart = async (userId: string) => {
	CartActivity.deleteOne({ user: userId }).catch(() => {});
	return CartItem.deleteMany({ user: userId });
};

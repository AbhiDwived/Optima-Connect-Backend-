import { Wishlist, PopulatedWishlistEntry, PopulatedWishlistProduct } from './wishlist.model';
import Product from '../product/product.model';

/**
 * Service: addToWishlist
 * 
 * Adds a catalog product to a user's wishlist and increments the product's popularity counter.
 * 
 * Business Logic:
 * 1. Duplicate Prevention: Checks if the user has already bookmarked this item (throws error if present).
 * 2. Price Snapshot: Fetches current product price (`finalPrice` or fallback `price`) to save in
 *    `priceWhenAdded`. This historical snapshot powers automated marketing price-drop notifications.
 * 3. Persistence: Creates the wishlist record.
 * 4. Atomic Metric Update: Increments `wishlistCount` on the Product document using `{ timestamps: false }`
 *    so catalog caching layers and `updatedAt` timestamps are not unnecessarily invalidated.
 */
export const addToWishlist = async (userId: string, productId: string) => {
	const existing = await Wishlist.findOne({ user: userId, product: productId });
	if (existing) throw new Error('Already in wishlist');

	const product = await Product.findById(productId).select('finalPrice price');
	if (!product) throw new Error('Product not found');

	const result = await Wishlist.create({
		user: userId,
		product: productId,
		priceWhenAdded: product.finalPrice ?? product.price,
	});

	await Product.findByIdAndUpdate(productId, { $inc: { wishlistCount: 1 } }, { timestamps: false });

	return result;
};

/**
 * Service: removeFromWishlist
 * 
 * Removes a product from the user's wishlist and decrements the product's popularity counter.
 * 
 * Business Logic:
 * 1. Finds and removes the wishlist document matching `{ user: userId, product: productId }`.
 * 2. Throws an error if the item is not currently bookmarked.
 * 3. Atomically decrements `wishlistCount` on the catalog product without updating `updatedAt`.
 */
export const removeFromWishlist = async (userId: string, productId: string) => {
	const result = await Wishlist.findOneAndDelete({ user: userId, product: productId });
	if (!result) throw new Error('Not in wishlist');

	await Product.findByIdAndUpdate(productId, { $inc: { wishlistCount: -1 } }, { timestamps: false });

	return result;
};

/**
 * Service: checkWishlisted
 * 
 * Checks whether a given user has bookmarked a specific product.
 * Returns a boolean `true` if a record exists, or `false` otherwise.
 */
export const checkWishlisted = async (userId: string, productId: string) => {
	const entry = await Wishlist.findOne({ user: userId, product: productId });
	return !!entry;
};

/**
 * Service: getWishlistForUser
 * 
 * Retrieves all bookmarked products for a user, sorted newest first, with live catalog pricing and stock.
 * 
 * Resiliency & Transformations:
 * 1. Populates essential catalog fields (`name`, `productImages`, `price`, `finalPrice`, `stockQuantity`, `status`).
 * 2. Uses `.lean()` for high-throughput serialization.
 * 3. Filters out orphaned wishlist entries where the referenced catalog product was hard-deleted (`entry.product`).
 * 4. Transforms documents into a standardized storefront presentation format, calculating live in-stock availability.
 */
export const getWishlistForUser = async (userId: string) => {
	const entries = (await Wishlist.find({ user: userId })
		.populate('product', 'name productImages price finalPrice discountPrice stockQuantity status')
		.sort({ createdAt: -1 })
		.lean()) as unknown as PopulatedWishlistEntry[];

	return entries
		.filter((entry): entry is PopulatedWishlistEntry & { product: PopulatedWishlistProduct } => Boolean(entry.product))
		.map((entry) => ({
			id: entry.product._id,
			image: entry.product.productImages?.[0] || '',
			productName: entry.product.name,
			price: entry.product.finalPrice ?? entry.product.price,
			originalPrice: entry.product.price,
			inStock: (entry.product.stockQuantity ?? 0) > 0 && entry.product.status === 'active',
		}));
};


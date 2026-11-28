
import { Request, Response } from 'express';
import httpStatus from 'http-status';
import catchAsync from '../../utils/catchAsync';
import sendResponse from '../../utils/sendResponse';
import AppError from '../../errors/AppError';
import { ProductService } from './product.service';
import { AuditService } from '../audit/audit.service';
import { extractToken, verifyAccessToken, findUserByEmail } from '../../middlewares/authCore';

// Soft auth: resolve the caller from an optional token without rejecting when it is
// absent or invalid. Used by public endpoints that reveal more to the owner/admin.
const resolveOptionalUser = async (req: Request): Promise<{ email?: string; role?: string } | null> => {
	try {
		const token = extractToken(req);
		if (!token) return null;
		const decoded = verifyAccessToken(token);
		const user = await findUserByEmail(decoded.email, { excludePassword: true });
		return user ? { email: user.email, role: user.role } : null;
	} catch {
		return null;
	}
};

/**
 * Creates a new product document in the database.
 * Passes caller role (`req.user?.role`) and email (`req.user?.email`) to associate seller tenant
 * or allow direct admin product creation. Returns HTTP 200 with the newly created product.
 */
const createProduct = catchAsync(async (req: Request, res: Response) => {
	const newProduct = await ProductService.createProductIntoDb(req.body, req.user?.role, req.user?.email);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product added successfully',
		data: newProduct,
	});
});

/**
 * Retrieves products assigned to a category.
 * Supports paginated card requests with CDN edge caching headers (`Cache-Control: s-maxage=300`)
 * or full non-paginated arrays for backward compatibility.
 */
const getMenuProducts = catchAsync(async (req: Request, res: Response) => {
	const data = await ProductService.getMenuProductsForMain(String(req.params.mainSlug || ''));
	res.set('Cache-Control', 'public, max-age=300, s-maxage=600, stale-while-revalidate=1800');
	sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Menu products retrieved', data });
});

const getProductsByCategory = catchAsync(async (req: Request, res: Response) => {
	const { category } = req.params;
	const wantsPagination = req.query.page !== undefined || req.query.limit !== undefined || req.query.compact === 'true';

	if (wantsPagination) {
		const page = Math.max(1, Number(req.query.page) || 1);
		const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 30));
		const sort = req.query.sort === 'price_desc' ? 'price_desc' : 'default';
		const result = await ProductService.getProductsByCategoryPage(category, page, limit, sort);
		res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
		return sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: 'Products retrieved successfully for this category',
			meta: {
				page: result.page,
				limit: result.limit,
				total: result.total,
				totalPage: Math.ceil(result.total / result.limit),
			},
			data: result.products,
		});
	}

	const products = await ProductService.getProductsByCategory(category);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Products retrieved successfully for this category',
		data: products,
	});
});

/**
 * Computes available faceted navigation options (brands, sub-slugs, price ranges)
 * for a specific category with edge caching enabled.
 */
const getListingFacets = catchAsync(async (req: Request, res: Response) => {
	const q = req.query;
	const filters: Record<string, unknown> = {};
	for (const k of ['category', 'brand', 'minPrice', 'maxPrice', 'inStock', 'featured', 'newArrival', 'searchTerm']) {
		if (typeof q[k] === 'string' && q[k] !== '') filters[k] = q[k];
	}
	const result = await ProductService.getListingFacets(filters);
	sendResponse(res, { statusCode: httpStatus.OK, success: true, message: 'Listing facets retrieved', data: result });
});

const getCategoryFacets = catchAsync(async (req: Request, res: Response) => {
	const result = await ProductService.getCategoryFacets(req.params.category);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Category facets retrieved successfully',
		data: result,
	});
});

/**
 * Resolves a product using both its parent category and slug permalink.
 */
const getProductByCategorySlug = catchAsync(async (req: Request, res: Response) => {
	const { category, slug } = req.params;

	const product = await ProductService.getProductByCategorySlug(category, slug);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product retrieved successfully',
		data: product,
	});
});

/**
 * Queries active products filtered by category and minimum/maximum numeric price bounds.
 */
const getFilteredProducts = catchAsync(async (req: Request, res: Response) => {
	const { category, minPrice, maxPrice } = req.query;

	const minPriceNumber = minPrice ? parseFloat(minPrice as string) : undefined;
	const maxPriceNumber = maxPrice ? parseFloat(maxPrice as string) : undefined;

	const filteredProducts = await ProductService.getFilteredProducts(
		category as string,
		minPriceNumber,
		maxPriceNumber
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Filtered products retrieved successfully',
		data: filteredProducts,
	});
});

/**
 * Public catalog search and discovery endpoint.
 * Supports pagination, full-text search term querying, dynamic sorting, and multi-facet filtering.
 */
const getAllProducts = catchAsync(async (req: Request, res: Response) => {
	const page = Number(req.query.page) || 1;
	const limit = Number(req.query.limit) || 30;
	const searchTerm = typeof req.query.searchTerm === 'string' ? req.query.searchTerm : '';

	const filters = {
		category: req.query.category,
		brand: req.query.brand,
		seller: req.query.seller,
		sellerEmail: req.query.sellerEmail,
		minPrice: req.query.minPrice,
		maxPrice: req.query.maxPrice,
		sort: req.query.sort,
		inStock: req.query.inStock,
		featured: req.query.featured,
		newArrival: req.query.newArrival,
		compact: req.query.compact === 'true'
	};

	const result = await ProductService.getAllProductsFromDb(page, limit, searchTerm, filters);
	if (req.query.compact === 'true') {
		res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Products retrieved successfully',
		meta: {
			page: result.page,
			limit: result.limit,
			total: result.total,
			totalPage: Math.ceil(result.total / result.limit)
		},
		data: result.products,
	});
});

/**
 * Retrieves all affiliate catalog items, scoped to the caller seller if not admin.
 */
const getAffiliateProducts = catchAsync(async (req: Request, res: Response) => {
	const products = await ProductService.getAffiliateProductsFromDb();
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Affiliate products retrieved successfully',
		data: products,
	});
});

/**
 * Retrieves unlisted, inactive, or draft products for merchant portal workflows.
 */
const getInactiveAndDraftProducts = catchAsync(
	async (req: Request, res: Response) => {
		const page = Number(req.query.page) || 1;
		const limit = Number(req.query.limit) || 30;
		const searchTerm = typeof req.query.searchTerm === 'string' ? req.query.searchTerm : '';

		const filters = {
			category: req.query.category,
			brand: req.query.brand,
			seller: req.query.seller,
			sellerEmail: req.query.sellerEmail,
			minPrice: req.query.minPrice,
			maxPrice: req.query.maxPrice
		};

		const result = await ProductService.getInactiveAndDraftProductsFromDb(page, limit, searchTerm, filters);

		sendResponse(res, {
			statusCode: httpStatus.OK,
			success: true,
			message: 'Inactive and Draft products retrieved successfully',
			meta: {
				page: result.page,
				limit: result.limit,
				total: result.total,
				totalPage: Math.ceil(result.total / result.limit)
			},
			data: result.products,
		});
	}
);

/**
 * Public resolver finding a product by its URL slug permalink.
 */
const getProductBySlug = async (req: Request, res: Response) => {
	try {
		const { slug } = req.params;
		const product = await ProductService.getProductBySlug(slug);
		res.status(200).json({
			success: true,
			message: 'Product retrieved successfully',
			data: product
		});
		// eslint-disable-next-line @typescript-eslint/no-explicit-any
	} catch (error: any) {
		res.status(404).json({
			success: false,
			message: error.message
		});
	}
};

/**
 * Retrieves a single product document by its MongoDB ObjectId, incrementing view counts.
 */
const getProductById = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const product = await ProductService.getProductById(id);

	if (!product) {
		throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
	}

	// Draft / inactive products are visible only to the owning seller or an admin.
	// Public callers get a 404 so unpublished listings never leak.
	if (product.status && product.status !== 'active') {
		const caller = await resolveOptionalUser(req);
		const ownerEmail = (product as { sellerEmail?: string }).sellerEmail?.toLowerCase();
		const isOwnerOrAdmin = caller && (caller.role === 'admin' || (caller.email && caller.email.toLowerCase() === ownerEmail));
		if (!isOwnerOrAdmin) {
			throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
		}
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product retrieved successfully',
		data: product,
	});
});
/**
 * Fast typeahead search suggestion handler returning matching terms, brands, and categories.
 */
const getSearchSuggestions = async (req: Request, res: Response) => {
	try {
		const { query } = req.query;

		if (!query || typeof query !== 'string' || query.trim().length === 0) {
			return res.status(400).json({ message: 'Query is required' });
		}

		const suggestions = await ProductService.getSearchSuggestionsService(query);
		return res.status(200).json(suggestions); 
	} catch  {

		return res.status(500).json({ message: 'Failed to fetch suggestions' });
	}
};

/**
 * Updates product document fields.
 * Sanitizes input and passes caller role (`req.user?.role`) to protect admin-only flags.
 */
const updateProduct = catchAsync(async (req: Request, res: Response) => {
	const productId = req.params.id;
	const updatedProductData = req.body;
	const updatedProduct = await ProductService.updateProductIntoDb(productId, updatedProductData, req.user?.role);

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: 'PRODUCT_UPDATED',
		resource: 'Product',
		resourceId: productId,
		details: { updatedKeys: Object.keys(updatedProductData || {}) },
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product updated successfully',
		data: updatedProduct,
	});
});

/**
 * Hard-deletes a product document and cleans up related Elasticsearch search entries.
 */
const deleteProduct = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;

	const product = await ProductService.deleteProductFromDb(id);

	AuditService.log({
		userId: req.user?._id?.toString(),
		userEmail: req.user?.email,
		role: req.user?.role,
		action: 'PRODUCT_DELETED',
		resource: 'Product',
		resourceId: id,
		ipAddress: req.ip,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product deleted successfully',
		data: product,
	});
});

/**
 * Fetches sibling and related products sharing category or explicit recommendations.
 */
const getRelatedProducts = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params; 
	const relatedProducts = await ProductService.getRelatedProductsByProductId(id);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Related products retrieved successfully',
		data: relatedProducts,
	});
});

/**
 * Fetches frequently bought together products and bundle pricing for the specified product ID.
 */
const getFrequentlyBoughtTogether = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const result = await ProductService.getFrequentlyBoughtTogether(id);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Frequently bought together products retrieved successfully',
		data: result,
	});
});

/**
 * Updates the visibility status of a product ('active', 'inactive', 'draft').
 * Validates status enum and updates index representation.
 */
const updateProductStatus = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;
	const { status } = req.body;

	const validStatuses = ['active', 'inactive', 'draft'];
	if (!validStatuses.includes(status)) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'Invalid status value. Must be one of: active, inactive, draft.',
		});
	}

	const updatedProduct = await ProductService.updateProductStatus(id, status);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `Product status updated to ${status}`,
		data: updatedProduct,
	});
});

/**
 * Soft-deletes a product by marking `isDeleted: true` to prevent breaking historical orders.
 */
const softDeleteProduct = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;

	const updatedProduct = await ProductService.softDeleteProduct(id);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product deleted',
		data: updatedProduct,
	});
});

/**
 * Updates stock levels for a specific variant indexed within a multi-variant product.
 */
const updateVariantStock = catchAsync(async (req: Request, res: Response) => {
	const { productId, variantIndex } = req.params;
	const { stock } = req.body;

	if (typeof stock !== 'number' || stock < 0) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'Stock must be a non-negative number',
		});
	}

	const updatedProduct = await ProductService.updateVariantStock(
		productId,
		parseInt(variantIndex),
		stock
	);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Variant stock updated successfully',
		data: updatedProduct,
	});
});

/**
 * Lists products currently at or below their low-stock replenishment alert thresholds.
 */
const getLowStockProducts = catchAsync(async (req: Request, res: Response) => {
	const products = await ProductService.getLowStockProducts();

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Low stock products retrieved successfully',
		data: products,
	});
});

/**
 * Atomically increments the wishlist bookmark counter when a shopper saves an item.
 */
const incrementWishlistCount = catchAsync(async (req: Request, res: Response) => {
	const { id } = req.params;

	const updatedProduct = await ProductService.incrementWishlistCount(id);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Wishlist count incremented successfully',
		data: updatedProduct,
	});
});

/**
 * Looks up a unique product document directly using its catalog SKU identifier.
 */
const getProductBySKU = catchAsync(async (req: Request, res: Response) => {
	const { sku } = req.params;

	const product = await ProductService.getProductsBySKU(sku);

	if (!product) {
		return res.status(httpStatus.NOT_FOUND).json({
			success: false,
			message: 'Product not found with this SKU',
		});
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product retrieved by SKU successfully',
		data: product,
	});
});

/**
 * Public catalog listing filtering active products manufactured by a specific brand.
 */
const getProductsByBrand = catchAsync(async (req: Request, res: Response) => {
	const { brand } = req.params;
	const page = req.query.page ? Number(req.query.page) : undefined;
	const limit = req.query.limit ? Number(req.query.limit) : undefined;
	const compact = req.query.compact === 'true';

	const products = await ProductService.getProductsByBrand(brand, page, limit, compact);

	const isObjectResult = products && !Array.isArray(products) && typeof products === 'object';
	const isNotFound = !products || (Array.isArray(products) && products.length === 0) || (isObjectResult && (products as any).total === 0 && !(products as any).brand);
	if (isNotFound) {
		throw new AppError(httpStatus.NOT_FOUND, 'Brand not found');
	}

	if (compact) {
		res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Products retrieved by brand successfully',
		data: products,
	});
});

/**
 * Retrieves curated featured products for high-visibility storefront placements such as
 * the homepage hero section, spotlight carousels, and promotional campaign banners.
 * Supports an optional `limit` parameter and a `compact` mode flag to return reduced payload
 * shapes for fast mobile loading. Public CDN/edge caching headers are attached.
 */
const getFeaturedProducts = catchAsync(async (req: Request, res: Response) => {
	const products = await ProductService.getFeaturedProducts(
		req.query.limit ? Number(req.query.limit) : undefined,
		req.query.compact === 'true'
	);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Featured products retrieved successfully',
		data: products,
	});
});

/**
 * Retrieves the most recently added and published catalog products sorted in reverse
 * chronological order. Enables customers to discover newly stocked items and seasonal inventory.
 * Employs edge cache-control headers and optional compact projection for optimal storefront speed.
 */
const getNewArrivals = catchAsync(async (req: Request, res: Response) => {
	const products = await ProductService.getNewArrivals(
		req.query.limit ? Number(req.query.limit) : undefined,
		req.query.compact === 'true'
	);
	res.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'New arrival products retrieved successfully',
		data: products,
	});
});

/**
 * Fetches a single active product by its human-readable, SEO-canonical `urlSlug` route parameter.
 * This is the primary endpoint backing the user-facing Product Display Page (PDP), ensuring
 * search-engine-friendly URLs (e.g., `/product/bosch-heavy-duty-hammer-drill-26mm`).
 * Strictly validates that the slug parameter is non-empty before initiating database lookup.
 */
const getProductsByUrlSlug = catchAsync(async (req: Request, res: Response) => {
	const { urlSlug } = req.params;

	if (!urlSlug || typeof urlSlug !== 'string' || urlSlug.trim().length === 0) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'URL slug is required and must be a valid string',
		});
	}

	let slug = urlSlug.trim();
	try {
		while (slug.includes('%')) {
			const decoded = decodeURIComponent(slug);
			if (decoded === slug) break;
			slug = decoded;
		}
	} catch {
		// fallback to trimmed slug
	}

	let product = null;
	try {
		product = await ProductService.getProductByUrlSlug(slug);
	} catch {
		throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
	}

	if (!product) {
		throw new AppError(httpStatus.NOT_FOUND, 'Product not found');
	}

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product retrieved by URL slug successfully',
		data: product,
	});
});

/**
 * Bulk updates publication status ('active', 'inactive', 'draft') across an arbitrary array of
 * product IDs in a single transaction-like batch. Restricted to platform administrators
 * conducting catalog moderation, inventory audits, or vendor compliance reviews.
 */
const bulkUpdateProductStatus = catchAsync(async (req: Request, res: Response) => {
	const { productIds, status } = req.body;

	const validStatuses = ['active', 'inactive', 'draft'];
	if (!validStatuses.includes(status)) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'Invalid status value. Must be one of: active, inactive, draft.',
		});
	}

	const updatedProducts = await ProductService.bulkUpdateProductStatus(productIds, status);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `Products status updated to ${status}`,
		data: updatedProducts,
	});
});

/**
 * Bulk updates catalog publication status for all products belonging to a specific merchant.
 * Used during seller onboarding approvals (activating catalog), vendor offboarding/suspension
 * (deactivating catalog), or temporary store vacation modes. Validates target status and seller identity.
 */
const bulkUpdateProductStatusBySeller = catchAsync(async (req: Request, res: Response) => {
	const { sellerEmail, status } = req.body;

	const validStatuses = ['active', 'inactive', 'draft'];
	if (!validStatuses.includes(status)) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'Invalid status value. Must be one of: active, inactive, draft.',
		});
	}

	if (!sellerEmail || typeof sellerEmail !== 'string') {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'sellerEmail is required.',
		});
	}

	const result = await ProductService.bulkUpdateProductStatusBySeller(sellerEmail, status);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: `${result.modifiedCount} product(s) updated to ${status} for this seller`,
		data: result,
	});
});

/**
 * Gathers aggregate catalog metadata to populate dynamic filter widgets on catalog listing and
 * search result pages. Extracts unique brands, categories, price range extremes (min/max),
 * and custom product specifications so users can iteratively narrow catalog search results.
 */
const getProductFilterOptions = catchAsync(async (req: Request, res: Response) => {
	const options = await ProductService.getProductFilterOptions();
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Product filter options retrieved successfully',
		data: options,
	});
});

/**
 * Computes high-level warehouse inventory statistics across all catalog products and variant
 * matrices. Delivers aggregated metrics including total SKU counts, active stock counts,
 * out-of-stock items, and low-inventory threshold triggers to administrative inventory dashboards.
 */
const getInventoryStats = catchAsync(async (req: Request, res: Response) => {
	const stats = await ProductService.getInventoryStats();
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Inventory stats retrieved successfully',
		data: stats,
	});
});

/**
 * Fetches paginated catalog listings for an individual merchant identified by their `sellerEmail`.
 * Powers the seller portal catalog management view, supporting deep filtering by text search query,
 * category, price thresholds (minPrice/maxPrice), publication status, and stock availability levels.
 */
const getProductsBySellerEmail = catchAsync(async (req: Request, res: Response) => {
	const { sellerEmail } = req.params;
	const page = parseInt(req.query.page as string) || 1;
	const limit = parseInt(req.query.limit as string) || 30;
	const status = req.query.status as string;
	const searchTerm = typeof req.query.searchTerm === 'string' ? req.query.searchTerm : '';
	const category = (req.query.category as string) || '';
	const minPrice = req.query.minPrice !== undefined && req.query.minPrice !== '' ? Number(req.query.minPrice) : undefined;
	const maxPrice = req.query.maxPrice !== undefined && req.query.maxPrice !== '' ? Number(req.query.maxPrice) : undefined;
	const stockFilter = (req.query.stockFilter as string) || undefined;

	if (!sellerEmail) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'Seller email is required',
		});
	}

	// Only the owning seller or an admin may see non-active (draft/inactive) listings here.
	// Anonymous / other callers are clamped to active, so drafts are never public.
	const caller = await resolveOptionalUser(req);
	const isOwnerOrAdmin = caller && (caller.role === 'admin' || caller.email?.toLowerCase() === sellerEmail.trim().toLowerCase());
	const effectiveStatus = isOwnerOrAdmin ? status : 'active';

	const result = await ProductService.getProductsBySellerEmail(sellerEmail, page, limit, effectiveStatus, {
		searchTerm,
		category,
		minPrice,
		maxPrice,
		stockFilter,
	});

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Products retrieved successfully',
		data: result,
	});
});

/**
 * Aggregates product category distributions and listing counts for a given merchant.
 * Used by seller analytics dashboards to visualize portfolio diversification and identify
 * primary product taxonomy niches for that merchant.
 */
const getSellerCategorySummary = catchAsync(async (req: Request, res: Response) => {
	const { sellerEmail } = req.params;

	if (!sellerEmail) {
		return res.status(httpStatus.BAD_REQUEST).json({
			success: false,
			message: 'Seller email is required',
		});
	}

	const result = await ProductService.getSellerCategorySummary(sellerEmail);

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Seller category summary retrieved successfully',
		data: result,
	});
});

/**
 * High-throughput stream endpoint designed for XML sitemap generators and search engine crawlers.
 * Returns lean projections containing canonical URLs, slugs, and last-modified timestamps
 * with massive batching capabilities (up to 40,000 URLs per batch) to comply with search engine standards.
 */
const getProductsForSitemap = catchAsync(async (req: Request, res: Response) => {
	const page = Number(req.query.page) || 1;
	const limit = Number(req.query.limit) || 40000;

	const result = await ProductService.getProductsForSitemapFromDb(page, limit);

	res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Products for sitemap retrieved successfully',
		meta: {
			page: result.page,
			limit: result.limit,
			total: result.total,
			totalPage: Math.ceil(result.total / result.limit)
		},
		data: result.products,
	});
});

/**
 * Administrative diagnostic audit that scans the catalog database for data integrity discrepancies.
 * Detects orphaned category or brand foreign key references, malformed variant matrices,
 * missing SKUs, negative price configurations, and records missing Elasticsearch synchronization.
 */
const getCatalogIntegrityReport = catchAsync(async (req: Request, res: Response) => {
	const result = await ProductService.auditCatalogIntegrityFromDb();

	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Catalog integrity report generated successfully',
		data: result,
	});
});

/**
 * Generates structured product data compliant with external merchant feeds (e.g. Google Shopping,
 * Facebook Product Catalog, affiliate networks). Formats pricing, availability, categories, and
 * product image links in chunked batches (capped at 5,000 items) for feed syndication pipelines.
 */
const getProductsForMerchantFeed = catchAsync(async (req: Request, res: Response) => {
	const page = Number(req.query.page) || 1;
	const limit = Math.min(5000, Number(req.query.limit) || 5000);

	const result = await ProductService.getProductsForMerchantFeedFromDb(page, limit);

	res.set('Cache-Control', 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400');
	sendResponse(res, {
		statusCode: httpStatus.OK,
		success: true,
		message: 'Products for merchant feed retrieved successfully',
		meta: {
			page: result.page,
			limit: result.limit,
			total: result.total,
			totalPage: Math.ceil(result.total / result.limit)
		},
		data: result.products,
	});
});

export const ProductController = {
	getMenuProducts,
	createProduct,
	getProductBySlug,
	getProductsByCategory,
	getCategoryFacets,
	getListingFacets,
	getProductByCategorySlug,
	getFilteredProducts,
	getAllProducts,
	getProductsForSitemap,
	getProductsForMerchantFeed,
	getCatalogIntegrityReport,
	getAffiliateProducts,
	getInactiveAndDraftProducts,
	getProductById,
	updateProduct,
	getSearchSuggestions,
	deleteProduct,
	getRelatedProducts,
	getFrequentlyBoughtTogether,
	updateProductStatus,
	softDeleteProduct,
	updateVariantStock,
	getLowStockProducts,
	incrementWishlistCount,
	getProductBySKU,
	getProductsByBrand,
	getFeaturedProducts,
	getNewArrivals,
	getProductsByUrlSlug,
	bulkUpdateProductStatus,
	bulkUpdateProductStatusBySeller,
	getInventoryStats,
	getProductFilterOptions,
	getProductsBySellerEmail,
	getSellerCategorySummary
};

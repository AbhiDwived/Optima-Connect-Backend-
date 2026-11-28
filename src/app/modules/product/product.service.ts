
import { Types } from "mongoose";
import { getStoreSeller } from '../seller/seller.store';
import { User } from "../user/user.model";
import { TProduct } from "./product.interface";
import Product from "./product.model";
import Category from "../category/category.model";
import Brand from "../brand/brand.model";
import Review from "../review/review.model";
import Checkout from "../checkout/checkout.model";
import { emailShell, statusPill, kvTable } from "../../utils/emailLayout";
import { NotificationDispatcher } from "../../notifications/notificationService";
import { Seller } from "../seller/seller.model";
import config from "../../config";
import DOMPurify from 'isomorphic-dompurify';
import { submitToIndexNow } from "../../utils/indexnow";
import { searchProductIds, suggestProductIds } from "../../elasticsearch/product.search";
import logger from '../../utils/logger';
import slugify from 'slugify';
import { memoryCache } from "../../utils/memoryCache";
import { RedirectRule } from "../marketing/technicalSeo/technicalSeo.model";
import { triggerOnDemandRevalidation } from "../../utils/revalidation";

/**
 * Triggers on-demand ISR revalidation and Cloudflare URL purging across all affected
 * storefront landing pages (home, product detail, category, brand, store) after catalog mutations.
 */
function revalidateProductPaths(product: any, source: string) {
	if (!product) return;
	const paths: string[] = ['/'];
	const slug = product.urlSlug || (product._id ? String(product._id) : '');
	if (slug) {
		paths.push(`/product/${slug}`);
	}
	if (product.category) {
		const catSlug = slugify(product.category, { lower: true, remove: /[^\w\s-]/g });
		paths.push(`/category/${catSlug}`);
	}
	if (product.brand) {
		const brandSlug = slugify(product.brand, { lower: true, remove: /[^\w\s-]/g });
		paths.push(`/brand/${brandSlug}`);
	}
	if (product.sellerName) {
		const storeSlug = slugify(product.sellerName, { lower: true, remove: /[^\w\s-]/g });
		paths.push(`/stores/${storeSlug}`);
	}
	triggerOnDemandRevalidation({ paths, source }).catch((err) =>
		logger.warn('Failed on-demand revalidation trigger:', err?.message)
	);
}

/**
 * Normalizes SKU strings by trimming extraneous whitespace and converting internal spaces
 * into hyphens. Ensures consistent alphanumeric inventory keys compatible with warehouse
 * barcode scanners, ERP systems, and search queries.
 */
function sanitizeSku(raw: unknown): string {
	return raw
		? raw.toString().trim().replace(/\s+/g, '-')
		: '';
}

/**
 * Computes live rating statistics directly from the Review collection using MongoDB aggregation.
 * Bypasses potentially stale counters cached on the Product document to guarantee accurate
 * real-time average star ratings (rounded to 1 decimal place) and verified review counts.
 */
async function getLiveRatingStats(productId: Types.ObjectId | string): Promise<{ rating: number; totalReviews: number }> {
	const [stats] = await Review.aggregate([
		{ $match: { productId: new Types.ObjectId(productId) } },
		{ $group: { _id: null, avgRating: { $avg: "$rating" }, count: { $sum: 1 } } },
	]);
	if (!stats || !stats.count) return { rating: 0, totalReviews: 0 };
	return { rating: Math.round(stats.avgRating * 10) / 10, totalReviews: stats.count };
}

/**
 * Persists a new product into the database with multi-tier sanitization, authorization enforcement,
 * search engine notification, and email notifications:
 * 1. Role Authorization: Non-admin users cannot self-approve listings or set promotional flags;
 *    their listings are sandboxed with status forced to default ('draft'/'pending') and sellerEmail
 *    bound to the authenticated user's session email.
 * 2. XSS Prevention: DOMPurify sanitizes rich-text descriptions to eliminate stored cross-site scripting.
 * 3. Inventory Keying: Automatically generates a timestamped collision-resistant SKU if omitted.
 * 4. Taxonomy Normalization: Validates and binds hierarchical MongoDB ObjectIds for slugs and sub-slugs.
 * 5. Instant SEO Ping: Dispatches an asynchronous IndexNow ping to alert search engines (Bing, Yandex).
 * 6. Multi-Party Notification: Sends receipt confirmation to the merchant and pending review alerts to admin.
 */
/** Fills mainCategory/subcategory on a product payload from its `category` (a sub-category or main category name). */
const applyCategoryHierarchy = async (data: Record<string, any>) => {
	if (!data || typeof data.category !== 'string' || !data.category.trim()) return;
	const cat = await Category.findOne({ name: data.category.trim() }).select('name isMainCategory parentCategory').lean<any>();
	if (!cat) return;
	if (cat.isMainCategory) {
		data.mainCategory = cat.name;
		data.subcategory = '';
	} else if (cat.parentCategory) {
		const parent = await Category.findById(cat.parentCategory).select('name').lean<any>();
		data.mainCategory = parent?.name || '';
		data.subcategory = cat.name;
	}
};

const createProductIntoDb = async (productData: Partial<TProduct>, callerRole?: string, callerEmail?: string) => {

	if (!productData || typeof productData !== 'object') {
		throw new Error('Invalid product data');
	}

	const sanitizedData: ProductPayload = { ...productData };

	if (callerRole === 'admin') {
		// Single-vendor store: every product an admin creates belongs to the store profile.
		const store = await getStoreSeller();
		if (store) {
			const storeUser = await User.findOne({ email: store.userEmail }).select('_id phone');
			sanitizedData.sellerEmail = store.userEmail;
			sanitizedData.sellerName = store.brand?.name || sanitizedData.sellerName;
			if (storeUser) (sanitizedData as Record<string, unknown>).sellerId = storeUser._id;
		}
	}

	if (callerRole !== 'admin') {
		delete sanitizedData.status;
		delete sanitizedData.isFeatured;
		delete sanitizedData.sellerId;
		if (callerEmail) {
			sanitizedData.sellerEmail = callerEmail;
		}
	}
	if (sanitizedData.name) {
		sanitizedData.name = DOMPurify.sanitize(sanitizedData.name.toString());
	}
	if (sanitizedData.description) {
		sanitizedData.description = DOMPurify.sanitize(sanitizedData.description.toString());
	}
	if (sanitizedData.longDescription) {
		sanitizedData.longDescription = DOMPurify.sanitize(sanitizedData.longDescription.toString());
	}

	if (!sanitizedData.sku) {
		sanitizedData.sku = `PRD-${Date.now()}-${Math.random().toString(36).substr(2, 5).toUpperCase()}`;
	} else {
		sanitizedData.sku = sanitizeSku(sanitizedData.sku);
	}

	const typedData: Record<string, unknown> = sanitizedData;
	if (typedData.slug) {
		if (typeof typedData.slug === 'string') {
			if (Types.ObjectId.isValid(typedData.slug)) {
				typedData.slug = new Types.ObjectId(typedData.slug);
			} else {
				delete typedData.slug;
			}
		}
	} else if (typedData.slug === null || typedData.slug === '') {
		delete typedData.slug;
	}

	if (typedData.subSlug) {
		if (typeof typedData.subSlug === 'string') {
			if (Types.ObjectId.isValid(typedData.subSlug)) {
				typedData.subSlug = new Types.ObjectId(typedData.subSlug);
			} else {
				delete typedData.subSlug;
			}
		}
	} else if (typedData.subSlug === null || typedData.subSlug === '') {
		delete typedData.subSlug;
	}

	await applyCategoryHierarchy(typedData);
	const newProduct = new Product(typedData);
	try {
		await newProduct.save();

		const productUrl = `${config.domain_url || 'https://www.optimaconnect.in'}/product/${newProduct.urlSlug || newProduct._id}`;
		submitToIndexNow([productUrl]).catch((err) => logger.error('IndexNow creation submit failed:', err?.message));
		revalidateProductPaths(newProduct, 'createProductIntoDb');
	} catch (error) {
		throw new Error(`Failed to create product: ${error instanceof Error ? error.message : 'Unknown error'}`);
	}

	if (newProduct.sellerEmail) {
		const sellerName = newProduct?.sellerName || 'Seller';
		const productName = newProduct?.name || 'your product';

		const subject = `Product Submission Received: ${productName}`;
		const body = `
			<p style="margin:0 0 16px;">Hello ${sellerName}, thank you for submitting <strong>${productName}</strong> to Optima Connect.</p>
			${statusPill('Under Review', 'pending')}
			<p style="margin:18px 0 0;">Our admin team will review it shortly. You'll receive an email as soon as it's approved and made live.</p>
		`;

		NotificationDispatcher.notifyEmail({
			event: 'product.submitted-seller-ack',
			to: newProduct.sellerEmail,
			subject,
			html: emailShell(body, { eyebrow: 'Product Submission', title: 'Your product is under review' }),
		}).catch((err) => logger.error('Product submission seller email failed:', err?.message));
	}

	const adminEmail = config.admin_email;
	if (adminEmail) {
		const productName = newProduct?.name || 'a product';
		const sellerName = newProduct?.sellerName || 'Unknown Seller';
		const sellerEmail = newProduct?.sellerEmail || 'No Email';

		const subject = `New Product Pending Review: ${productName}`;
		const body = `
			<p style="margin:0 0 16px;">A new product has been submitted and needs review.</p>
			${kvTable([
				['Product', productName],
				['Seller', sellerName],
				['Seller Email', sellerEmail],
			])}
			<p style="margin:18px 0 0;">Please review and approve this product from the admin dashboard.</p>
		`;

		NotificationDispatcher.notifyEmail({
			event: 'product.submitted-admin-alert',
			to: adminEmail,
			subject,
			html: emailShell(body, { eyebrow: 'Admin Alert', title: 'New product pending review' }),
		}).catch((err) => logger.error('Product submission admin email failed:', err?.message));
	}

	return newProduct;
};

/**
 * Retrieves all active products belonging to a given category name or slug.
 * Case-insensitive regex matching is applied if an exact slug match is not directly resolved.
 */
const getProductsByCategory = async (category: string) => {

	const categoryDoc = await Category.findOne({ slug: category.toLowerCase() }).lean();
	const categoryName = categoryDoc?.name;

	const products = await Product.find({
		category: categoryName
			? categoryName
			: { $regex: new RegExp(`^${category}$`, "i") },
		status: "active", // ✅ Only get active products
	})
		.lean()
		.exec();

	if (!products.length) {
		throw new Error("No products found for this category");
	}

	return products;
};

/** Free-form product payload from the client, sanitized field-by-field before persistence. */
type ProductPayload = Partial<TProduct> & Record<string, unknown>;

/** Loosely-typed query-string filters accepted by the catalog listing endpoints. */
type ProductListFilters = Record<string, unknown>;

/** Mongo match stage under construction; `price` is populated incrementally with range operators. */
type ProductMatchQuery = Record<string, unknown> & { price?: { $gte?: number; $lte?: number } };

/**
 * Field selection list defining the minimum attributes needed to render product cards on listing
 * grids, recommendation carousels, and search result previews without fetching bulky description HTML.
 */
const PRODUCT_CARD_FIELDS = [
	'_id', 'name', 'price', 'discountPrice', 'discountPercentage', 'finalPrice',
	'productImages', 'category', 'brand', 'stockQuantity', 'stock', 'status',
	'sellerEmail', 'sellerName', 'urlSlug', 'sku', 'averageRating',
	'totalReviews', 'rating', 'variants', 'isFeatured', 'isNewArrival', 'createdAt',
	'slug', 'subSlug', 'gstRate', 'hsnCode', 'isPriceOnRequest', 'priceNeedsReview'
].join(' ');

/**
 * Mongoose projection mapping that corresponds to PRODUCT_CARD_FIELDS for aggregation pipelines.
 */
const PRODUCT_CARD_PROJECTION = {
	_id: 1,
	name: 1,
	price: 1,
	isPriceOnRequest: 1,
	priceNeedsReview: 1,
	discountPrice: 1,
	discountPercentage: 1,
	finalPrice: 1,
	productImages: 1,
	category: 1,
	brand: 1,
	stockQuantity: 1,
	stock: 1,
	status: 1,
	sellerEmail: 1,
	sellerName: 1,
	urlSlug: 1,
	sku: 1,
	averageRating: 1,
	totalReviews: 1,
	rating: 1,
	variants: 1,
	isFeatured: 1,
	isNewArrival: 1,
	createdAt: 1,
	slug: 1,
	subSlug: 1,
	gstRate: 1,
	hsnCode: 1,
};

/**
 * Resolves a URL category slug (e.g., 'power-tools') to its canonical category display name
 * (e.g., 'Power Tools') from the Category database collection.
 */
const resolveCategoryName = async (category: string): Promise<string> => {
	const lower = category.toLowerCase().trim();
	const cacheKey = `category:name:${lower}`;
	const cached = memoryCache.get<string>(cacheKey);
	if (cached) return cached;

	if (lower === 'air-blower' || lower === 'air-blowers') {
		memoryCache.set(cacheKey, 'Air Blowers', 600);
		return 'Air Blowers';
	}
	if (lower === 'connector') {
		memoryCache.set(cacheKey, 'Connectors', 600);
		return 'Connectors';
	}

	const categoryDoc = await Category.findOne({ slug: lower })
		.select('name')
		.lean();
	const resolved = categoryDoc?.name || category;
	memoryCache.set(cacheKey, resolved, 600);
	return resolved;
};

/**
 * Paginated category listing retrieval tailored for category landing pages.
 * Enforces safe boundary limits (page >= 1, limit <= 60) and applies secondary sorting
 * by discount percentage and creation date to feature top deals and fresh catalog items.
 */
/**
 * Category names a listing should include: a main category expands to all of its
 * sub-categories; any other category resolves to its own name.
 */
const resolveCategoryNames = async (category: string): Promise<string[]> => {
	const lower = category.toLowerCase().trim();
	const cacheKey = `category:names:${lower}`;
	const cached = memoryCache.get<string[]>(cacheKey);
	if (cached) return cached;
	const doc = await Category.findOne({ slug: lower }).select('_id name isMainCategory').lean<any>();
	let names: string[];
	if (doc?.isMainCategory) {
		const children = await Category.find({ parentCategory: doc._id }).select('name').lean<any[]>();
		names = children.map((c) => c.name);
		if (names.length === 0) names = [doc.name];
	} else {
		names = [await resolveCategoryName(category)];
	}
	memoryCache.set(cacheKey, names, 600);
	return names;
};

/**
 * Light product lists for the homepage category menu: every active product of every
 * sub-category under one main category, highest price first, grouped by sub-category slug.
 * One request per main category; cached for 30 minutes.
 */
const getMenuProductsForMain = async (mainSlug: string) => {
	const key = `menu:products:${mainSlug.toLowerCase()}`;
	const cached = memoryCache.get<Record<string, any[]>>(key);
	if (cached) return cached;

	const main = await Category.findOne({ slug: mainSlug.toLowerCase() }).select('_id').lean<any>();
	if (!main) return {};
	const subs = await Category.find({ parentCategory: main._id }).select('name slug').lean<any[]>();
	const slugByName = new Map(subs.map((c) => [c.name, c.slug]));

	const products = await Product.find({
		category: { $in: subs.map((c) => c.name) },
		status: 'active',
		isDeleted: { $ne: true },
	})
		.select({ name: 1, brand: 1, urlSlug: 1, finalPrice: 1, price: 1, isPriceOnRequest: 1, category: 1, productImages: { $slice: 1 } })
		.sort({ finalPrice: -1, price: -1, _id: 1 })
		.lean<any[]>();

	const grouped: Record<string, any[]> = {};
	for (const p of products) {
		const slug = slugByName.get(p.category);
		if (!slug) continue;
		(grouped[slug] ||= []).push({
			_id: p._id,
			name: p.name,
			brand: p.brand,
			urlSlug: p.urlSlug,
			finalPrice: p.finalPrice,
			price: p.price,
			isPriceOnRequest: p.isPriceOnRequest,
			image: Array.isArray(p.productImages) ? p.productImages[0] : undefined,
		});
	}
	memoryCache.set(key, grouped, 1800);
	return grouped;
};

/** Pre-builds the menu product lists for every main category so the first hover is instant. */
export const warmMenuProducts = async () => {
	const mains = await Category.find({ isMainCategory: true }).select('slug').lean<any[]>();
	for (const m of mains) {
		memoryCache.delete(`menu:products:${m.slug}`);
		await getMenuProductsForMain(m.slug).catch(() => undefined);
	}
};

const getProductsByCategoryPage = async (
	category: string,
	page: number = 1,
	limit: number = 30,
	sort: 'default' | 'price_desc' = 'default',
) => {
	const safePage = Math.max(1, page);
	const safeLimit = Math.min(100, Math.max(1, limit));
	const cacheKey = `products:category:${category.toLowerCase()}:p${safePage}:l${safeLimit}:${sort}`;
	const cached = memoryCache.get<{ products: any[]; total: number; page: number; limit: number }>(cacheKey);
	if (cached) return cached;

	const categoryNames = await resolveCategoryNames(category);
	const categoryName = categoryNames[0];

	// Try exact category match first for compound index { category: 1, status: 1, discountPercentage: -1, createdAt: -1, _id: 1 }
	let query: any = {
		category: categoryNames.length > 1 ? { $in: categoryNames } : categoryName,
		status: 'active',
		isDeleted: { $ne: true },
	};

	let total = await Product.countDocuments(query);
	if (total === 0) {
		query = {
			category: { $regex: new RegExp(`^${categoryName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
			status: 'active',
			isDeleted: { $ne: true },
		};
		total = await Product.countDocuments(query);
	}

	const products = await Product.find(query)
		.select(PRODUCT_CARD_FIELDS)
		.sort(sort === 'price_desc' ? { finalPrice: -1, price: -1, _id: 1 } : { discountPercentage: -1, createdAt: -1, _id: 1 })
		.skip((safePage - 1) * safeLimit)
		.limit(safeLimit)
		.lean();

	const result = { products, total, page: safePage, limit: safeLimit };
	memoryCache.set(cacheKey, result, 180);
	return result;
};

/**
 * Aggregates brand counts within a specific category to power dynamic faceted sidebar filters.
 * Returns distinct brands with their associated active listing count, sorted by popularity.
 */
const getCategoryFacets = async (category: string) => {
	const cacheKey = `facets:category:${category.toLowerCase()}`;
	const cached = memoryCache.get<{ brands: Array<{ name: string; count: number }> }>(cacheKey);
	if (cached) return cached;

	const categoryNames = await resolveCategoryNames(category);
	const brands = await Product.aggregate([
		{
			$match: {
				category: categoryNames.length > 1
					? { $in: categoryNames }
					: { $regex: new RegExp(`^${categoryNames[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
				status: 'active',
				isDeleted: { $ne: true },
				brand: { $type: 'string', $ne: '' },
			},
		},
		{ $group: { _id: { $toLower: '$brand' }, name: { $first: '$brand' }, count: { $sum: 1 } } },
		{ $sort: { count: -1, name: 1 } },
	]);
	const result = { brands: brands.map(({ name, count }) => ({ name, count })) };
	memoryCache.set(cacheKey, result, 300);
	return result;
};

const escRe = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Mongo match for the storefront listing filters (category, brand, price, stock, featured, new). */
const buildListingMatch = async (filters: ProductListFilters, skip: { category?: boolean; brand?: boolean } = {}) => {
	const match: Record<string, unknown> = { status: 'active', isDeleted: { $ne: true } };
	if (filters.category && !skip.category) {
		const raw = String(filters.category).trim();
		const doc = await Category.findOne({
			$or: [{ slug: raw.toLowerCase() }, { name: { $regex: new RegExp(`^${escRe(raw)}$`, 'i') } }],
		}).select('name slug isMainCategory').lean<any>();
		const names = doc?.isMainCategory ? await resolveCategoryNames(doc.slug) : [doc?.name || raw];
		match.category = { $in: names.map((n: string) => new RegExp(`^${escRe(n)}$`, 'i')) };
	}
	if (filters.brand && !skip.brand) {
		const raw = String(filters.brand).split(',').map((b) => b.trim()).filter(Boolean);
		if (raw.length) {
			const docs = await Brand.find({
				$or: [{ slug: { $in: raw.map((b) => b.toLowerCase()) } }, { name: { $in: raw.map((b) => new RegExp(`^${escRe(b)}$`, 'i')) } }],
			}).select('name slug').lean<any[]>();
			const names = new Set<string>(raw);
			docs.forEach((d) => d.name && names.add(d.name));
			match.brand = { $in: [...names].map((n) => new RegExp(`^${escRe(n)}$`, 'i')) };
		}
	}
	const minP = filters.minPrice !== undefined && filters.minPrice !== '' ? Number(filters.minPrice) : NaN;
	const maxP = filters.maxPrice !== undefined && filters.maxPrice !== '' ? Number(filters.maxPrice) : NaN;
	if (Number.isFinite(minP) || Number.isFinite(maxP)) {
		const range: { $gte?: number; $lte?: number } = {};
		if (Number.isFinite(minP)) range.$gte = minP;
		if (Number.isFinite(maxP)) range.$lte = maxP;
		match.finalPrice = range;
	}
	const truthy = (v: unknown) => v === true || v === 'true' || v === '1';
	if (truthy(filters.inStock)) match.stockQuantity = { $gt: 0 };
	if (truthy(filters.featured)) match.isFeatured = true;
	if (truthy(filters.newArrival)) match.isNewArrival = true;
	if (filters.searchTerm) {
		const r = { $regex: escRe(String(filters.searchTerm)), $options: 'i' };
		match.$or = [{ name: r }, { brand: r }, { category: r }];
	}
	return match;
};

/**
 * Counts for the listing sidebar: brands (with every filter except brand) and sub-categories
 * (with every filter except category), so each list only offers choices that return products.
 */
const getListingFacets = async (filters: ProductListFilters) => {
	const cacheKey = `facets:listing:${JSON.stringify(filters)}`;
	const cached = memoryCache.get<any>(cacheKey);
	if (cached) return cached;
	const [brandMatch, categoryMatch] = await Promise.all([
		buildListingMatch(filters, { brand: true }),
		buildListingMatch(filters, { category: true }),
	]);
	const [brands, categories] = await Promise.all([
		Product.aggregate([
			{ $match: { ...brandMatch, brand: { $type: 'string', $ne: '' } } },
			{ $group: { _id: { $toLower: { $trim: { input: '$brand' } } }, name: { $first: '$brand' }, count: { $sum: 1 } } },
			{ $sort: { count: -1, name: 1 } },
		]),
		Product.aggregate([
			{ $match: categoryMatch },
			{ $group: { _id: '$category', count: { $sum: 1 } } },
		]),
	]);
	const result = {
		brands: brands.map(({ name, count }: any) => ({ name: String(name).trim(), count })),
		categories: categories.filter((c: any) => c._id).map((c: any) => ({ name: c._id, count: c.count })),
	};
	memoryCache.set(cacheKey, result, 300);
	return result;
};

/**
 * Fetches a product matching both the category name and taxonomy slug.
 * Accesses the underlying MongoDB collection directly for high-speed raw retrieval.
 */
const getProductByCategorySlug = async (category: string, slug: string) => {
	const collection = Product.collection;
	const productDoc = await collection.findOne({
		category,
		slug: slug
	});

	if (!productDoc) {
		throw new Error("Product not found");
	}

	const product = await Product.findById(productDoc._id).lean().exec();
	return product;
};

/**
 * Simple multi-criteria product filter querying active, non-deleted products by
 * category and numerical price boundaries (minPrice / maxPrice).
 */
const getFilteredProducts = async (category?: string, minPrice?: number, maxPrice?: number) => {
	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const filter: { [key: string]: any } = {};

	if (category) {
		filter.category = category;
	}

	filter.status = 'active'; 
	filter.isDeleted = { $ne: true };

	if (minPrice !== undefined || maxPrice !== undefined) {
		filter.price = {};
		if (minPrice !== undefined) {
			filter.price.$gte = Number(minPrice);
		}
		if (maxPrice !== undefined) {
			filter.price.$lte = Number(maxPrice);
		}
	}

	const products = await Product.find(filter)
		.select('name price discountPrice productImages category slug')
		.lean();

	return products;
};

/**
 * Primary catalog search and faceted filtering engine for public storefront listings:
 * 1. Taxonomy & Brand Resolution: Converts URL slugs or raw strings into canonical database
 *    names using Category and Brand lookups to prevent broken filters.
 * 2. Hybrid Search Engine: Dispatches search terms to Elasticsearch (`searchProductIds`) for
 *    typo-tolerant, fuzzy relevance ranking. Falls back seamlessly to multi-field MongoDB regex.
 * 3. Compound Aggregation Pipeline: Executes a `$facet` stage to calculate both paginated product
 *    records and total matching counts within a single database round-trip.
 * 4. Relational Hydration: `$lookup` joins reviews (computing average rating and review counts),
 *    hierarchical taxonomy slugs, and verified seller profiles.
 * 5. Adaptive Projection: Applies lightweight `PRODUCT_CARD_PROJECTION` when `filters.compact`
 *    is requested, cutting response payload size significantly for mobile users.
 */
const getAllProductsFromDb = async (page: number = 1, limit: number = 30, searchTerm: string = '', filters: ProductListFilters = {}) => {
	const skip = (page - 1) * limit;

	const matchQuery: ProductMatchQuery = { status: 'active', isDeleted: { $ne: true } };

	let resolvedCategoryName: string | undefined = undefined;
	if (filters.category) {
		const rawCategory = String(filters.category).trim();
		const categoryDoc = await Category.findOne({
			$or: [
				{ slug: rawCategory.toLowerCase() },
				{ name: { $regex: new RegExp(`^${rawCategory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }
			]
		}).select('name slug isMainCategory').lean<any>();
		const catName: string = categoryDoc?.name || rawCategory;
		resolvedCategoryName = catName;
		// A main category has no products of its own: list the products of all its sub-categories.
		const subNames = categoryDoc?.isMainCategory ? await resolveCategoryNames(categoryDoc.slug || rawCategory) : [];
		if (subNames.length > 0) {
			matchQuery.category = { $in: subNames };
		} else {
			const escapedResolved = catName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			const escapedRaw = rawCategory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			if (escapedResolved.toLowerCase() === escapedRaw.toLowerCase()) {
				matchQuery.category = { $regex: new RegExp(`^${escapedResolved}$`, 'i') };
			} else {
				matchQuery.category = {
					$in: [new RegExp(`^${escapedResolved}$`, 'i'), new RegExp(`^${escapedRaw}$`, 'i')],
				};
			}
		}
	}

	let resolvedBrandNames: string[] | undefined = undefined;
	if (filters.brand) {
		const rawBrands = String(filters.brand).split(',').map((b: string) => b.trim()).filter(Boolean);
		if (rawBrands.length > 0) {
			const brandDocs = await Brand.find({
				$or: [
					{ slug: { $in: rawBrands.map((b) => b.toLowerCase()) } },
					{ name: { $in: rawBrands.map((b) => new RegExp(`^${b.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')) } }
				]
			}).select('name slug').lean();

			const brandMap = new Map<string, string>();
			brandDocs.forEach((doc) => {
				if (doc.slug) brandMap.set(doc.slug.toLowerCase(), doc.name);
				if (doc.name) brandMap.set(doc.name.toLowerCase(), doc.name);
			});

			const regexList: RegExp[] = [];
			resolvedBrandNames = [];
			for (const raw of rawBrands) {
				const resolved = brandMap.get(raw.toLowerCase()) || raw;
				resolvedBrandNames.push(resolved);
				const escapedResolved = resolved.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
				const escapedRaw = raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
				regexList.push(new RegExp(`^${escapedResolved}$`, 'i'));
				if (escapedResolved.toLowerCase() !== escapedRaw.toLowerCase()) {
					regexList.push(new RegExp(`^${escapedRaw}$`, 'i'));
				}
			}

			matchQuery.brand = regexList.length === 1 ? regexList[0] : { $in: regexList };
		}
	}

	let esResult: { ids: string[] } | null = null;
	if (searchTerm) {
		esResult = await searchProductIds(
			searchTerm,
			{
				statusIn: ['active'],
				excludeDeleted: true,
				category: resolvedCategoryName || (filters.category as string | undefined),
				brand: resolvedBrandNames || (filters.brand ? String(filters.brand).split(',').map((b: string) => b.trim()).filter(Boolean) : undefined),
				minPrice: filters.minPrice !== undefined ? Number(filters.minPrice) : undefined,
				maxPrice: filters.maxPrice !== undefined ? Number(filters.maxPrice) : undefined,
			},

			Math.max(1000, skip + limit)
		);
	}

	if (esResult) {

		matchQuery._id = { $in: esResult.ids.map((id) => new Types.ObjectId(id)) };
	} else if (searchTerm) {
		const searchRegex = { $regex: String(searchTerm).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
		matchQuery.$or = [
			{ name: searchRegex },
			{ description: searchRegex },
			{ brand: searchRegex },
			{ category: searchRegex }
		];
	}

	if (filters.seller) matchQuery.sellerName = { $regex: filters.seller, $options: 'i' };
	if (filters.sellerEmail) matchQuery.sellerEmail = { $regex: new RegExp(`^${String(filters.sellerEmail).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
	// Price filter uses the selling price shown on the cards (finalPrice).
	const minP = filters.minPrice !== undefined && filters.minPrice !== '' ? Number(filters.minPrice) : NaN;
	const maxP = filters.maxPrice !== undefined && filters.maxPrice !== '' ? Number(filters.maxPrice) : NaN;
	if (Number.isFinite(minP) || Number.isFinite(maxP)) {
		const range: { $gte?: number; $lte?: number } = {};
		if (Number.isFinite(minP)) range.$gte = minP;
		if (Number.isFinite(maxP)) range.$lte = maxP;
		matchQuery.finalPrice = range;
	}
	const truthy = (v: unknown) => v === true || v === 'true' || v === '1';
	if (truthy(filters.inStock)) matchQuery.stockQuantity = { $gt: 0 };
	if (truthy(filters.featured)) matchQuery.isFeatured = true;
	if (truthy(filters.newArrival)) matchQuery.isNewArrival = true;

	const sortSpecs: Record<string, Record<string, 1 | -1>> = {
		'price-asc': { finalPrice: 1, _id: 1 },
		'price-desc': { finalPrice: -1, _id: 1 },
		'newest': { createdAt: -1, _id: 1 },
		'name-asc': { name: 1, _id: 1 },
		'discount-desc': { discountPercentage: -1, createdAt: -1, _id: 1 }
	};

	const useRelevanceSort = Boolean(esResult) && !filters.sort;
	const sortStage = useRelevanceSort
		? [
			{ $addFields: { __relevanceRank: { $indexOfArray: [esResult!.ids, { $toString: '$_id' }] } } },
			{ $sort: { __relevanceRank: 1 as const } },
		]
		: [{ $sort: sortSpecs[String(filters.sort || '')] || sortSpecs['newest'] }];

	const result = await Product.aggregate([
		{
			$match: matchQuery
		},
		// Aggregation bypasses the schema's select:false, so drop the cost price explicitly.
		{ $unset: 'purchasePrice' },
		...sortStage,
		{
			$facet: {
				metadata: [{ $count: "total" }],
				data: [
					{ $skip: skip },
					{ $limit: limit },
					{
						$lookup: {
							from: 'reviews',
							localField: '_id',
							foreignField: 'productId',
							as: 'reviews'
						}
					},
					{
						$lookup: {
							from: 'slugs',
							localField: 'slug',
							foreignField: '_id',
							as: 'slug'
						}
					},
					{
						$lookup: {
							from: 'subslugs',
							localField: 'subSlug',
							foreignField: '_id',
							as: 'subSlug'
						}
					},
					{
						$lookup: {
							from: 'sellers',
							localField: 'sellerEmail',
							foreignField: 'userEmail',
							as: 'sellerProfile'
						}
					},
					{
						$addFields: {
							slug: { $arrayElemAt: ['$slug', 0] },
							subSlug: { $arrayElemAt: ['$subSlug', 0] },
							averageRating: { $avg: '$reviews.rating' },
							totalReviews: { $size: '$reviews' },

							sellerName: { $ifNull: [{ $arrayElemAt: ['$sellerProfile.brand.name', 0] }, '$sellerName'] }
						}
					},
					{
						$project: filters.compact
							? PRODUCT_CARD_PROJECTION
							: {
								reviews: 0,
								sellerProfile: 0,
								__relevanceRank: 0
							}
					}
				]
			}
		}
	]);

	return {
		products: result[0].data,
		total: result[0].metadata[0]?.total || 0,
		page,
		limit
	};
};

/**
 * Retrieves all active products configured with external affiliate marketing links.
 * Joins reviews and nested slugs so the frontend affiliate showcase displays full social proof
 * alongside direct referral links.
 */
const getAffiliateProductsFromDb = async () => {
	return await Product.aggregate([
		{
			$match: {
				status: 'active',
				affiliateLink: { $exists: true, $ne: '' } 
			}
		},
		{
			$lookup: {
				from: 'reviews',
				localField: '_id',
				foreignField: 'productId',
				as: 'reviews'
			}
		},
		{
			$lookup: {
				from: 'slugs',
				localField: 'slug',
				foreignField: '_id',
				as: 'slug'
			}
		},
		{
			$lookup: {
				from: 'subslugs',
				localField: 'subSlug',
				foreignField: '_id',
				as: 'subSlug'
			}
		},
		{
			$addFields: {
				slug: { $arrayElemAt: ['$slug', 0] },
				subSlug: { $arrayElemAt: ['$subSlug', 0] },
				averageRating: { $avg: '$reviews.rating' },
				totalReviews: { $size: '$reviews' }
			}
		},
		{

			$project: {
				name: 1,
				category: 1,
				price: 1,
				discountPrice: 1,
				brand: 1,
				productImages: 1,
				slug: 1,
				subSlug: 1,
				type: 1,
				affiliateLink: 1,
				stockQuantity: 1,
				stock: 1,
				sellerEmail: 1,
				sellerName: 1,
				averageRating: 1,
				totalReviews: 1
			}
		}
	]);
};

/**
 * Administrative catalog management query targeting non-live products ('inactive' and 'draft').
 * Supports administrative search via Elasticsearch relevance, faceted filtering by seller/brand/category,
 * and paginated faceted aggregation for moderation dashboards and merchant catalog audits.
 */
const getInactiveAndDraftProductsFromDb = async (page: number = 1, limit: number = 30, searchTerm: string = '', filters: ProductListFilters = {}) => {
	const skip = (page - 1) * limit;

	const matchQuery: ProductMatchQuery = { status: { $in: ['inactive', 'draft'] }, isDeleted: { $ne: true } };

	let esResult: { ids: string[] } | null = null;
	if (searchTerm) {
		esResult = await searchProductIds(
			searchTerm,
			{
				statusIn: ['inactive', 'draft'],
				excludeDeleted: true,
				category: filters.category as string | undefined,
				minPrice: filters.minPrice !== undefined ? Number(filters.minPrice) : undefined,
				maxPrice: filters.maxPrice !== undefined ? Number(filters.maxPrice) : undefined,
			},
			Math.max(1000, skip + limit)
		);
	}

	if (esResult) {
		matchQuery._id = { $in: esResult.ids.map((id) => new Types.ObjectId(id)) };
	} else if (searchTerm) {
		const searchRegex = { $regex: String(searchTerm).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
		matchQuery.$or = [
			{ name: searchRegex },
			{ description: searchRegex },
			{ brand: searchRegex },
			{ category: searchRegex }
		];
	}

	if (filters.category) matchQuery.category = filters.category;
	if (filters.brand) matchQuery.brand = filters.brand;
	if (filters.seller) matchQuery.sellerName = { $regex: filters.seller, $options: 'i' };
	if (filters.sellerEmail) matchQuery.sellerEmail = { $regex: new RegExp(`^${String(filters.sellerEmail).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') };
	if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
		matchQuery.price = {};
		if (filters.minPrice !== undefined) matchQuery.price.$gte = Number(filters.minPrice);
		if (filters.maxPrice !== undefined) matchQuery.price.$lte = Number(filters.maxPrice);
	}

	const sortStage = esResult
		? [
			{ $addFields: { __relevanceRank: { $indexOfArray: [esResult.ids, { $toString: '$_id' }] } } },
			{ $sort: { __relevanceRank: 1 as const } },
		]
		: [];

	const result = await Product.aggregate([
		{
			$match: matchQuery
		},
		// Aggregation bypasses the schema's select:false, so drop the cost price explicitly.
		{ $unset: 'purchasePrice' },
		...sortStage,
		{
			$facet: {
				metadata: [{ $count: "total" }],
				data: [
					{ $skip: skip },
					{ $limit: limit },
					{
						$lookup: {
							from: 'reviews',
							localField: '_id',
							foreignField: 'productId',
							as: 'reviews'
						}
					},
					{
						$lookup: {
							from: 'slugs',
							localField: 'slug',
							foreignField: '_id',
							as: 'slug'
						}
					},
					{
						$lookup: {
							from: 'subslugs',
							localField: 'subSlug',
							foreignField: '_id',
							as: 'subSlug'
						}
					},
					{
						$lookup: {
							from: 'sellers',
							localField: 'sellerEmail',
							foreignField: 'userEmail',
							as: 'sellerProfile'
						}
					},
					{
						$addFields: {
							slug: { $arrayElemAt: ['$slug', 0] },
							subSlug: { $arrayElemAt: ['$subSlug', 0] },
							averageRating: { $avg: '$reviews.rating' },
							totalReviews: { $size: '$reviews' },
							sellerName: { $ifNull: [{ $arrayElemAt: ['$sellerProfile.brand.name', 0] }, '$sellerName'] }
						}
					},
					{
						$project: {
							reviews: 0,
							sellerProfile: 0,
							__relevanceRank: 0
						}
					}
				]
			}
		}
	]);

	return {
		products: result[0].data,
		total: result[0].metadata[0]?.total || 0,
		page,
		limit
	};
};

/**
 * Comprehensive product resolver supporting multiple identifier formats (canonical urlSlug,
 * hyphenated slug patterns, exact product name, or 24-character hexadecimal MongoDB ObjectId).
 * Populates relational hierarchies (seller details, related products preview, and category slugs),
 * fires a non-blocking view counter increment, and merges live review rating aggregation.
 */
const getProductBySlug = async (identifier: string) => {

	const isObjectId = Types.ObjectId.isValid(identifier);

	let product;

	if (isObjectId) {

		product = await Product.findOne({
			_id: identifier,
			status: 'active',
			$or: [
				{ isDeleted: false },
				{ isDeleted: { $exists: false } }
			]
		})
			.populate('sellerId', 'name email')
			.populate('relatedProducts', 'name price productImages sku')
			.populate('slug', 'name slug description innerSlugs status')
			.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
			.lean();
	} else {
		const normalizedIdentifier = identifier.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
		const slugPattern = new RegExp(`^${normalizedIdentifier.replace(/-/g, '-+')}$`, 'i');

		product = await Product.findOne({
			$or: [
				{ urlSlug: identifier },
				{ urlSlug: normalizedIdentifier },
				{ urlSlug: slugPattern }
			],
			status: 'active',
			isDeleted: { $ne: true }
		})
			.populate('sellerId', 'name email')
			.populate('relatedProducts', 'name price productImages sku')
			.populate('slug', 'name slug description innerSlugs status')
			.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
			.lean();

		if (!product) {
			product = await Product.findOne({
				name: identifier,
				status: 'active',
				isDeleted: { $ne: true }
			})
				.populate('sellerId', 'name email')
				.populate('relatedProducts', 'name price productImages sku')
				.populate('slug', 'name slug description innerSlugs status')
				.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
				.lean();
		}
	}

	if (!product) {
		throw new Error('Product not found');
	}

	void Product.findByIdAndUpdate(product._id, { $inc: { viewCount: 1 } }, { timestamps: false })
		.catch((error) => logger.error('Product view increment failed:', error?.message));

	const ratingStats = await getLiveRatingStats(product._id);
	return { ...product, ...ratingStats };
};

/**
 * Fetches an individual product by its MongoDB ObjectId, validating document existence and
 * non-deletion status. Populates seller identity and taxonomy paths, optionally increments
 * view metrics asynchronously, and hydrates with real-time customer review rating stats.
 */
const getProductById = async (id: string, incrementView = true) => {
	if (!Types.ObjectId.isValid(id)) {
		throw new Error("Invalid product ID");
	}

	const product = await Product.findOne({ _id: id, isDeleted: { $ne: true } })
		.populate('sellerId', 'name email')
		.populate('relatedProducts', 'name price productImages sku')
		.populate('slug', 'name slug description innerSlugs status')
		.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
		.lean().exec();

	if (!product) {
		throw new Error("Product not found");
	}

	if (incrementView) {
		void Product.findByIdAndUpdate(id, { $inc: { viewCount: 1 } }, { timestamps: false })
			.catch((error) => logger.error('Product view increment failed:', error?.message));
	}

	const ratingStats = await getLiveRatingStats(product._id);
	return { ...product, ...ratingStats };
};

/**
 * Autocomplete and typeahead search suggestion service:
 * 1. Sanitizes incoming search input to eliminate malicious scripting injections.
 * 2. Attempts high-speed fuzzy/prefix suggestion lookup via Elasticsearch (`suggestProductIds`).
 * 3. Preserves Elasticsearch relevance ordering when fetching product summary documents.
 * 4. Falls back gracefully to MongoDB regex scanning across name, SKU, and product tags if ES is down.
 */
const getSearchSuggestionsService = async (query: string) => {
	if (!query || typeof query !== "string" || query.trim().length === 0) {
		throw new Error("Query must be a non-empty string");
	}

	const sanitizedQuery = DOMPurify.sanitize(query.trim());
	if (sanitizedQuery.length > 100) {
		throw new Error("Query too long");
	}

	const escapedQuery = sanitizedQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const regex = new RegExp(escapedQuery, "i");

	try {

		const suggestedIds = await suggestProductIds(sanitizedQuery, 20);
		if (suggestedIds) {
			if (suggestedIds.length === 0) return [];
			const products = await Product.find({ _id: { $in: suggestedIds } })
				.select("name sku slug urlSlug productImages price discountPrice category")
				.populate('slug', 'name slug description innerSlugs status')
				.lean();

			const order = new Map(suggestedIds.map((id, i) => [id, i]));
			return products.sort((a, b) => (order.get(String(a._id)) ?? 0) - (order.get(String(b._id)) ?? 0));
		}

		const matchedProducts = await Product.find({
			$and: [
				{
					$or: [
						{ name: regex },
						{ sku: regex },
						{ tags: { $in: [regex] } }
					]
				},
				{ status: "active" },
				{
					$or: [
						{ isDeleted: false },
						{ isDeleted: { $exists: false } }
					]
				}
			]
		})
			.limit(20)
			.select("name sku slug urlSlug productImages price discountPrice category")
			.populate('slug', 'name slug description innerSlugs status')
			.lean();

		return matchedProducts;
	} catch (error) {
		throw new Error(`Search failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
	}
};

/**
 * Privileged catalog fields restricted to platform administrators to prevent unauthorized
 * seller self-promotion, lifecycle bypasses, or merchant identity spoofing.
 */
const ADMIN_ONLY_PRODUCT_FIELDS = ['status', 'isFeatured', 'sellerEmail', 'sellerId', 'sellerName', 'isDeleted'];

/**
 * Updates a product catalog record with role-based field stripping, sanitization, and SEO notification:
 * 1. RBAC Guard: Strips ADMIN_ONLY_PRODUCT_FIELDS for non-admin callers to stop unauthorized status modifications.
 * 2. Content Sanitization: Cleans title and descriptions with DOMPurify, normalizes weight and SKU formatting.
 * 3. SEO Re-indexing: Submits updated product URL to IndexNow to refresh search engine cache entries.
 */
const updateProductIntoDb = async (id: string, updateData: Partial<TProduct>, callerRole?: string) => {

	if (!Types.ObjectId.isValid(id)) {
		throw new Error("Invalid product ID");
	}

	if (!updateData || typeof updateData !== 'object') {
		throw new Error('Invalid update data');
	}

	const sanitizedData: ProductPayload = { ...updateData };

	if (callerRole !== 'admin') {
		for (const field of ADMIN_ONLY_PRODUCT_FIELDS) {
			delete sanitizedData[field];
		}
	}

	if (sanitizedData.name) {
		sanitizedData.name = DOMPurify.sanitize(sanitizedData.name.toString());
	}
	if (sanitizedData.description) {
		sanitizedData.description = DOMPurify.sanitize(sanitizedData.description.toString());
	}
	if (sanitizedData.longDescription) {
		sanitizedData.longDescription = DOMPurify.sanitize(sanitizedData.longDescription.toString());
	}

	if (sanitizedData.weight !== undefined) {
		const parsed = parseFloat(String(sanitizedData.weight));
		sanitizedData.weight = isNaN(parsed) ? 0 : parsed;
	}

	if (sanitizedData.sku) {
		sanitizedData.sku = sanitizeSku(sanitizedData.sku);
	}

	try {
		// Auto-capture 301 redirect rule if product slug changes
		if (sanitizedData.urlSlug) {
			const existingProduct = await Product.findById(id).select('urlSlug').lean();
			if (existingProduct?.urlSlug && existingProduct.urlSlug !== sanitizedData.urlSlug) {
				const fromPath = `/product/${existingProduct.urlSlug}`;
				const toPath = `/product/${sanitizedData.urlSlug}`;
				RedirectRule.findOneAndUpdate(
					{ fromPath },
					{
						fromPath,
						toPath,
						statusCode: 301,
						isActive: true,
						notes: `Automatic redirect from product slug change on ${new Date().toISOString()}`
					},
					{ upsert: true }
				).catch((err) => logger.error('Failed to auto-create redirect rule:', err?.message));
			}
		}

		await applyCategoryHierarchy(sanitizedData as Record<string, any>);
		const updatedProduct = await Product.findByIdAndUpdate(id, sanitizedData, { new: true }).lean().exec();
		if (!updatedProduct) {
			throw new Error("Product not found");
		}

		const productUrl = `${config.domain_url || 'https://www.optimaconnect.in'}/product/${updatedProduct.urlSlug || updatedProduct._id}`;
		submitToIndexNow([productUrl]).catch((err) => logger.error('IndexNow update submit failed:', err?.message));
		revalidateProductPaths(updatedProduct, 'updateProductIntoDb');
		return updatedProduct;
	} catch (error) {
		throw new Error(`Update failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
	}
};

/**
 * Permanently deletes a product document by its ObjectId.
 * Strictly restricted to administrative maintenance workflows.
 */
const deleteProductFromDb = async (id: string) => {
	if (!Types.ObjectId.isValid(id)) {
		throw new Error("Invalid product ID");
	}

	const product = await Product.findByIdAndDelete(id);

	if (!product) {
		throw new Error("Product not found");
	}
	revalidateProductPaths(product, 'deleteProductFromDb');
	return product;
};

/**
 * Retrieves up to 30 active products within the specified category, excluding the currently viewed product.
 * Returns lean card fields for fast carousel rendering on the product detail page.
 */
const getRelatedProducts = async (category: string, excludeId: string) => {
	const relatedProducts = await Product.find({
		category: category,
		_id: { $ne: excludeId }, // Exclude the current product
		status: 'active',
		isDeleted: { $ne: true },
	})
		.select(PRODUCT_CARD_FIELDS)
		.limit(30)
		.lean();

	return relatedProducts;
};

/**
 * Resolves the parent product's category by ID and fetches related products.
 * Prioritizes explicit seller/admin-curated related products, then supplements with same-category siblings.
 */
const getRelatedProductsByProductId = async (id: string) => {
	if (!Types.ObjectId.isValid(id)) {
		throw new Error('Invalid product ID');
	}

	const product = await Product.findOne({ _id: id, isDeleted: { $ne: true } })
		.select('category relatedProducts')
		.lean();
	if (!product) {
		throw new Error('Product not found');
	}

	const explicitIds = (product.relatedProducts || [])
		.map((rid) => String(rid))
		.filter((rid) => Types.ObjectId.isValid(rid) && rid !== id);

	let explicitProducts: any[] = [];
	if (explicitIds.length > 0) {
		explicitProducts = await Product.find({
			_id: { $in: explicitIds },
			status: 'active',
			isDeleted: { $ne: true },
		})
			.select(PRODUCT_CARD_FIELDS)
			.lean();
	}

	const remainingLimit = Math.max(0, 30 - explicitProducts.length);
	let categoryProducts: any[] = [];
	if (remainingLimit > 0) {
		categoryProducts = await Product.find({
			category: product.category,
			_id: { $nin: [id, ...explicitIds] },
			status: 'active',
			isDeleted: { $ne: true },
		})
			.select(PRODUCT_CARD_FIELDS)
			.limit(remainingLimit)
			.lean();
	}

	return [...explicitProducts, ...categoryProducts];
};

/**
 * Resolves smart product recommendations for "Frequently Bought Together" bundle.
 * 1. Checks recent Checkout orders for co-purchased items with this product.
 * 2. If fewer than 2 items found, falls back to explicit `relatedProducts` or complementary items
 *    sharing the same category/brand with active stock.
 * 3. Returns the target product, complementary products, bundle subtotal, and combined discounted price.
 */
const getFrequentlyBoughtTogether = async (id: string) => {
	if (!Types.ObjectId.isValid(id)) {
		throw new Error('Invalid product ID');
	}

	const targetProduct = await Product.findOne({ _id: id, isDeleted: { $ne: true } })
		.select(PRODUCT_CARD_FIELDS + ' relatedProducts tags')
		.lean();
	if (!targetProduct) {
		throw new Error('Product not found');
	}

	const recommendedIds = new Set<string>();

	// 1. Order History Co-occurrence Check (find items ordered together in last 100 orders containing this item)
	try {
		const recentOrders = await Checkout.find({
			'items.productId': id,
			status: { $nin: ['cancelled', 'failed'] },
		})
			.select('items.productId')
			.limit(100)
			.lean();

		const frequencyMap = new Map<string, number>();
		for (const order of recentOrders) {
			const items = (order as { items?: Array<{ productId?: unknown }> }).items || [];
			for (const item of items) {
				const pid = String(item.productId);
				if (pid && pid !== id && Types.ObjectId.isValid(pid)) {
					frequencyMap.set(pid, (frequencyMap.get(pid) || 0) + 1);
				}
			}
		}

		// Sort by frequency descending
		const sortedByFreq = [...frequencyMap.entries()]
			.sort((a, b) => b[1] - a[1])
			.map(([pid]) => pid);

		for (const pid of sortedByFreq) {
			if (recommendedIds.size >= 2) break;
			recommendedIds.add(pid);
		}
	} catch {
		// Non-fatal if order query fails
	}

	// 2. Explicit related products check
	const explicitRel = (targetProduct as { relatedProducts?: unknown[] }).relatedProducts || [];
	if (recommendedIds.size < 2 && explicitRel.length > 0) {
		for (const relId of explicitRel) {
			const relIdStr = String(relId);
			if (relIdStr && relIdStr !== id && Types.ObjectId.isValid(relIdStr)) {
				recommendedIds.add(relIdStr);
				if (recommendedIds.size >= 2) break;
			}
		}
	}

	// 3. Fallback: Same category / brand products with active stock
	if (recommendedIds.size < 2) {
		const fallbackCandidates = await Product.find({
			_id: { $nin: [id, ...Array.from(recommendedIds)] },
			$or: [
				{ category: targetProduct.category },
				{ brand: targetProduct.brand },
			],
			status: 'active',
			isDeleted: { $ne: true },
			stockQuantity: { $gt: 0 },
		})
			.select(PRODUCT_CARD_FIELDS)
			.limit(6)
			.lean();

		for (const cand of fallbackCandidates) {
			recommendedIds.add(String(cand._id));
			if (recommendedIds.size >= 2) break;
		}
	}

	// Fetch full card details of the recommended products
	const recommendationDocs = recommendedIds.size > 0
		? await Product.find({
				_id: { $in: Array.from(recommendedIds) },
				status: 'active',
				isDeleted: { $ne: true },
				stockQuantity: { $gt: 0 },
		  })
				.select(PRODUCT_CARD_FIELDS)
				.lean()
		: [];

	const targetFinalPrice = targetProduct.finalPrice ?? targetProduct.discountPrice ?? targetProduct.price;
	let bundleRegularTotal = targetProduct.price;
	let bundleDiscountTotal = targetFinalPrice;

	for (const rec of recommendationDocs) {
		const recFinal = rec.finalPrice ?? rec.discountPrice ?? rec.price;
		bundleRegularTotal += rec.price;
		bundleDiscountTotal += recFinal;
	}

	return {
		targetProduct,
		recommendations: recommendationDocs,
		bundleRegularTotal: Math.round(bundleRegularTotal * 100) / 100,
		bundleDiscountTotal: Math.round(bundleDiscountTotal * 100) / 100,
		bundleSavings: Math.max(0, Math.round((bundleRegularTotal - bundleDiscountTotal) * 100) / 100),
	};
};


/**
 * Transitions product lifecycle status ('active', 'inactive', 'draft') and triggers automated workflows:
 * 1. SEO Webhook: Pings IndexNow API so search engines immediately update index status.
 * 2. Merchant Transactional Email: Dispatches branded HTML email with contextual visual status pills.
 * 3. WhatsApp Notification: If the seller has a registered WhatsApp contact, pushes an instant WhatsApp template message.
 */
const updateProductStatus = async (
	id: string,
	newStatus: 'active' | 'inactive' | 'draft'
) => {
	if (!Types.ObjectId.isValid(id)) {
		throw new Error('Invalid product ID');
	}

	const allowedStatuses = ['active', 'inactive', 'draft'];
	if (!allowedStatuses.includes(newStatus)) {
		throw new Error('Invalid status value');
	}

	const updatedProduct = await Product.findByIdAndUpdate(
		id,
		{ status: newStatus },
		{ new: true }
	).lean().exec();

	if (!updatedProduct) {
		throw new Error('Product not found');
	}

	const productUrl = `${config.domain_url || 'https://www.optimaconnect.in'}/product/${updatedProduct.urlSlug || updatedProduct._id}`;
	submitToIndexNow([productUrl]).catch((err) => logger.error('IndexNow status change submit failed:', err?.message));
	revalidateProductPaths(updatedProduct, 'updateProductStatus');

	if (updatedProduct.sellerEmail) {
		const sellerName = updatedProduct.sellerName || 'Seller';
		const productName = updatedProduct.name || 'Your product';

		let subject = '';
		let title = '';
		let messageBody = '';
		let pill = '';

		switch (newStatus) {
			case 'active':
				subject = `Product Approved: ${productName}`;
				title = 'Your product is now live';
				pill = statusPill('Active', 'success');
				messageBody = `<p style="margin:16px 0 0;">Great news! Your product <strong>${productName}</strong> has been approved and is now active on the marketplace. Customers can view and purchase it.</p>`;
				break;

			case 'inactive':
				subject = `Product Inactivated: ${productName}`;
				title = 'Your product has been inactivated';
				pill = statusPill('Inactive', 'danger');
				messageBody = `<p style="margin:16px 0 0;">Your product <strong>${productName}</strong> has been marked as inactive. It's currently not visible to customers — you can update it anytime from your seller dashboard.</p>`;
				break;

			case 'draft':
				subject = `Product Moved to Draft: ${productName}`;
				title = 'Your product was moved to draft';
				pill = statusPill('Draft', 'pending');
				messageBody = `<p style="margin:16px 0 0;">Your product <strong>${productName}</strong> has been moved back to draft. Review the listing and publish it again once it's ready.</p>`;
				break;
		}

		const body = `
			<p style="margin:0 0 16px;">Hello ${sellerName},</p>
			${pill}
			${messageBody}
		`;

		NotificationDispatcher.notifyEmail({
			event: `product.status-${newStatus}`,
			to: updatedProduct.sellerEmail,
			subject,
			html: emailShell(body, { eyebrow: 'Product Status', title }),
		}).catch((err) => logger.error('Product status email failed:', err?.message));

		const statusLabelForWhatsapp: Record<string, string> = {
			active: 'Approved',
			inactive: 'Inactivated',
			draft: 'Draft',
		};
		const messageForWhatsapp: Record<string, string> = {
			active: `Great news! Your product ${productName} has been approved and is now active on the marketplace.`,
			inactive: `Your product ${productName} has been marked as inactive. It's not currently visible to customers.`,
			draft: `Your product ${productName} has been moved back to draft. Review it and publish again once ready.`,
		};

		Seller.findOne({ userEmail: updatedProduct.sellerEmail }).then((seller) => {
			if (!seller?.brand?.whatsapp) return;
			NotificationDispatcher.dispatch({
				event: `product.status-${newStatus}-whatsapp`,
				channel: 'whatsapp',
				recipientContact: seller.brand.whatsapp,
				templateId: 'product_review',
				variables: {
					sellerName,
					productName,
					status: statusLabelForWhatsapp[newStatus],
					message: messageForWhatsapp[newStatus],
					productSlug: updatedProduct.urlSlug || String(updatedProduct._id),
					imageUrl: updatedProduct.productImages?.[0] || '',
				},
			}).catch((err) => logger.error('Product status WhatsApp failed:', err?.message));
		}).catch((err) => logger.error('Seller lookup for product status WhatsApp failed:', err?.message));
	}

	return updatedProduct;
};

/**
 * Soft deletes a product by marking `isDeleted: true`.
 * Prevents referential integrity corruption in historical orders and reviews while
 * removing the listing completely from public catalog searches and recommendations.
 */
const softDeleteProduct = async (id: string) => {
	if (!Types.ObjectId.isValid(id)) {
		throw new Error('Invalid product ID');
	}

	const updatedProduct = await Product.findOneAndUpdate(
		{ _id: id, isDeleted: { $ne: true } },
		{ isDeleted: true },
		{ new: true }
	).lean().exec();

	if (!updatedProduct) {
		throw new Error('Product not found');
	}

	return updatedProduct;
};

/**
 * Updates stock levels for a specific variant within the product's embedded variants array.
 * Employs MongoDB dynamic key indexing (`variants.${variantIndex}.stock`) for atomic updates.
 */
const updateVariantStock = async (productId: string, variantIndex: number, newStock: number) => {
	if (!Types.ObjectId.isValid(productId)) {
		throw new Error("Invalid product ID");
	}

	const product = await Product.findByIdAndUpdate(
		productId,
		{ [`variants.${variantIndex}.stock`]: newStock },
		{ new: true }
	);

	if (!product) {
		throw new Error("Product not found");
	}
	revalidateProductPaths(product, 'updateVariantStock');
	return product;
};

/**
 * Identifies active products requiring inventory replenishment:
 * Flags items where overall `stockQuantity <= lowStockThreshold` or any individual variant
 * has fallen to 5 or fewer remaining units.
 */
const getLowStockProducts = async () => {
	return await Product.find({
		$or: [
			{ $expr: { $lte: ['$stockQuantity', '$lowStockThreshold'] } },
			{ 'variants.stock': { $lte: 5 } }
		],
		status: 'active',
		trackInventory: true
	}).select('name sku stockQuantity lowStockThreshold variants.stock variants.sku');
};

/**
 * Computes warehouse stock health metrics across the catalog using MongoDB aggregation.
 * Evaluates variants where present, grouping items into inStock (>5), lowStock (1-5),
 * and outOfStock (0), along with active category and merchant rosters.
 */
const getInventoryStats = async () => {
	const result = await Product.aggregate([
		{ $match: { isDeleted: { $ne: true } } },
		{
			$addFields: {
				computedStock: {
					$cond: [
						{ $gt: [{ $size: { $ifNull: ['$variants', []] } }, 0] },
						{ $sum: '$variants.stock' },
						{ $ifNull: ['$stock', { $ifNull: ['$stockQuantity', 0] }] }
					]
				}
			}
		},
		{
			$group: {
				_id: null,
				total: { $sum: 1 },
				inStock: { $sum: { $cond: [{ $gt: ['$computedStock', 5] }, 1, 0] } },
				lowStock: { $sum: { $cond: [{ $and: [{ $gt: ['$computedStock', 0] }, { $lte: ['$computedStock', 5] }] }, 1, 0] } },
				outOfStock: { $sum: { $cond: [{ $eq: ['$computedStock', 0] }, 1, 0] } },
				categories: { $addToSet: '$category' },
				sellers: { $addToSet: '$sellerEmail' }
			}
		}
	]);

	const stats = result[0] || { total: 0, inStock: 0, lowStock: 0, outOfStock: 0, categories: [], sellers: [] };
	return {
		total: stats.total,
		inStock: stats.inStock,
		lowStock: stats.lowStock,
		outOfStock: stats.outOfStock,
		categories: stats.categories.filter(Boolean),
		sellers: stats.sellers.filter(Boolean)
	};
};

/**
 * Gathers distinct categories, brands, and seller profiles across non-deleted catalog products.
 * Populates global filter dropdowns and faceted navigation panels across the marketplace.
 */
const getProductFilterOptions = async () => {
	const result = await Product.aggregate([
		{ $match: { isDeleted: { $ne: true } } },
		{
			$lookup: {
				from: 'sellers',
				localField: 'sellerEmail',
				foreignField: 'userEmail',
				as: 'sellerProfile'
			}
		},
		{
			$group: {
				_id: null,
				categories: { $addToSet: '$category' },
				brands: { $addToSet: '$brand' },
				sellers: {
					$addToSet: {
						email: '$sellerEmail',

						name: { $ifNull: [{ $arrayElemAt: ['$sellerProfile.brand.name', 0] }, '$sellerName'] }
					}
				},
			}
		}
	]);

	const data = result[0] || { categories: [], brands: [], sellers: [] };

	const sellersByEmail = new Map<string, string>();
	for (const seller of data.sellers as Array<{ email?: string; name?: string }>) {
		if (seller?.email) {
			sellersByEmail.set(seller.email, seller.name || seller.email);
		}
	}

	return {
		categories: (data.categories as string[]).filter(Boolean).sort(),
		brands: (data.brands as string[]).filter(Boolean).sort(),
		sellers: Array.from(sellersByEmail.entries())
			.map(([email, name]) => ({ email, name }))
			.sort((a, b) => a.name.localeCompare(b.name)),
	};
};

/**
 * Atomically increments the wishlist bookmark counter on a product when customers save it.
 */
const incrementWishlistCount = async (productId: string) => {
	if (!Types.ObjectId.isValid(productId)) {
		throw new Error("Invalid product ID");
	}

	return await Product.findOneAndUpdate(
		{ _id: productId, isDeleted: { $ne: true } },
		{ $inc: { wishlistCount: 1 } },
		{ new: true }
	);
};

/**
 * Searches for a catalog product matching a specified SKU against either the primary product
 * SKU or any variant SKU within the variants array.
 */
const getProductsBySKU = async (sku: string) => {
	return await Product.findOne({
		$or: [
			{ sku: sku },
			{ 'variants.sku': sku }
		],
		isDeleted: { $ne: true }
	})
		.populate('slug', 'name slug description innerSlugs status')
		.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
		.lean();
};

/**
 * Retrieves products belonging to a brand identified by name or slug.
 * Supports optional pagination and compact card payloads for dedicated brand showcase pages.
 */
const getProductsByBrand = async (
	brand: string,
	page?: number,
	limit?: number,
	compact: boolean = false
) => {
	const safePage = page !== undefined ? Math.max(1, page) : 1;
	const safeLimit = limit !== undefined ? Math.max(1, Math.min(100, limit)) : 28;
	const isPaginated = page !== undefined && limit !== undefined;
	const cacheKey = `products:brand:${brand.toLowerCase()}:p${safePage}:l${safeLimit}:c${compact}`;
	const cached = memoryCache.get<any>(cacheKey);
	if (cached) return cached;

	const brandDoc = (await Brand.findOne({ slug: brand.toLowerCase() }).lean())
		|| (await Brand.findOne({ name: brand }).lean())
		|| (await Brand.findOne({ name: new RegExp(`^${brand}$`, 'i') }).lean());

	let brandName = brandDoc?.name;
	if (!brandName) {
		const distinctBrands: string[] = await Product.distinct('brand', {
			status: 'active',
			isDeleted: { $ne: true },
		});
		brandName = distinctBrands.find(
			(b) => b && slugify(b, { lower: true, remove: /[^\w\s-]/g }).slice(0, 60) === brand.toLowerCase()
		);
	}

	if (!brandName) {
		return {
			products: [],
			total: 0,
			page: safePage,
			limit: safeLimit,
			totalPages: 0,
			brand: null,
		};
	}

	// 1. Try exact brand match first (uses compound index { brand: 1, status: 1, createdAt: -1 })
	let filter: any = {
		brand: brandName,
		status: 'active',
		isDeleted: { $ne: true },
	};

	let total = await Product.countDocuments(filter);
	if (total === 0) {
		filter = {
			brand: new RegExp(`^${brandName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
			status: 'active',
			isDeleted: { $ne: true },
		};
		total = await Product.countDocuments(filter);
	}

	if (isPaginated) {
		const skip = (safePage - 1) * safeLimit;

		const query = Product.find(filter)
			.sort({ createdAt: -1 })
			.skip(skip)
			.limit(safeLimit);

		if (compact) {
			query.select(PRODUCT_CARD_FIELDS);
		} else {
			query
				.populate('slug', 'name slug description innerSlugs status')
				.populate('subSlug', 'name slug description parentSlug innerSubSlugs status');
		}

		const products = await query.lean().exec();

		const result = {
			products,
			total,
			page: safePage,
			limit: safeLimit,
			totalPages: Math.max(1, Math.ceil(total / safeLimit)),
			brand: brandDoc || { name: brandName, slug: brand.toLowerCase() },
		};
		memoryCache.set(cacheKey, result, 180);
		return result;
	}

	const query = Product.find(filter).sort({ createdAt: -1 });
	if (compact) {
		query.select(PRODUCT_CARD_FIELDS);
	} else {
		query
			.populate('slug', 'name slug description innerSlugs status')
			.populate('subSlug', 'name slug description parentSlug innerSubSlugs status');
	}
	const result = await query.lean().exec();
	memoryCache.set(cacheKey, result, 180);
	return result;
};

/**
 * Retrieves curated featured products flagged for prominent storefront placement.
 * Ensures only active items with valid pricing (either regular price > 0 or quote-only
 * isPriceOnRequest) are included. Supports limit capping and compact card payload projections.
 */
const getFeaturedProducts = async (limit?: number, compact: boolean = false) => {
	const cacheKey = `product:featured:${limit || 'default'}:${compact}`;
	const cached = memoryCache.get<unknown[]>(cacheKey);
	if (cached) return cached;

	const effectiveLimit = limit ? Math.min(60, Math.max(1, limit)) : 30;
	const query = Product.find({
		isFeatured: true,
		status: 'active',
		isDeleted: { $ne: true },
		$or: [{ price: { $gt: 0 } }, { isPriceOnRequest: true }],
	})
		.populate('slug', 'name slug description innerSlugs status')
		.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
		.limit(effectiveLimit);
	if (compact) query.select(PRODUCT_CARD_FIELDS);
	const result = await query.lean();
	memoryCache.set(cacheKey, result, 300);
	return result;
};

/**
 * Aggregates newly published catalog listings sorted in reverse chronological order.
 * Hydrates relational slug paths and supports compact card projections for fast homepage rendering.
 */
const getNewArrivals = async (limit?: number, compact: boolean = false) => {
	const cacheKey = `product:newArrivals:${limit || 'default'}:${compact}`;
	const cached = memoryCache.get<unknown[]>(cacheKey);
	if (cached) return cached;

	const effectiveLimit = limit ? Math.min(60, Math.max(1, limit)) : 30;
	const result = await Product.aggregate([
		{
			$match: {
				isNewArrival: true,
				status: 'active',
				isDeleted: { $ne: true },
				$or: [{ price: { $gt: 0 } }, { isPriceOnRequest: true }],
			}
		},
		{ $sort: { createdAt: -1 } },
		{
			$lookup: {
				from: 'slugs',
				localField: 'slug',
				foreignField: '_id',
				as: 'slug',
				pipeline: [{ $project: { name: 1, slug: 1, description: 1, innerSlugs: 1, status: 1 } }]
			}
		},
		{ $limit: effectiveLimit },
		{
			$lookup: {
				from: 'subslugs',
				localField: 'subSlug',
				foreignField: '_id',
				as: 'subSlug',
				pipeline: [{ $project: { name: 1, slug: 1, description: 1, parentSlug: 1, innerSubSlugs: 1, status: 1 } }]
			}
		},
		{
			$addFields: {
				slug: { $arrayElemAt: ['$slug', 0] },
				subSlug: { $arrayElemAt: ['$subSlug', 0] }
			}
		},
		...(compact ? [{ $project: PRODUCT_CARD_PROJECTION }] : [])
	]);
	memoryCache.set(cacheKey, result, 300);
	return result;
};

/**
 * High-resilience product resolver powering user-facing Product Detail Pages (PDP).
 * Employs multiple fallback slug matching strategies (exact, normalized lowercase,
 * hyphen-compressed regex, flexible dash tolerance, and letter-to-number character boundary splits)
 * to gracefully resolve customer URLs even if minor typos or punctuation differences occur.
 * Fire-and-forgets a view metric increment and merges live review rating calculations.
 */
const getProductByUrlSlug = async (urlSlug: string) => {
	let cleanSlug = urlSlug;
	try {
		cleanSlug = decodeURIComponent(urlSlug);
	} catch {
		// keep original
	}

	// 1. Try exact match first (prioritize exact match to prevent false regex collisions on similar slugs)
	let product = await Product.findOne({
		urlSlug: { $in: [urlSlug, cleanSlug] },
		status: 'active',
		isDeleted: { $ne: true }
	})
		.populate('sellerId', 'name email')
		.populate('relatedProducts', 'name price productImages sku')
		.populate('slug', 'name slug description innerSlugs status')
		.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
		.lean();

	// 2. Fall back to normalized / flexible patterns only if no exact match exists
	if (!product) {
		const normalizedSlug = cleanSlug.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
		if (normalizedSlug) {
			const safeSlug = normalizedSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
			const slugPattern = new RegExp(`^${safeSlug.replace(/-/g, '[-—–×"”″]+')}$`, 'i');
			const flexiblePattern = new RegExp(`^${safeSlug.replace(/-/g, '[-—–×"”″]*')}$`, 'i');
			const charBoundarySlug = safeSlug.replace(/([a-z])([0-9])/g, '$1-$2').replace(/([0-9])([a-z])/g, '$1-$2');
			const boundaryPattern = new RegExp(`^${charBoundarySlug.replace(/-/g, '[-—–×"”″]*')}$`, 'i');

			product = await Product.findOne({
				$or: [
					{ urlSlug: normalizedSlug },
					{ urlSlug: slugPattern },
					{ urlSlug: flexiblePattern },
					{ urlSlug: boundaryPattern }
				],
				status: 'active',
				isDeleted: { $ne: true }
			})
				.populate('sellerId', 'name email')
				.populate('relatedProducts', 'name price productImages sku')
				.populate('slug', 'name slug description innerSlugs status')
				.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
				.lean();
		}
	}

	if (!product) {
		// Check for active redirect rule before throwing 404
		const redirect = await RedirectRule.findOne({
			$or: [
				{ fromPath: `/product/${urlSlug}` },
				{ fromPath: `/product/${cleanSlug}` },
				{ fromPath: `/product/${encodeURIComponent(cleanSlug)}` }
			],
			isActive: true,
		}).lean();

		if (redirect && redirect.toPath) {
			const targetSlug = redirect.toPath.replace(/^\/product\//, '');
			const targetProduct = await Product.findOne({
				$or: [
					{ urlSlug: targetSlug },
					{ urlSlug: new RegExp(`^${targetSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
				],
				status: 'active',
				isDeleted: { $ne: true }
			})
				.populate('sellerId', 'name email')
				.populate('relatedProducts', 'name price productImages sku')
				.populate('slug', 'name slug description innerSlugs status')
				.populate('subSlug', 'name slug description parentSlug innerSubSlugs status')
				.lean();

			if (targetProduct) {
				void Product.findByIdAndUpdate(targetProduct._id, { $inc: { viewCount: 1 } }, { timestamps: false })
					.catch((error) => logger.error('Product view increment failed:', error?.message));

				const ratingStats = await getLiveRatingStats(targetProduct._id);
				return { ...targetProduct, ...ratingStats };
			}
		}

		return null;
	}

	void Product.findByIdAndUpdate(product._id, { $inc: { viewCount: 1 } }, { timestamps: false })
		.catch((error) => logger.error('Product view increment failed:', error?.message));

	const ratingStats = await getLiveRatingStats(product._id);
	return { ...product, ...ratingStats };
};

/**
 * Batch updates catalog publication status for an array of product IDs (capped at 100 items per call).
 * Validates ObjectIds, runs atomic `updateMany`, and submits all updated URLs to IndexNow for SEO sync.
 */
const bulkUpdateProductStatus = async (productIds: string[], newStatus: 'active' | 'inactive' | 'draft') => {

	if (!Array.isArray(productIds) || productIds.length === 0) {
		throw new Error('Product IDs must be a non-empty array');
	}

	if (productIds.length > 100) {
		throw new Error('Cannot update more than 100 products at once');
	}

	for (const id of productIds) {
		if (!Types.ObjectId.isValid(id)) {
			throw new Error(`Invalid product ID: ${id}`);
		}
	}

	const allowedStatuses = ['active', 'inactive', 'draft'];
	if (!allowedStatuses.includes(newStatus)) {
		throw new Error('Invalid status value');
	}

	try {
		const updatedProducts = await Product.updateMany(
			{ _id: { $in: productIds }, isDeleted: { $ne: true } },
			{ status: newStatus }
		);

		if (updatedProducts.matchedCount === 0) {
			throw new Error('No products found');
		}

		Product.find({ _id: { $in: productIds } }).select('urlSlug').lean().exec()
			.then((products) => {
				const urls = products.map(p => `${config.domain_url || 'https://www.optimaconnect.in'}/product/${p.urlSlug || p._id}`);
				if (urls.length > 0) {
					submitToIndexNow(urls).catch(err => logger.error('IndexNow bulk update failed:', err?.message));
				}
			})
			.catch(err => logger.error('IndexNow bulk update product query failed:', err?.message));

		return updatedProducts;
	} catch (error) {
		throw new Error(`Bulk update failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
	}
};

/**
 * Mass updates publication status across all active products belonging to an individual seller.
 * Alerts search engines via IndexNow and dispatches an automated notification email to the seller.
 */
const bulkUpdateProductStatusBySeller = async (sellerEmail: string, newStatus: 'active' | 'inactive' | 'draft') => {
	if (!sellerEmail || typeof sellerEmail !== 'string' || !sellerEmail.trim()) {
		throw new Error('Seller email is required');
	}

	const allowedStatuses = ['active', 'inactive', 'draft'];
	if (!allowedStatuses.includes(newStatus)) {
		throw new Error('Invalid status value');
	}

	const emailRegex = new RegExp(`^${sellerEmail.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
	const query = { sellerEmail: { $regex: emailRegex }, isDeleted: { $ne: true } };

	const updatedProducts = await Product.updateMany(query, { status: newStatus });

	if (updatedProducts.matchedCount === 0) {
		throw new Error('No products found for this seller');
	}

	Product.find(query).select('urlSlug').lean().exec()
		.then((products) => {
			const urls = products.map(p => `${config.domain_url || 'https://www.optimaconnect.in'}/product/${p.urlSlug || p._id}`);
			if (urls.length > 0) {
				submitToIndexNow(urls).catch(err => logger.error('IndexNow bulk seller update failed:', err?.message));
			}
		})
		.catch(err => logger.error('IndexNow bulk seller update query failed:', err?.message));

	const sellerProduct = await Product.findOne(query).select('sellerName sellerEmail').lean();
	if (sellerProduct?.sellerEmail) {
		const sellerName = sellerProduct.sellerName || 'Seller';
		const statusLabel: Record<string, { text: string; tone: 'success' | 'danger' | 'pending' }> = {
			active: { text: 'Active', tone: 'success' },
			inactive: { text: 'Inactive', tone: 'danger' },
			draft: { text: 'Draft', tone: 'pending' },
		};
		const { text, tone } = statusLabel[newStatus];

		const body = `
			<p style="margin:0 0 16px;">Hello ${sellerName},</p>
			${statusPill(text, tone)}
			<p style="margin:16px 0 0;">All ${updatedProducts.modifiedCount} of your applicable products have been updated to <strong>${text}</strong> by the admin team.</p>
		`;

		NotificationDispatcher.notifyEmail({
			event: `product.bulk-status-${newStatus}`,
			to: sellerProduct.sellerEmail,
			subject: `Your products have been updated to ${text}`,
			html: emailShell(body, { eyebrow: 'Product Status', title: 'Bulk product status update' }),
		}).catch((err) => logger.error('Bulk product status email failed:', err?.message));
	}

	return updatedProducts;
};

/**
 * Merchant catalog query service powering the seller inventory dashboard:
 * 1. Text Search: Integrates Elasticsearch (`searchProductIds`) filtered by the seller's email.
 * 2. Multi-Faceted Filtering: Applies status, category, price range, and stock availability filters.
 * 3. Parallel Inventory Metrics: Concurrently calculates stock health totals (in-stock, low-stock,
 *    and out-of-stock counts) for real-time seller inventory KPI summaries.
 */
const getProductsBySellerEmail = async (
	sellerEmail: string,
	page: number = 1,
	limit: number = 30,
	status?: string,
	filters: { searchTerm?: string; category?: string; minPrice?: number; maxPrice?: number; stockFilter?: string } = {}
) => {
	const skip = (page - 1) * limit;
	const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	const emailRegex = new RegExp(`^${escapeRegex(sellerEmail.trim())}$`, 'i');

	const query: ProductMatchQuery = { sellerEmail: { $regex: emailRegex }, isDeleted: { $ne: true } };
	if (status) {
		query.status = status;
	}

	let esIds: string[] | null = null;
	if (filters.searchTerm) {
		const esResult = await searchProductIds(
			filters.searchTerm.trim(),
			{
				sellerEmail: sellerEmail.trim(),
				excludeDeleted: true,
				statusIn: status ? [status] : undefined,
				category: filters.category,
				minPrice: filters.minPrice,
				maxPrice: filters.maxPrice,
			},
			Math.max(1000, skip + limit)
		);
		esIds = esResult?.ids ?? null;
	}

	if (esIds) {
		query._id = { $in: esIds.map((id) => new Types.ObjectId(id)) };
	} else if (filters.searchTerm) {
		const searchRegex = { $regex: escapeRegex(filters.searchTerm.trim()), $options: 'i' };
		query.$or = [{ name: searchRegex }, { sku: searchRegex }];
	}
	if (filters.category) {
		query.category = { $regex: new RegExp(`^${escapeRegex(filters.category)}$`, 'i') };
	}
	if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
		query.price = {};
		if (filters.minPrice !== undefined) query.price.$gte = filters.minPrice;
		if (filters.maxPrice !== undefined) query.price.$lte = filters.maxPrice;
	}
	if (filters.stockFilter === 'out') {
		query.$or = [{ stockQuantity: { $lte: 0 } }, { stockQuantity: { $exists: false } }, { stockQuantity: null }];
	} else if (filters.stockFilter === 'low') {
		query.stockQuantity = { $gt: 0, $lte: 5 };
	} else if (filters.stockFilter === 'in') {
		query.stockQuantity = { $gt: 5 };
	}

	const catalogQuery = { sellerEmail: { $regex: emailRegex }, isDeleted: { $ne: true } };

	const [productsRaw, total, categories, inStockCount, lowStockCount, outOfStockCount] = await Promise.all([
		Product.find(query)
			.select(
				'_id name price discountPrice discountPercentage finalPrice productImages category brand stockQuantity stock status sellerEmail sellerName urlSlug sku averageRating totalReviews rating variants'
			)
			.skip(esIds ? 0 : skip)
			.limit(esIds ? esIds.length : limit)
			.lean(),
		Product.countDocuments(query),
		Product.distinct('category', catalogQuery),
		Product.countDocuments({ ...catalogQuery, stockQuantity: { $gt: 5 } }),
		Product.countDocuments({ ...catalogQuery, stockQuantity: { $gt: 0, $lte: 5 } }),
		Product.countDocuments({ ...catalogQuery, $or: [{ stockQuantity: { $lte: 0 } }, { stockQuantity: { $exists: false } }, { stockQuantity: null }] })
	]);

	let products = productsRaw;
	if (esIds) {
		const order = new Map(esIds.map((id, i) => [id, i]));
		products = [...productsRaw]
			.sort((a, b) => (order.get(String(a._id)) ?? 0) - (order.get(String(b._id)) ?? 0))
			.slice(skip, skip + limit);
	}

	return {
		products,
		total,
		page,
		limit,
		totalPages: Math.ceil(total / limit),
		categories: categories.filter(Boolean),
		stockSummary: {
			inStock: inStockCount,
			lowStock: lowStockCount,
			outOfStock: outOfStockCount,
			total: inStockCount + lowStockCount + outOfStockCount
		}
	};
};

/**
 * Aggregates top 6 product categories for a specific seller by item count.
 * Used for merchant dashboard category distribution breakdowns and charts.
 */
const getSellerCategorySummary = async (sellerEmail: string) => {
	const emailRegex = new RegExp(`^${sellerEmail.trim()}$`, 'i');
	const results = await Product.aggregate([
		{ $match: { sellerEmail: { $regex: emailRegex }, isDeleted: { $ne: true }, status: 'active' } },
		{ $group: { _id: '$category', count: { $sum: 1 } } },
		{ $sort: { count: -1 } },
		{ $limit: 6 },
	]);
	return results
		.filter((r) => r._id)
		.map((r) => ({ category: r._id as string, count: r.count as number }));
};

/**
 * High-throughput stream endpoint designed for XML sitemap generators and web crawlers.
 * Queries active products in batches of up to 40,000 documents with minimal memory overhead.
 */
const getProductsForSitemapFromDb = async (page: number = 1, limit: number = 40000) => {
	const cacheKey = `product:sitemap:${page}:${limit}`;
	const cached = memoryCache.get<{ products: unknown[]; total: number; page: number; limit: number }>(cacheKey);
	if (cached) return cached;

	const skip = (page - 1) * limit;
	const filter = {
		status: 'active',
		isDeleted: { $ne: true },
		urlSlug: { $exists: true, $ne: '' },
		$or: [{ price: { $gt: 0 } }, { isPriceOnRequest: true }],
	};

	const [products, total] = await Promise.all([
		Product.find(filter)
			.select('urlSlug updatedAt name brand productImages image')
			.sort({ _id: 1 })
			.skip(skip)
			.limit(limit)
			.lean(),
		Product.countDocuments(filter),
	]);

	const result = { products, total, page, limit };
	memoryCache.set(cacheKey, result, 3600); // 1 hour TTL
	return result;
};

/**
 * Syndication service that formats product feeds compliant with Google Shopping,
 * Facebook Product Catalog, and affiliate engines. Requires valid pricing, active status,
 * and image assets, supporting batches up to 5,000 items.
 */
const getProductsForMerchantFeedFromDb = async (page: number = 1, limit: number = 5000) => {
	const skip = (page - 1) * limit;
	const filter = {
		status: 'active',
		isDeleted: { $ne: true },
		isPriceOnRequest: { $ne: true },
		priceNeedsReview: { $ne: true },
		urlSlug: { $exists: true, $ne: '' },
		price: { $gt: 0 },
		productImages: { $exists: true, $ne: [] },
	};

	const [products, total] = await Promise.all([
		Product.find(filter)
			.select('name urlSlug description price finalPrice discountPrice discountPercentage isPriceOnRequest priceNeedsReview gstRate stockQuantity productImages brand sku mpn gtin category updatedAt specifications modelNumber barcode ean upc mrp')
			// Stable order: without a sort, skip/limit pages can overlap or skip products.
			.sort({ _id: 1 })
			.skip(skip)
			.limit(limit)
			.lean(),
		Product.countDocuments(filter),
	]);

	return { products, total, page, limit };
};

/**
 * Structured schema definition for catalog integrity discrepancies detected during diagnostic audits.
 */
export interface CatalogIntegrityIssue {
	productId: string;
	name: string;
	sku?: string;
	sellerEmail?: string;
	price: number;
	discountPrice?: number;
	isPriceOnRequest?: boolean;
	issueType:
		| 'ZERO_PRICE_ON_STANDARD_PRODUCT'
		| 'SALE_PRICE_GREATER_THAN_NORMAL'
		| 'MISSING_CATEGORY'
		| 'INVALID_URL_SLUG'
		| 'NEGATIVE_STOCK';
	details: string;
}

/**
 * Catalog integrity diagnostic engine that performs comprehensive data quality audits:
 * 1. Zero Price: Identifies purchasable listings with zero or negative price not flagged as `isPriceOnRequest`.
 * 2. Pricing Inversion: Detects discount prices set higher than base prices.
 * 3. Orphaned Taxonomy: Flags listings with missing or empty category strings.
 * 4. Illegal Slugs: Catches empty slugs or slugs containing slashes that break routing.
 * 5. Negative Stock: Identifies corrupted inventory records with negative stock counts.
 */
const auditCatalogIntegrityFromDb = async (): Promise<{
	totalScanned: number;
	totalIssues: number;
	issueBreakdown: Record<string, number>;
	issues: CatalogIntegrityIssue[];
}> => {
	const products = await Product.find({ isDeleted: { $ne: true } })
		.select('name sku sellerEmail price discountPrice isPriceOnRequest category urlSlug stockQuantity status')
		.lean();

	const issues: CatalogIntegrityIssue[] = [];
	const breakdown: Record<string, number> = {
		ZERO_PRICE_ON_STANDARD_PRODUCT: 0,
		SALE_PRICE_GREATER_THAN_NORMAL: 0,
		MISSING_CATEGORY: 0,
		INVALID_URL_SLUG: 0,
		NEGATIVE_STOCK: 0,
	};

	for (const p of products) {

		if (p.isPriceOnRequest !== true && (p.price === undefined || p.price === null || p.price <= 0)) {
			issues.push({
				productId: String(p._id),
				name: p.name || 'Unnamed Product',
				sku: p.sku,
				sellerEmail: p.sellerEmail,
				price: p.price ?? 0,
				discountPrice: p.discountPrice,
				isPriceOnRequest: p.isPriceOnRequest,
				issueType: 'ZERO_PRICE_ON_STANDARD_PRODUCT',
				details: `Price is ${p.price ?? 0} on standard purchasable product (not marked isPriceOnRequest)`,
			});
			breakdown.ZERO_PRICE_ON_STANDARD_PRODUCT++;
		}

		if (p.discountPrice !== undefined && p.discountPrice !== null && p.price !== undefined && p.discountPrice > p.price) {
			issues.push({
				productId: String(p._id),
				name: p.name || 'Unnamed Product',
				sku: p.sku,
				sellerEmail: p.sellerEmail,
				price: p.price,
				discountPrice: p.discountPrice,
				isPriceOnRequest: p.isPriceOnRequest,
				issueType: 'SALE_PRICE_GREATER_THAN_NORMAL',
				details: `Discount price (₹${p.discountPrice}) is greater than regular price (₹${p.price})`,
			});
			breakdown.SALE_PRICE_GREATER_THAN_NORMAL++;
		}

		if (!p.category || p.category.trim() === '') {
			issues.push({
				productId: String(p._id),
				name: p.name || 'Unnamed Product',
				sku: p.sku,
				sellerEmail: p.sellerEmail,
				price: p.price ?? 0,
				discountPrice: p.discountPrice,
				isPriceOnRequest: p.isPriceOnRequest,
				issueType: 'MISSING_CATEGORY',
				details: 'Product is missing a valid category',
			});
			breakdown.MISSING_CATEGORY++;
		}

		if (!p.urlSlug || p.urlSlug.includes('/') || p.urlSlug.trim() === '') {
			issues.push({
				productId: String(p._id),
				name: p.name || 'Unnamed Product',
				sku: p.sku,
				sellerEmail: p.sellerEmail,
				price: p.price ?? 0,
				discountPrice: p.discountPrice,
				isPriceOnRequest: p.isPriceOnRequest,
				issueType: 'INVALID_URL_SLUG',
				details: `URL slug "${p.urlSlug}" is empty or contains illegal slash characters`,
			});
			breakdown.INVALID_URL_SLUG++;
		}

		if (p.stockQuantity !== undefined && p.stockQuantity < 0) {
			issues.push({
				productId: String(p._id),
				name: p.name || 'Unnamed Product',
				sku: p.sku,
				sellerEmail: p.sellerEmail,
				price: p.price ?? 0,
				discountPrice: p.discountPrice,
				isPriceOnRequest: p.isPriceOnRequest,
				issueType: 'NEGATIVE_STOCK',
				details: `Stock quantity is negative (${p.stockQuantity})`,
			});
			breakdown.NEGATIVE_STOCK++;
		}
	}

	return {
		totalScanned: products.length,
		totalIssues: issues.length,
		issueBreakdown: breakdown,
		issues,
	};
};

export const ProductService = {
	createProductIntoDb,
	getProductBySlug,
	getProductsByCategory,
	getProductsByCategoryPage,
	getMenuProductsForMain,
	getCategoryFacets,
	getListingFacets,
	getProductByCategorySlug,
	getFilteredProducts,
	getAllProductsFromDb,
	getProductsForSitemapFromDb,
	auditCatalogIntegrityFromDb,
	getAffiliateProductsFromDb,
	getInactiveAndDraftProductsFromDb,
	getProductById,
	getSearchSuggestionsService,
	updateProductIntoDb,
	deleteProductFromDb,
	getRelatedProducts,
	getRelatedProductsByProductId,
	getFrequentlyBoughtTogether,
	updateProductStatus,
	softDeleteProduct,
	updateVariantStock,
	getLowStockProducts,
	incrementWishlistCount,
	getProductsBySKU,
	getProductsByBrand,
	getFeaturedProducts,
	getNewArrivals,
	getProductByUrlSlug,
	bulkUpdateProductStatus,
	bulkUpdateProductStatusBySeller,
	getInventoryStats,
	getProductFilterOptions,
	getProductsBySellerEmail,
	getSellerCategorySummary,
	getProductsForMerchantFeedFromDb,
};

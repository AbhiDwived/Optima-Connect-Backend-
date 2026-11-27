import { Schema, model } from 'mongoose';
import { TProduct } from './product.interface';
import { indexProduct, removeProductFromIndex, bulkIndexProducts, ProductIndexSource } from '../../elasticsearch/product.search';
import logger from '../../utils/logger';

/**
 * Validates that all strings in an array are valid HTTP/HTTPS URLs.
 * Prevents broken image references or javascript: injection in media galleries.
 */
function arrayOfValidUrls(value: string[]): boolean {
	return value.every((url) => /^https?:\/\//.test(url));
}

/**
 * Normalizes a user-provided or auto-generated URL slug into a lowercase,
 * hyphen-delimited alphanumeric string suitable for search engines and browser routing.
 */
export function sanitizeUrlSlug(value: string): string {
	return value
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '');
}

/**
 * `this` for the price validators: a document (direct fields) or an update query (`getUpdate()`).
 */
type PriceValidatorContext = {
	isPriceOnRequest?: boolean;
	price?: number;
	getUpdate?: () => { isPriceOnRequest?: boolean; price?: number } | null;
};

const productSchema = new Schema<TProduct>(
	{

		name: { type: String, required: true, trim: true },
		description: { type: String, required: true },
		longDescription: { type: String },
		price: {
			type: Number,
			required: true,
			min: 0,
			validate: {
				validator: function (this: PriceValidatorContext, val: number) {

					const isQuote = this.isPriceOnRequest || (typeof this.getUpdate === 'function' && this.getUpdate()?.isPriceOnRequest);
					return isQuote ? val >= 0 : val > 0;
				},
				message: 'Price must be greater than 0 for normally purchasable products'
			}
		},
		isPriceOnRequest: { type: Boolean, default: false },
		priceNeedsReview: { type: Boolean, default: false, index: true },
		priceCurrency: { type: String, default: 'INR', uppercase: true, trim: true },
		discount: { type: Number },
		discountPrice: {
			type: Number,
			min: 0,
			validate: {
				validator: function (this: PriceValidatorContext, val: number) {
					if (val === undefined || val === null) return true;
					const basePrice = this.price ?? (typeof this.getUpdate === 'function' && this.getUpdate()?.price);
					if (basePrice !== undefined && basePrice !== null) {
						return val <= (basePrice as number);
					}
					return true;
				},
				message: 'Discount price cannot be greater than the regular price'
			}
		},
		discountPercentage: { type: Number, min: 0, max: 100 },
		finalPrice: { type: Number, min: 0 },
		// Seller cost price: internal only. select:false keeps it out of all find/findOne
		// reads by default so it never leaks through the public product API.
		purchasePrice: { type: Number, min: 0, default: 0, select: false },
		stockQuantity: { type: Number, required: true, min: 0, default: 0 },
		category: { type: String, required: true, trim: true },
		// Two-level catalog: main category and sub-category names, kept in sync from `category`
		mainCategory: { type: String, trim: true, default: '' },
		subcategory: { type: String, trim: true, default: '' },
		brand: { type: String, trim: true },
		materials: { type: String, trim: true },

		specifications: [
			{
				key: { type: String, trim: true },
				value: { type: String, trim: true },
			},
		],

		sku: { type: String, unique: true, trim: true, sparse: true },
		gtin: { type: String, trim: true },
		mpn: { type: String, trim: true },
		lowStockThreshold: { type: Number, default: 10, min: 0 },
		trackInventory: { type: Boolean, default: true },
		lowStockAlertSentAt: { type: Date, required: false },
		viewCount: { type: Number, default: 0, min: 0 },
		wishlistCount: { type: Number, default: 0, min: 0 },
		relatedProducts: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
		freeShipping: { type: Boolean, default: false },
		returnPolicy: { type: String, trim: true },
		packingStandard: { type: String, trim: true },

		slug: { type: Schema.Types.ObjectId, ref: 'Slug', required: false },
		subSlug: { type: Schema.Types.ObjectId, ref: 'SubSlug', required: false },
		urlSlug: { type: String, trim: true, index: true },

		type: {
			type: String,
			enum: ['own', 'affiliate'],
			required: true,
			default: 'own',
		},
		affiliateLink: { type: String },

		tags: { type: [String], default: [] },

		variants: [
			{
				innerSlug: { type: String, required: false },
				innerSubSlug: { type: String, required: false },
				color: { type: [String], default: [] }, // Multiple colors as array
				size: { type: [String], default: [] }, // Multiple sizes as array
				baseprice: { type: Number, required: true },
				discount: { type: Number },
				finalprice: { type: Number, required: true },
				stock: { type: Number, default: 0 },
				description: { type: String, default: 'This is a sample variant description' },
				variantDescription: { type: String, default: '' },
				specification: [
					{
						key: String,
						value: String,
					},
				],
				sku: { type: String, trim: true },
				price: { type: Number, min: 0 },
				images: {
					type: [String],
					default: [],
					validate: {
						validator: function (value: string[]) {
							return value.length === 0 || arrayOfValidUrls(value);
						},
						message: 'Please provide valid URLs for variant images'
					}
				},
				weight: { type: Number, default: 0, min: 0 },
			},
		],

		productImages: {
			type: [String],
			required: true,
			validate: [arrayOfValidUrls, 'Please provide valid URLs for images'],
		},
		videoUrl: { type: String, trim: true },

		deliveryCharges: {
			type: [
				{
					division: { type: String, required: true, trim: true },
					district: { type: String, required: true, trim: true },
					charge: { type: Number, required: true, min: 0 },
				},
			],
			default: [],
		},
		defaultDeliveryCharge: { type: Number, default: 0, min: 0 },

		reviews: [{ type: Schema.Types.ObjectId, ref: 'Review' }],
		rating: { type: Number, default: 0, min: 0, max: 5 },
		totalReviews: { type: Number, default: 0 },

		status: {
			type: String,
			enum: ['active', 'inactive', 'draft'],
			default: 'draft',
		},
		isFeatured: { type: Boolean, default: false },
		isNewArrival: { type: Boolean, default: false },

		hsnCode: { type: String, trim: true },
		gstRate: { type: Number, min: 0, max: 100 },

		sellerId: { type: Schema.Types.ObjectId, ref: 'User' },
		sellerName: { type: String, trim: true },
		sellerEmail: { type: String, trim: true },
		sellerNumber: { type: Number, default: 0 },

		features: { type: [String], default: [] },
		notes: { type: String, trim: true },

		weight: { type: Number, default: 0 },
		dimensions: { type: String, trim: true },
		warranty: { type: String, trim: true },

		deletedBy: {
			type: String,
			enum: ['admin', 'seller', null],
			default: null,
		},
		isDeleted: { type: Boolean, default: false },

		seoShortName: { type: String, trim: true },
		seoTitle: { type: String, trim: true },
		seoDescription: { type: String, trim: true },
		h1: { type: String, trim: true },
	},
	{ timestamps: true }
);

// High-frequency single-field indexes for catalog filtering and multi-vendor tenant isolation
productSchema.index({ category: 1 });
productSchema.index({ brand: 1 });
productSchema.index({ 'variants.sku': 1 });
productSchema.index({ slug: 1 }, { sparse: true });
productSchema.index({ subSlug: 1 }, { sparse: true });
productSchema.index({ status: 1 });
productSchema.index({ price: 1 });
productSchema.index({ createdAt: -1 });
productSchema.index({ sellerId: 1 });
productSchema.index({ mainCategory: 1, status: 1 });
productSchema.index({ sellerEmail: 1 }); 
productSchema.index({ isFeatured: 1 });
productSchema.index({ isNewArrival: 1 });

// High-speed compound indexes for fast <50ms cold SSR lookups
productSchema.index({ brand: 1, status: 1 });
productSchema.index({ category: 1, status: 1 });
productSchema.index({ brand: 1, status: 1, createdAt: -1 });
productSchema.index({ category: 1, status: 1, discountPercentage: -1, createdAt: -1, _id: 1 });

// Compound indexes optimized for frontend discovery, SEO permalinks, and merchant dashboards:
// 1. Homepage new arrivals banner with reverse chronological sorting
productSchema.index({ isNewArrival: 1, status: 1, createdAt: -1 });
// 2. Affiliate product directory queries
productSchema.index({ status: 1, affiliateLink: 1 });
// 3. Category product listing with deepest discount sorting
productSchema.index({ status: 1, isDeleted: 1, category: 1, discountPercentage: -1, createdAt: -1 });
// 4. Brand storefront page pagination
productSchema.index({ status: 1, isDeleted: 1, brand: 1, createdAt: -1 });
// 5. Merchant portal inventory and order management queries
productSchema.index({ status: 1, isDeleted: 1, sellerEmail: 1, createdAt: -1 });
// 6. Fast O(1) canonical permalink resolution for product detail pages
productSchema.index({ urlSlug: 1, status: 1, isDeleted: 1 });
// 7. Category product listing with price sorting and pagination
productSchema.index({ status: 1, isDeleted: 1, category: 1, price: 1 });
// 8. Category product listing with newest sorting
productSchema.index({ status: 1, isDeleted: 1, category: 1, createdAt: -1 });
// 9. Full text search index fallback for search queries
productSchema.index(
	{ name: 'text', brand: 'text', category: 'text' },
	{ weights: { name: 10, brand: 5, category: 3 }, name: 'ProductCatalogTextSearch' }
);

// Sanitizes urlSlug before saving new documents
productSchema.pre('save', function (next) {
	if (this.urlSlug) {
		this.urlSlug = sanitizeUrlSlug(this.urlSlug);
	}
	next();
});

// Sanitizes urlSlug before executing findOneAndUpdate queries
productSchema.pre('findOneAndUpdate', function (next) {
	const update = this.getUpdate() as { urlSlug?: string; $set?: { urlSlug?: string } } | null;
	if (update?.urlSlug) {
		update.urlSlug = sanitizeUrlSlug(update.urlSlug);
	} else if (update?.$set?.urlSlug) {
		update.$set.urlSlug = sanitizeUrlSlug(update.$set.urlSlug);
	}
	next();
});

// Synchronizes newly created product document to Elasticsearch search cluster
productSchema.post('save', function (doc) {
	indexProduct(doc.toObject ? doc.toObject() : doc).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to index product', doc._id, err instanceof Error ? err.message : err)
	);
});

// Synchronizes updated product document to Elasticsearch
productSchema.post('findOneAndUpdate', async function () {
	try {
		const updated = await this.model.findOne(this.getQuery()).lean<ProductIndexSource>();
		if (updated) {
			await indexProduct(updated);
		}
	} catch (err) {
		logger.warn('⚠️  Elasticsearch: failed to sync product update', err instanceof Error ? err.message : err);
	}
});

// Bulk-synchronizes updated products to Elasticsearch on batch status changes
productSchema.post('updateMany', async function () {
	try {
		const affected = await this.model.find(this.getQuery()).lean();
		if (affected.length) {
			await bulkIndexProducts(affected);
		}
	} catch (err) {
		logger.warn('⚠️  Elasticsearch: failed to sync bulk product update', err instanceof Error ? err.message : err);
	}
});

// Removes deleted product document from Elasticsearch cluster
productSchema.post('findOneAndDelete', function (doc) {
	if (!doc) return;
	removeProductFromIndex(String(doc._id)).catch((err) =>
		logger.warn('⚠️  Elasticsearch: failed to remove product from index', doc._id, err instanceof Error ? err.message : err)
	);
});

const Product = model<TProduct>('Product', productSchema);
export default Product;

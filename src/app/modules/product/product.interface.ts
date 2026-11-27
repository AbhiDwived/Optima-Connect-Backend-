import { Document, Types } from 'mongoose';

/**
 * Product Document Interface
 * Represents a physical or affiliate e-commerce product in the Optima Connect catalog.
 * Supports single products and multi-variant items (size, color, custom specs),
 * Indian B2B tax compliance (HSN/GST), inventory tracking, and multi-vendor seller isolation.
 */
export type TProduct = {
	/** Commercial product name displayed across search results and catalog pages */
	name: string;
	/** Short promotional synopsis for cards, search snippets, and meta descriptions */
	description: string;
	/** Comprehensive rich-text description including usage guidelines and specifications */
	longDescription?: string;

	/** Base unit price in the designated currency; 0 allowed only if isPriceOnRequest is true */
	price: number;
	/** Flag indicating customized B2B machinery or bulk commodities requiring RFQ quotation */
	isPriceOnRequest?: boolean;
	/** Flag indicating suspected catalog price outlier quarantined from live public pricing & shopping feeds */
	priceNeedsReview?: boolean;
	/** ISO 4217 currency code (default: 'INR') */
	priceCurrency?: string;
	/** Flat discount amount subtracted from base price */
	discount?: number;
	/** Explicit discounted selling price (cannot exceed base price) */
	discountPrice?: number;
	/** Percentage discount rate (0 to 100) */
	discountPercentage?: number;
	/** Computed net selling price displayed to buyers */
	finalPrice?: number;
	/** Cost or purchase price paid to acquire the product */
	purchasePrice?: number;

	/** Current available inventory across standard SKUs */
	stockQuantity: number;
	/** Category identifier or slug matching the category hierarchy */
	category: string;
	mainCategory?: string;
	subcategory?: string;
	/** Manufacturing or distribution brand name */
	brand?: string;
	/** Core constituent materials (e.g., 'Cast Iron', 'Stainless Steel 316') */
	materials?: string;
	/** Key-value technical specifications table displayed on the product details page */
	specifications?: Array<{
		key: string;
		value: string;
	}>;

	/** Stock Keeping Unit barcode or internal identifier */
	sku?: string;
	/** Minimum inventory threshold triggering automated low-stock reorder alerts */
	lowStockThreshold?: number;
	/** Toggles automatic decrements during order checkout and stock reservation */
	trackInventory?: boolean;
	/** Timestamp when the last low-stock notification was dispatched to avoid spamming */
	lowStockAlertSentAt?: Date;

	/** Page view counter incremented on product detail page visits */
	viewCount?: number;
	/** Total number of user wishlist bookmarks */
	wishlistCount?: number;
	/** Curated or automatically recommended sibling product ObjectIds */
	relatedProducts?: Types.ObjectId[];

	/** Indicates whether free delivery applies regardless of regional freight charge rules */
	freeShipping?: boolean;
	/** Textual return and replacement policy description */
	returnPolicy?: string;
	/** Standard packaging classification (e.g., 'Wooden Crate', 'Corrugated Box') */
	packingStandard?: string;

	/** Relational link to parent category slug document */
	slug?: Types.ObjectId;
	/** Relational link to sub-category slug document */
	subSlug?: Types.ObjectId;
	/** Clean SEO URL permalink slug sanitized for routing and search engines */
	urlSlug?: string;

	/** Sourcing type: 'own' (marketplace inventory) or 'affiliate' (external referral) */
	type: 'own' | 'affiliate';
	/** Outbound referral link for affiliate partner listings */
	affiliateLink?: string;

	/** Search tags and descriptive taxonomy keywords */
	tags?: string[];

	/** Multi-dimensional product variants (colors, sizes, capacities, voltages) */
	variants?: Array<{
		innerSlug?: string;
		innerSubSlug?: string;
		color: string[]; 
		size: string[]; 
		baseprice: number;
		discount?: number;
		finalprice: number;
		stock?: number;
		description?: string;
		variantDescription?: string;
		specification?: Array<{
			key: string;
			value: string;
		}>;

		sku?: string;
		price?: number;
		images?: string[];
		weight?: number;
	}>;

	/** Array of high-resolution product image URLs stored in cloud CDN */
	productImages: string[];
	/** Embedded YouTube or Vimeo demonstration video URL */
	videoUrl?: string;

	/** Regional freight calculation matrix per administrative division and district */
	deliveryCharges?: Array<{
		division: string;
		district: string;
		charge: number;
	}>;
	/** Default fallback shipping fee applied if no regional matrix entry matches */
	defaultDeliveryCharge?: number;

	/** Relational references to approved customer review documents */
	reviews?: Types.ObjectId[];
	/** Aggregate review rating from 0.0 to 5.0 stars */
	rating?: number;
	/** Total count of published customer reviews */
	totalReviews?: number;

	/** Visibility status: 'active' (published), 'inactive' (hidden), 'draft' (in creation) */
	status?: 'active' | 'inactive' | 'draft';
	/** Featured banner placement on homepages and category highlights */
	isFeatured?: boolean;
	/** Flag highlighting newly onboarded catalog items */
	isNewArrival?: boolean;

	/** Indian GST Harmonized System of Nomenclature code for B2B invoicing */
	hsnCode?: string;
	/** Goods and Services Tax slab rate percentage (e.g., 5, 12, 18, 28) */
	gstRate?: number;

	/** Reference to the User ID of the marketplace seller */
	sellerId?: Types.ObjectId;
	/** Commercial display name of the seller */
	sellerName?: string;
	/** Primary contact email of the seller (used for multi-vendor tenant isolation) */
	sellerEmail?: string;
	/** Seller telephone contact */
	sellerNumber?: number;

	/** Key marketing bullet points rendered prominently above the fold */
	features?: string[];
	/** Internal administrative or merchant notes not visible to public buyers */
	notes?: string;

	/** Shipping weight in kilograms for volumetric freight calculations */
	weight?: number;
	/** Package dimensions (L x W x H in centimeters) */
	dimensions?: string;
	/** Manufacturer warranty terms (e.g., '1 Year Comprehensive On-Site') */
	warranty?: string;

	/** Audit flag tracking which user role triggered soft-deletion */
	deletedBy?: 'admin' | 'seller' | null;
	/** Soft-deletion flag preserving historical orders while hiding from catalog */
	isDeleted?: boolean;

	/** Global Trade Item Number (UPC, EAN, or ISBN barcode) for Google Shopping */
	gtin?: string;
	/** Manufacturer Part Number for industrial parts matching */
	mpn?: string;

	/** Short concise product name for compact SERP titles and mobile views */
	seoShortName?: string;
	/** Custom SEO meta title override (max 60 chars) */
	seoTitle?: string;
	/** Custom SEO meta description override (max 160 chars) */
	seoDescription?: string;
	/** Custom H1 heading override for the product detail page */
	h1?: string;
} & Document;
